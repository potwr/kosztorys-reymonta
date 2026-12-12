const pln = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 0, useGrouping: 'always' })
const plnExact = new Intl.NumberFormat('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' })
export const zl = (n: number) => `${pln.format(n)} zł`
export const zlExact = (n: number) => `${plnExact.format(n)} zł`
export const zlRange = (min: number, max: number) => (min === max ? zl(min) : `${pln.format(min)}–${pln.format(max)} zł`)
const plural = new Intl.PluralRules('pl-PL')
export const positions = (n: number) => `${n} ${{ one: 'pozycja', few: 'pozycje' }[plural.select(n) as 'one' | 'few'] ?? 'pozycji'}`
/** Accepts "1 234,56" or "1234.56"; empty or invalid gives null. */
export const parseAmount = (s: string): number | null => {
  const t = s.replace(/\s/g, '').replace(',', '.')
  const n = Number(t)
  return t !== '' && Number.isFinite(n) && n >= 0 ? n : null
}
