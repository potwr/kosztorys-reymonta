import { useState } from 'react'
import { parseAmount, zl, zlRange } from '../../lib/format'
import type { Item } from '../../types'

export const STATUS: Record<Item['status'], string> = { estimate: 'szacunek', confirmed: 'potwierdzone', paid: 'zapłacone' }

/** Text value for an amount input: null becomes empty, 12.5 becomes "12,5". */
export const numStr = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','))
/** Trimmed text, or null when empty. */
export const nul = (s: string) => (s.trim() === '' ? null : s.trim())
/** True when the text is empty or a valid amount. */
export const checkNum = (s: string) => s.trim() === '' || parseAmount(s) !== null
export const isHttp = (u: string | null | undefined) => !!u && (u.startsWith('http://') || u.startsWith('https://'))

export function priceText(min: number | null, max: number | null): string {
  if (min == null && max == null) return 'bez ceny'
  if (min == null || max == null) return zl(min ?? max ?? 0)
  return zlRange(min, max)
}

/** Dark text on light swatches, white on dark ones. */
export function textOn(color: string): string {
  let hex = color.trim().replace('#', '')
  if (/^[0-9a-f]{3}$/i.test(hex)) hex = hex.split('').map((c) => c + c).join('')
  if (!/^[0-9a-f]{6}$/i.test(hex)) return '#fff'
  const n = parseInt(hex, 16)
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return lum > 0.55 ? '#202028' : '#fff'
}

/** Photo, or the "brak zdjęcia" placeholder when there is no src or it fails to load. */
export function Photo({ src }: { src: string | null }) {
  const [failed, setFailed] = useState<string | null>(null)
  if (!src || failed === src) return <div className="photo ph">brak zdjęcia</div>
  return <img className="photo" src={src} alt="" loading="lazy" onError={() => setFailed(src)} />
}
