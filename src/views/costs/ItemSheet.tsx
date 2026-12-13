import { useId, useState, type FormEvent } from 'react'
import { Sheet } from '../../ui/Sheet'
import { parseAmount } from '../../lib/format'
import type { Actions, Data, Item, Variant } from '../../types'
import { Photo, checkNum, isHttp, nul, numStr, priceText } from './shared'
import { VariantForm } from './VariantForm'

type Form = {
  name: string; categoryId: string; room: string; source: Item['source']
  priceMin: string; priceMax: string; quantity: string; unit: string
  status: Item['status']; actual: string; included: boolean; optional: boolean; note: string
}

function toForm(item: Item | undefined, categoryId: string): Form {
  return {
    name: item?.name ?? '', categoryId: item?.category_id ?? categoryId, room: item?.room ?? '',
    source: item?.source ?? 'own', priceMin: numStr(item?.price_min), priceMax: numStr(item?.price_max),
    quantity: numStr(item?.quantity), unit: item?.unit ?? '', status: item?.status ?? 'estimate',
    actual: numStr(item?.actual), included: item?.included ?? true, optional: item?.optional ?? false,
    note: item?.note ?? '',
  }
}

const nextPosition = (items: Item[], categoryId: string) =>
  Math.max(-1, ...items.filter((i) => i.category_id === categoryId).map((i) => i.position)) + 1

type Props = {
  data: Data
  /** null means a new item. */
  itemId: string | null
  defaultCategoryId: string | null
  actions: Actions
  onClose: () => void
}

