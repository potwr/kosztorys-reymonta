import { useId, useState } from 'react'
import { Field } from '../../ui/Field'
import { Combo, Select } from '../../ui/Picker'
import { Sheet } from '../../ui/Sheet'
import { useErrors } from '../../ui/useErrors'
import { itemRange } from '../../lib/calc'
import { parseAmount, zlRange } from '../../lib/format'
import type { Actions, Data, Item, Variant } from '../../types'
import { Photo, checkNum, isHttp, nul, numStr, priceText } from './shared'
import { VariantForm } from './VariantForm'

type Form = {
  name: string; categoryId: string; room: string; source: Item['source']
  perUnit: boolean; priceMin: string; priceMax: string; quantity: string; unit: string
  status: Item['status']; actual: string; included: boolean; optional: boolean; note: string
}

function toForm(item: Item | undefined, categoryId: string): Form {
  return {
    name: item?.name ?? '', categoryId: item?.category_id ?? categoryId, room: item?.room ?? '',
    source: item?.source ?? 'own', perUnit: item?.quantity != null || !!item?.unit,
    priceMin: numStr(item?.price_min), priceMax: numStr(item?.price_max),
    quantity: numStr(item?.quantity), unit: item?.unit ?? '', status: item?.status ?? 'estimate',
    actual: numStr(item?.actual), included: item?.included ?? true, optional: item?.optional ?? false,
    note: item?.note ?? '',
  }
}

/** The form as item columns. Quantity and unit count only when the price is per unit. */
const toColumns = (f: Form) => ({
  category_id: f.categoryId, name: f.name.trim(), note: nul(f.note), room: nul(f.room), source: f.source,
  price_min: parseAmount(f.priceMin), price_max: parseAmount(f.priceMax),
  quantity: f.perUnit ? parseAmount(f.quantity) : null, unit: f.perUnit ? nul(f.unit) : null,
  status: f.status, actual: parseAmount(f.actual), included: f.included, optional: f.optional,
})

const nextPosition = (items: Item[], categoryId: string) =>
  Math.max(-1, ...items.filter((i) => i.category_id === categoryId).map((i) => i.position)) + 1

const SOURCES = [{ value: 'own', label: 'Własna' }, { value: 'gm', label: 'GM Design' }, { value: 'termolit', label: 'Termolit' }]

const STATUSES: [Item['status'], string][] = [['estimate', 'Szacunek'], ['confirmed', 'Potwierdzone'], ['paid', 'Zapłacone']]

type Props = {
  data: Data
  /** null means a new item. */
  itemId: string | null
  defaultCategoryId: string | null
  actions: Actions
  onClose: () => void
}

