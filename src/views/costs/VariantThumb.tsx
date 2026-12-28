import { useEffect, useRef, useState } from 'react'
import type { Variant } from '../../types'
import { Photo, isHttp, priceText } from './shared'

const ShopIcon = () => <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3H3v10h10v-3M9 3h4v4M13 3 7.5 8.5" /></svg>
const EditIcon = () => <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M11 2.5 13.5 5 6 12.5l-3.2.7.7-3.2z" /></svg>

/** Variant thumbnail on the costs list. Hover or tap shows the shop link and the edit button over the photo. */
export function VariantThumb({ variant: v, onEdit }: { variant: Variant; onEdit: () => void }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  // A tap elsewhere or Escape closes; iOS does not blur a tapped button, so focus cannot do it.
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  const cls = ['vth', v.selected && 'on', open && 'open'].filter(Boolean).join(' ')

  return (
    <div className={cls} ref={root}>
      <div className="shot">
        <button type="button" className="shot-hit" aria-label={`Akcje: ${v.name}`} aria-expanded={open} onClick={() => setOpen(true)}>
          <Photo key={v.image_url ?? ''} src={v.image_url} />
        </button>
        <div className="over" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false) }}>
          {isHttp(v.url)
            ? <a className="act" href={v.url!} target="_blank" rel="noreferrer noopener" aria-label={`Sklep: ${v.name}`} onClick={() => setOpen(false)}><ShopIcon />Sklep</a>
            : <button type="button" className="act" disabled title="Brak linku do sklepu"><ShopIcon />Brak linku</button>}
          <button type="button" className="act" aria-label={`Edytuj: ${v.name}`} onClick={() => { setOpen(false); onEdit() }}><EditIcon />Edytuj</button>
        </div>
      </div>
      <span>{v.name}, {priceText(v.price_min, v.price_max)}</span>
    </div>
  )
}