/** Edit form for one item (or a new one), plus the variants of an existing item. Render only while open. */
export function ItemSheet({ data, itemId, defaultCategoryId, actions, onClose }: Props) {
  const liveItem = itemId ? data.items.find((i) => i.id === itemId) : undefined
  const [f, setF] = useState<Form>(() => toForm(liveItem, defaultCategoryId ?? data.categories[0]?.id ?? ''))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [variantEdit, setVariantEdit] = useState<Variant | 'new' | null>(null)
  const [variantBusy, setVariantBusy] = useState(false)
  const listId = useId()
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setF((prev) => ({ ...prev, [key]: value }))

  const rooms = [...new Set(data.items.map((i) => i.room?.trim()).filter((r): r is string => !!r))].sort((a, b) => a.localeCompare(b, 'pl'))
  const variants = liveItem ? data.variants.filter((v) => v.item_id === liveItem.id) : []
  const showActual = f.status === 'paid' || f.actual.trim() !== ''

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!f.name.trim()) return setError('Podaj nazwę pozycji.')
    if (![f.priceMin, f.priceMax, f.quantity, f.actual].every(checkNum)) return setError('Kwota musi być liczbą, np. 1 234,50.')
    const min = parseAmount(f.priceMin)
    const max = parseAmount(f.priceMax)
    if (min !== null && max !== null && min > max) return setError('Kwota „od” nie może być większa niż „do”.')
    setError('')
    const moved = !liveItem || liveItem.category_id !== f.categoryId
    const position = liveItem && !moved ? liveItem.position : nextPosition(data.items, f.categoryId)
    const row = {
      ...(itemId ? { id: itemId } : {}),
      category_id: f.categoryId, name: f.name.trim(), note: nul(f.note), room: nul(f.room), source: f.source,
      price_min: min, price_max: max, quantity: parseAmount(f.quantity), unit: nul(f.unit), status: f.status,
      actual: parseAmount(f.actual), included: f.included, optional: f.optional, position,
    }
    setSaving(true)
    try {
      if (await actions.save('items', row)) onClose()
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!itemId) return
    setSaving(true)
    try {
      if (await actions.remove('items', itemId)) onClose()
    } finally {
      setSaving(false)
    }
  }

  const runVariant = async (fn: () => Promise<unknown>) => {
    setVariantBusy(true)
    try {
      await fn()
    } finally {
      setVariantBusy(false)
    }
  }

  /** Selecting first clears the previously selected variant of this item. */
  const choose = async (v: Variant, pick: boolean) => {
    let ok = true
    if (pick) {
      for (const other of variants) {
        if (other.selected && other.id !== v.id) ok = (await actions.save('variants', { id: other.id, selected: false })) && ok
      }
    }
    if (ok) await actions.save('variants', { id: v.id, selected: pick })
  }

  const removeVariant = async (v: Variant) => {
    if (variantEdit && variantEdit !== 'new' && variantEdit.id === v.id) setVariantEdit(null)
    await actions.remove('variants', v.id)
  }

  return (
    <Sheet title={itemId ? 'Edytuj pozycję' : 'Nowa pozycja'} onClose={onClose}>
      <form onSubmit={submit}>
        <label className="field"><span>Nazwa</span><input value={f.name} onChange={(e) => set('name', e.target.value)} required /></label>
        <label className="field">
          <span>Kategoria</span>
          <select value={f.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
            {data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Pokój</span>
          <input list={listId} value={f.room} onChange={(e) => set('room', e.target.value)} />
          <datalist id={listId}>{rooms.map((r) => <option key={r} value={r} />)}</datalist>
        </label>
        <label className="field">
          <span>Źródło</span>
          <select value={f.source} onChange={(e) => set('source', e.target.value as Item['source'])}>
            <option value="own">Własna</option>
            <option value="gm">GM Design</option>
            <option value="termolit">Termolit</option>
          </select>
        </label>
        <div className="cols">
          <label className="field"><span>Kwota od</span><input inputMode="decimal" value={f.priceMin} onChange={(e) => set('priceMin', e.target.value)} /></label>
          <label className="field"><span>do</span><input inputMode="decimal" value={f.priceMax} onChange={(e) => set('priceMax', e.target.value)} /></label>
        </div>
        <div className="cols">
          <label className="field"><span>Ilość</span><input inputMode="decimal" value={f.quantity} onChange={(e) => set('quantity', e.target.value)} /></label>
          <label className="field"><span>Jednostka</span><input value={f.unit} onChange={(e) => set('unit', e.target.value)} /></label>
        </div>
        <p className="hint">Gdy podasz ilość lub jednostkę, ceny są za jednostkę. Ilość mnoży cenę. Jednostka bez ilości nie jest wyceniana.</p>
        <label className="field">
          <span>Status</span>
          <select value={f.status} onChange={(e) => set('status', e.target.value as Item['status'])}>
            <option value="estimate">Szacunek</option>
            <option value="confirmed">Potwierdzone</option>
            <option value="paid">Zapłacone</option>
          </select>
        </label>
        {showActual && (
          <label className="field"><span>Kwota rzeczywista</span><input inputMode="decimal" value={f.actual} onChange={(e) => set('actual', e.target.value)} /></label>
        )}
        <label className="check"><input type="checkbox" checked={f.included} onChange={(e) => set('included', e.target.checked)} />Liczę w sumie</label>
        <label className="check"><input type="checkbox" checked={f.optional} onChange={(e) => set('optional', e.target.checked)} />Opcjonalne</label>
        <label className="field"><span>Notatka</span><textarea rows={3} value={f.note} onChange={(e) => set('note', e.target.value)} /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="row form-actions">
          {itemId ? <button type="button" className="btn danger" disabled={saving} onClick={remove}>Usuń (do kosza)</button> : <span />}
          <button type="submit" className="btn" disabled={saving}>Zapisz</button>
        </div>
      </form>

      {liveItem && (
        <section className="vsection">
          <div className="row">
            <h3>Warianty</h3>
            <button type="button" className="btn ghost" disabled={variantBusy} onClick={() => setVariantEdit('new')}>+ Dodaj wariant</button>
          </div>
          {variants.length === 0 && <p className="muted">Brak wariantów.</p>}
          {variants.map((v) => (
            <div className="vrow" key={v.id}>
              <Photo key={v.image_url ?? ''} src={v.image_url} />
              <div>
                <strong>{v.name}</strong>{v.selected && <span className="muted"> · wybrany</span>}
                <div className="muted">{priceText(v.price_min, v.price_max)}</div>
                {isHttp(v.url) && <a href={v.url!} target="_blank" rel="noreferrer noopener">Otwórz sklep</a>}
                <div className="acts">
                  <button type="button" className="btn ghost" disabled={variantBusy} onClick={() => runVariant(() => choose(v, !v.selected))}>
                    {v.selected ? 'Odznacz' : 'Wybierz'}
                  </button>
                  <button type="button" className="btn ghost" disabled={variantBusy} onClick={() => setVariantEdit(v)}>Edytuj</button>
                  <button type="button" className="btn danger" disabled={variantBusy} onClick={() => runVariant(() => removeVariant(v))}>Usuń</button>
                </div>
              </div>
            </div>
          ))}
          {variantEdit && (
            <VariantForm
              key={variantEdit === 'new' ? 'new' : variantEdit.id}
              itemId={liveItem.id}
              initial={variantEdit === 'new' ? null : variantEdit}
              actions={actions}
              onDone={() => setVariantEdit(null)}
            />
          )}
        </section>
      )}
    </Sheet>
  )
}
