import { useRef, useState, type ClipboardEvent } from 'react'
import { Field } from '../../ui/Field'
import { Sheet } from '../../ui/Sheet'
import { useErrors } from '../../ui/useErrors'
import { parseAmount } from '../../lib/format'
import type { Actions, Variant } from '../../types'
import { Photo, checkNum, isHttp, nul, numStr } from './shared'

type Props = { itemId: string; unit: string | null; initial: Variant | null; actions: Actions; onDone: () => void }

/** Add or edit one variant of an item, in its own dialog. A pasted shop link fills the empty fields. */
export function VariantForm({ itemId, unit, initial, actions, onDone }: Props) {
  const [start] = useState(() => ({
    url: initial?.url ?? '', name: initial?.name ?? '', priceMin: numStr(initial?.price_min),
    priceMax: numStr(initial?.price_max), imageUrl: initial?.image_url ?? '', note: initial?.note ?? '',
  }))
  const [f, setF] = useState(start)
  const [busy, setBusy] = useState(false)
  const [fetching, setFetching] = useState(false)
  const [linkMsg, setLinkMsg] = useState('')
  const [manualPhoto, setManualPhoto] = useState(false)
  const { errors, check, root } = useErrors<'name' | 'priceMin' | 'priceMax'>()
  /** The link already asked about, so leaving the field does not ask again. */
  const asked = useRef(start.url.trim())
  const set = (patch: Partial<typeof start>) => setF((prev) => ({ ...prev, ...patch }))

  /** `replacePhoto` overwrites the photo; text fields are only ever filled when empty. */
  async function read(raw: string, replacePhoto: boolean) {
    const link = raw.trim()
    if (!isHttp(link)) return
    asked.current = link
    setFetching(true)
    setLinkMsg('')
    const found = await actions.fetchPreview(link).catch(() => null)
    if (asked.current !== link) return
    setFetching(false)
    setF((prev) => ({
      ...prev,
      name: prev.name.trim() || !found?.title ? prev.name : found.title,
      priceMin: prev.priceMin.trim() || prev.priceMax.trim() || !found?.price ? prev.priceMin : numStr(found.price),
      imageUrl: found?.image && (replacePhoto || !prev.imageUrl.trim()) ? found.image : prev.imageUrl,
    }))
    if (!found?.image) setManualPhoto(true)
    const missing = [!found?.title && 'nazwy', !found?.price && 'ceny', !found?.image && 'zdjęcia'].filter(Boolean)
    if (missing.length) setLinkMsg(`Sklep nie podał: ${missing.join(', ')}. Uzupełnij ręcznie.`)
    else setLinkMsg(unit ? `Sprawdź, czy cena jest za ${unit}.` : 'Sprawdź nazwę i cenę ze sklepu.')
  }

  const readIfNew = (raw: string) => { if (raw.trim() !== asked.current) void read(raw, false) }

  const paste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text').trim()
    if (!isHttp(text)) return
    e.preventDefault()
    set({ url: text })
    readIfNew(text)
  }

  async function submit() {
    if (busy || fetching) return
    const min = parseAmount(f.priceMin)
    const max = parseAmount(f.priceMax)
    const number = 'Wpisz liczbę, np. 1 234,50.'
    const ok = check({
      name: !f.name.trim() && 'Podaj nazwę wariantu.',
      priceMin: !checkNum(f.priceMin) && number,
      priceMax: !checkNum(f.priceMax) ? number : min !== null && max !== null && min > max && 'Mniej niż „od”.',
    })
    if (!ok) return
    setBusy(true)
    try {
      const values = { name: f.name.trim(), price_min: min, price_max: max, url: nul(f.url), image_url: nul(f.imageUrl), note: nul(f.note) }
      const row = initial ? { id: initial.id, ...values } : { item_id: itemId, selected: false, ...values }
      if (await actions.save('variants', row)) onDone()
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!initial) return
    setBusy(true)
    try {
      if (await actions.remove('variants', initial.id)) onDone()
    } finally {
      setBusy(false)
    }
  }

  const showPhotoField = manualPhoto || (!f.imageUrl && !f.url.trim())
  const per = unit ? ` za ${unit}` : ''

  return (
    <Sheet
      title={initial ? 'Edytuj wariant' : 'Nowy wariant'}
      onClose={onDone}
      onSubmit={submit}
      dirty={JSON.stringify(f) !== JSON.stringify(start)}
      footer={<button type="submit" className="btn" disabled={busy || fetching}>{fetching ? 'Pobieram dane z linku…' : 'Zapisz wariant'}</button>}
    >
      <div ref={root}>
        <Field label="Link do sklepu">
          <input type="url" inputMode="url" value={f.url} onChange={(e) => set({ url: e.target.value })} onPaste={paste} onBlur={(e) => readIfNew(e.target.value)} />
        </Field>
        <p className="hint" role="status">{fetching ? 'Pobieram nazwę, cenę i zdjęcie…' : linkMsg || 'Po wklejeniu linku uzupełnię puste pola.'}</p>
        <Field label="Nazwa" error={errors.name}>
          <input value={f.name} aria-invalid={!!errors.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <div className="cols">
          <Field label={`Cena od${per} (zł)`} error={errors.priceMin}>
            <input inputMode="decimal" value={f.priceMin} aria-invalid={!!errors.priceMin} onChange={(e) => set({ priceMin: e.target.value })} />
          </Field>
          <Field label="do (zł)" error={errors.priceMax}>
            <input inputMode="decimal" value={f.priceMax} aria-invalid={!!errors.priceMax} onChange={(e) => set({ priceMax: e.target.value })} />
          </Field>
        </div>
        {f.imageUrl && <div className="vpreview"><Photo key={f.imageUrl} src={nul(f.imageUrl)} /></div>}
        <div className="vform-photo">
          {isHttp(f.url.trim()) && <button type="button" className="btn ghost" disabled={fetching} onClick={() => void read(f.url, true)}>Pobierz z linku</button>}
          {!showPhotoField && <button type="button" className="btn ghost" onClick={() => setManualPhoto(true)}>Inny adres zdjęcia</button>}
        </div>
        {showPhotoField && (
          <Field label="Adres zdjęcia (opcjonalnie)">
            <input inputMode="url" value={f.imageUrl} onChange={(e) => set({ imageUrl: e.target.value })} />
          </Field>
        )}
        <Field label="Notatka">
          <textarea rows={2} value={f.note} onChange={(e) => set({ note: e.target.value })} />
        </Field>
        {initial && <button type="button" className="btn danger sheet-delete" disabled={busy} onClick={() => void remove()}>Usuń (do kosza)</button>}
      </div>
    </Sheet>
  )
}
