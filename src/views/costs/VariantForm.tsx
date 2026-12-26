import { useState, type FormEvent } from 'react'
import { Sheet } from '../../ui/Sheet'
import { parseAmount } from '../../lib/format'
import type { Actions, Variant } from '../../types'
import { Photo, checkNum, isHttp, nul, numStr } from './shared'

type Props = { itemId: string; initial: Variant | null; actions: Actions; onDone: () => void }

/** Add or edit one variant of an item, in its own dialog. Rendered beside the item form, never inside it. */
export function VariantForm({ itemId, initial, actions, onDone }: Props) {
  const [name, setName] = useState(initial?.name ?? '')
  const [priceMin, setPriceMin] = useState(numStr(initial?.price_min))
  const [priceMax, setPriceMax] = useState(numStr(initial?.price_max))
  const [url, setUrl] = useState(initial?.url ?? '')
  const [imageUrl, setImageUrl] = useState(initial?.image_url ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [photoMsg, setPhotoMsg] = useState('')

  async function pickPhoto() {
    setBusy(true)
    setPhotoMsg('')
    try {
      const img = await actions.fetchImage(url.trim())
      if (img) setImageUrl(img)
      else setPhotoMsg('Nie udało się pobrać zdjęcia, wklej adres ręcznie')
    } finally {
      setBusy(false)
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!name.trim()) return setError('Podaj nazwę wariantu.')
    if (!checkNum(priceMin) || !checkNum(priceMax)) return setError('Kwota musi być liczbą, np. 1 234,50.')
    const min = parseAmount(priceMin)
    const max = parseAmount(priceMax)
    if (min !== null && max !== null && min > max) return setError('Kwota „od” nie może być większa niż „do”.')
    setError('')
    setBusy(true)
    try {
      const link = nul(url)
      let image = nul(imageUrl)
      if (link && isHttp(link) && !image) image = await actions.fetchImage(link)
      const values = { name: name.trim(), price_min: min, price_max: max, url: link, image_url: image, note: nul(note) }
      const row = initial ? { id: initial.id, ...values } : { item_id: itemId, selected: false, ...values }
      if (await actions.save('variants', row)) onDone()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet title={initial ? 'Edytuj wariant' : 'Nowy wariant'} onClose={onDone}>
      <form className="vform" onSubmit={submit}>
        <label className="field"><span>Nazwa</span><input value={name} onChange={(e) => setName(e.target.value)} required /></label>
        <div className="cols">
          <label className="field"><span>Kwota od</span><input inputMode="decimal" value={priceMin} onChange={(e) => setPriceMin(e.target.value)} /></label>
          <label className="field"><span>do</span><input inputMode="decimal" value={priceMax} onChange={(e) => setPriceMax(e.target.value)} /></label>
        </div>
        <label className="field"><span>Link do sklepu</span><input inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} /></label>
        <button type="button" className="btn ghost" disabled={busy || !url.trim()} onClick={pickPhoto}>Pobierz zdjęcie z linku</button>
        {photoMsg && <p className="form-error" role="alert">{photoMsg}</p>}
        <div className="vpreview"><Photo key={imageUrl} src={nul(imageUrl)} /></div>
        <label className="field"><span>Adres zdjęcia (opcjonalnie)</span><input inputMode="url" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} /></label>
        <label className="field"><span>Notatka</span><textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="row form-actions">
          <button type="button" className="btn ghost" disabled={busy} onClick={onDone}>Anuluj</button>
          <button type="submit" className="btn" disabled={busy}>Zapisz wariant</button>
        </div>
      </form>
    </Sheet>
  )
}
