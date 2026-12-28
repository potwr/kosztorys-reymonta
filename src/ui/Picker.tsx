import { useEffect, useId, useState, type KeyboardEvent } from 'react'

type Option = { value: string; label: string }

/** Shared listbox behaviour: focus stays on the control, arrows move the highlight. */
function useList(count: number, pick: (index: number) => void) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)

  useEffect(() => {
    if (open && active >= 0) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [id, open, active])

  const show = (index = -1) => { setActive(index); setOpen(true) }
  const hide = () => { setOpen(false); setActive(-1) }
  const choose = (index: number) => { pick(index); hide() }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) return show(0)
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((a) => (a < 0 ? (step > 0 ? 0 : count - 1) : (a + step + count) % count))
    } else if (e.key === 'Enter' && open && active >= 0 && active < count) {
      e.preventDefault()
      choose(active)
    } else if (e.key === 'Escape' && open) {
      // Closes the list only, not the sheet around it.
      e.preventDefault()
      hide()
    }
  }

  return { id, open: open && count > 0, active, show, hide, choose, onKeyDown }
}

function Options({ list, options, value }: { list: ReturnType<typeof useList>; options: Option[]; value: string }) {
  if (!list.open) return null
  return (
    // preventDefault keeps focus on the control, so its blur does not close the list before the click.
    <ul className="picker-list" role="listbox" id={list.id} onMouseDown={(e) => e.preventDefault()}>
      {options.map((o, i) => (
        <li
          key={o.value}
          id={`${list.id}-${i}`}
          role="option"
          aria-selected={o.value === value}
          className={i === list.active ? 'active' : undefined}
          onClick={() => list.choose(i)}
        >
          {o.label}
        </li>
      ))}
    </ul>
  )
}

/** Choice of exactly one of the given options. */
export function Select({ label, value, options, onChange }: { label: string; value: string; options: Option[]; onChange: (value: string) => void }) {
  const list = useList(options.length, (i) => onChange(options[i].value))
  const labelId = useId()
  const current = options.findIndex((o) => o.value === value)
  return (
    <div className="field picker">
      <span id={labelId}>{label}</span>
      <button
        type="button"
        role="combobox"
        aria-labelledby={labelId}
        aria-expanded={list.open}
        aria-controls={list.id}
        aria-activedescendant={list.open && list.active >= 0 ? `${list.id}-${list.active}` : undefined}
        // Safari does not focus a clicked button, and blur is what closes the list.
        onClick={(e) => { e.currentTarget.focus(); if (list.open) list.hide(); else list.show(current) }}
        onKeyDown={list.onKeyDown}
        onBlur={list.hide}
      >
        {options[current]?.label}
      </button>
      <Options list={list} options={options} value={value} />
    </div>
  )
}

/** Free text with suggestions from earlier entries. */
export function Combo({ label, value, suggestions, onChange }: { label: string; value: string; suggestions: string[]; onChange: (value: string) => void }) {
  const typed = value.trim().toLocaleLowerCase('pl')
  // An exact match shows everything again, so another suggestion can be picked.
  const exact = suggestions.some((s) => s.toLocaleLowerCase('pl') === typed)
  const options = suggestions
    .filter((s) => exact || s.toLocaleLowerCase('pl').includes(typed))
    .map((s) => ({ value: s, label: s }))
  const list = useList(options.length, (i) => onChange(options[i].value))
  const labelId = useId()
  return (
    <div className="field picker">
      <span id={labelId}>{label}</span>
      <input
        role="combobox"
        aria-labelledby={labelId}
        aria-expanded={list.open}
        aria-controls={list.id}
        aria-autocomplete="list"
        aria-activedescendant={list.open && list.active >= 0 ? `${list.id}-${list.active}` : undefined}
        autoComplete="off"
        value={value}
        onChange={(e) => { onChange(e.target.value); list.show() }}
        onFocus={() => list.show()}
        onClick={() => list.show()}
        onKeyDown={list.onKeyDown}
        onBlur={list.hide}
      />
      <Options list={list} options={options} value={value} />
    </div>
  )
}
