import { useId, useState } from 'react'

/** Wall-paint colours: distinct from each other, readable as category bands. */
const PALETTE: [string, string][] = [
  ['#2e5e8c', 'Niebieski'], ['#7fb2c9', 'Błękit'], ['#1f7a70', 'Morski'], ['#5b7f4a', 'Oliwka'],
  ['#a9c29b', 'Szałwia'], ['#e3b23c', 'Musztarda'], ['#d97b3f', 'Terakota'], ['#a3341f', 'Cegła'],
  ['#d98c9a', 'Róż'], ['#7a4e7e', 'Śliwka'], ['#8a6a50', 'Orzech'], ['#cccccc', 'Jasny szary'],
]

const isHex = (s: string) => /^#[0-9a-f]{6}$/i.test(s)

/** Palette swatches plus a hex box for any other colour. */
export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId()
  const [typed, setTyped] = useState(value)
  const pick = (color: string) => { setTyped(color); onChange(color) }

  const type = (text: string) => {
    setTyped(text)
    const hex = text.trim().startsWith('#') ? text.trim() : `#${text.trim()}`
    if (isHex(hex)) onChange(hex.toLowerCase())
  }

  return (
    <div className="field">
      <span id={id}>{label}</span>
      <fieldset className="swatches" aria-labelledby={id}>
        {PALETTE.map(([color, name]) => (
          <label key={color} style={{ background: color }} title={name}>
            <input type="radio" name={id} aria-label={name} checked={value.toLowerCase() === color} onChange={() => pick(color)} />
          </label>
        ))}
      </fieldset>
      <div className="hex">
        <i style={{ background: value }} aria-hidden="true" />
        <input aria-label="Własny kolor, zapis szesnastkowy" value={typed} maxLength={7} spellCheck={false} autoCapitalize="off" onChange={(e) => type(e.target.value)} onBlur={() => setTyped(value)} />
      </div>
    </div>
  )
}