/** Edit form for one item (or a new one) with its variants. A new item stays open after the first save. */
export function ItemSheet({ data, itemId, defaultCategoryId, actions, onClose }: Props) {
  const [id, setId] = useState(itemId)
  const liveItem = id ? data.items.find((i) => i.id === id) : undefined
  const [f, setF] = useState<Form>(() => toForm(liveItem, defaultCategoryId ?? data.categories[0]?.id ?? ''))
  const [saved, setSaved] = useState(f)
  const [saving, setSaving] = useState(false)
  const [variantEdit, setVariantEdit] = useState<Variant | 'new' | null>(null)
  const [variantBusy, setVariantBusy] = useState(false)
  const { errors, check, root } = useErrors<'name' | 'priceMin' | 'priceMax' | 'quantity' | 'actual'>()
  const listId = useId()
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setF((prev) => ({ ...prev, [key]: value }))

  const rooms = [...new Set(data.items.map((i) => i.room?.trim()).filter((r): r is string => !!r))].sort((a, b) => a.localeCompare(b, 'pl'))
  const variants = liveItem ? data.variants.filter((v) => v.item_id === liveItem.id) : []
  const fromVariants = variants.some((v) => v.price_min != null || v.price_max != null)
  const showActual = f.status === 'paid' || f.actual.trim() !== ''
  const columns = toColumns(f)
  const range = itemRange({ ...columns, id: id ?? '', position: 0, deleted_at: null }, variants)
  // Read once: whether "Więcej" starts open must not follow the typing.
  const [moreOpen] = useState(() => f.source !== 'own' || !f.included || f.optional || f.note !== '')

  const number = 'Wpisz liczbę, np. 1 234,50.'

  async function submit() {
    const { price_min: min, price_max: max } = columns
    const ok = check({
      name: !f.name.trim() && 'Podaj nazwę pozycji.',
      priceMin: !fromVariants && !checkNum(f.priceMin) && number,
      priceMax: !fromVariants && (!checkNum(f.priceMax) ? number : min !== null && max !== null && min > max && 'Mniej niż „od”.'),
      quantity: f.perUnit && !checkNum(f.quantity) && number,
      actual: !checkNum(f.actual) && number,
    })
    if (!ok) return
    const moved = !liveItem || liveItem.category_id !== f.categoryId
    const position = liveItem && !moved ? liveItem.position : nextPosition(data.items, f.categoryId)
    setSaving(true)
    try {
      if (id) {
        if (await actions.save('items', { id, ...columns, position })) onClose()
      } else {
        const created = await actions.create('items', { ...columns, position })
        if (created) {
          setId(created)
          setSaved(f)
        }
      }
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!id) return
    setSaving(true)
    try {
      if (await actions.remove('items', id)) onClose()
    } finally {
      setSaving(false)
    }
  }

  /** Selecting first clears the previously selected variant of this item. */
  const choose = async (v: Variant) => {
    setVariantBusy(true)
    try {
      let ok = true
      if (!v.selected) {
        for (const other of variants) {
          if (other.selected && other.id !== v.id) ok = (await actions.save('variants', { id: other.id, selected: false })) && ok
        }
      }
      if (ok) await actions.save('variants', { id: v.id, selected: !v.selected })
    } finally {
      setVariantBusy(false)
    }
  }

  const dirty = JSON.stringify(f) !== JSON.stringify(saved)

  return (
    <>
      <Sheet
        title={id ? 'Edytuj pozycję' : 'Nowa pozycja'}
        onClose={onClose}
        onSubmit={submit}
        dirty={dirty}
        footer={<button type="submit" className="btn" disabled={saving}>Zapisz</button>}
      >
        <div ref={root}>
          <Field label="Nazwa" error={errors.name}>
            <input value={f.name} aria-invalid={!!errors.name} onChange={(e) => set('name', e.target.value)} />
          </Field>
          <div className="cols">
            <Select
              label="Kategoria"
              value={f.categoryId}
              options={data.categories.map((c) => ({ value: c.id, label: c.name }))}
              onChange={(v) => set('categoryId', v)}
            />
            <Combo label="Pokój" value={f.room} suggestions={rooms} onChange={(v) => set('room', v)} />
          </div>

          <section className="form-block" aria-labelledby={`${listId}-price`}>
            <h3 id={`${listId}-price`}>Cena</h3>
            <fieldset className="seg" aria-label="Sposób wyceny">
              <label><input type="radio" name="per" checked={!f.perUnit} onChange={() => set('perUnit', false)} />Kwota</label>
              <label><input type="radio" name="per" checked={f.perUnit} onChange={() => set('perUnit', true)} />Za jednostkę</label>
            </fieldset>
            {fromVariants ? (
              <p className="hint">Cena z wariantów: {variants.some((v) => v.selected) ? 'liczę wybrany.' : 'widełki ze wszystkich.'}</p>
            ) : (
              <div className="cols">
                <Field label="od (zł)" error={errors.priceMin}>
                  <input inputMode="decimal" value={f.priceMin} aria-invalid={!!errors.priceMin} onChange={(e) => set('priceMin', e.target.value)} />
                </Field>
                <Field label="do (zł)" error={errors.priceMax}>
                  <input inputMode="decimal" value={f.priceMax} aria-invalid={!!errors.priceMax} onChange={(e) => set('priceMax', e.target.value)} />
                </Field>
              </div>
            )}
            {f.perUnit && (
              <div className="cols">
                <Field label="Ilość" error={errors.quantity}>
                  <input inputMode="decimal" value={f.quantity} aria-invalid={!!errors.quantity} onChange={(e) => set('quantity', e.target.value)} />
                </Field>
                <Field label="Jednostka">
                  <input value={f.unit} placeholder="np. m²" onChange={(e) => set('unit', e.target.value)} />
                </Field>
              </div>
            )}
            <p className={range ? 'price-out' : 'price-out none'} aria-live="polite">
              {range
                ? `= ${zlRange(range.min, range.max)}`
                : f.perUnit && f.unit.trim() && !f.quantity.trim() ? 'Podaj ilość, żeby policzyć.' : 'Jeszcze bez ceny.'}
            </p>
          </section>

          <section className="form-block">
            <div className="row">
              <h3>Warianty</h3>
              {liveItem && <button type="button" className="btn ghost" disabled={variantBusy} onClick={() => setVariantEdit('new')}>+ Dodaj wariant</button>}
            </div>
            {variants.length === 0 && <p className="muted">{liveItem ? 'Brak wariantów.' : 'Zapisz pozycję, żeby dodać warianty.'}</p>}
            {variants.map((v) => (
              <div className="vrow" key={v.id}>
                <button type="button" className="pick" aria-pressed={v.selected} aria-label={`Wybrany: ${v.name}`} disabled={variantBusy} onClick={() => void choose(v)} />
                <button type="button" className="vrow-main" disabled={variantBusy} onClick={() => setVariantEdit(v)}>
                  <Photo key={v.image_url ?? ''} src={v.image_url} />
                  <span>
                    <strong>{v.name}</strong>
                    <span className="muted">{priceText(v.price_min, v.price_max)}</span>
                    {v.note && <span className="muted vnote">{v.note}</span>}
                  </span>
                </button>
                {isHttp(v.url) && <a href={v.url!} target="_blank" rel="noreferrer noopener">Sklep</a>}
              </div>
            ))}
          </section>

          <section className="form-block">
            <h3>Stan</h3>
            <fieldset className="seg" aria-label="Status">
              {STATUSES.map(([value, label]) => (
                <label key={value}><input type="radio" name="status" checked={f.status === value} onChange={() => set('status', value)} />{label}</label>
              ))}
            </fieldset>
            {showActual && (
              <Field label="Kwota rzeczywista, łącznie (zł)" error={errors.actual}>
                <input inputMode="decimal" value={f.actual} aria-invalid={!!errors.actual} onChange={(e) => set('actual', e.target.value)} />
              </Field>
            )}
          </section>

          <details className="more-fields" open={moreOpen}>
            <summary>Więcej</summary>
            <Select label="Źródło" value={f.source} options={SOURCES} onChange={(v) => set('source', v as Item['source'])} />
            <label className="check"><input type="checkbox" checked={f.included} onChange={(e) => set('included', e.target.checked)} />Liczę w sumie</label>
            <label className="check"><input type="checkbox" checked={f.optional} onChange={(e) => set('optional', e.target.checked)} />Opcjonalne</label>
            <Field label="Notatka">
              <textarea rows={3} value={f.note} onChange={(e) => set('note', e.target.value)} />
            </Field>
          </details>

          {id && <button type="button" className="btn danger sheet-delete" disabled={saving} onClick={() => void remove()}>Usuń (do kosza)</button>}
        </div>
      </Sheet>

      {variantEdit && liveItem && (
        <VariantForm
          key={variantEdit === 'new' ? 'new' : variantEdit.id}
          itemId={liveItem.id}
          unit={columns.unit}
          initial={variantEdit === 'new' ? null : variantEdit}
          actions={actions}
          onDone={() => setVariantEdit(null)}
        />
      )}
    </>
  )
}
