import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { monthGrid, shiftDays, shiftMonth, todayIso } from '../lib/dates'

const utc = { timeZone: 'UTC' } as const
const full = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric', ...utc })
const heading = new Intl.DateTimeFormat('pl-PL', { month: 'long', year: 'numeric', ...utc })
const show = (format: Intl.DateTimeFormat, iso: string) => format.format(new Date(`${iso}T00:00:00Z`))
const WEEKDAYS = ['pn', 'wt', 'śr', 'cz', 'pt', 'so', 'nd']

/** Optional date, picked from the app's own calendar. The value is "yyyy-mm-dd" or empty. */
export function DateField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  /** The day the arrows are on; its month is the one shown. */
  const [cursor, setCursor] = useState(value || todayIso())
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  /** Set when the cursor moved by keyboard or on opening, so focus follows it. */
  const follow = useRef(false)
  const today = todayIso()

  useEffect(() => {
    if (!open || !follow.current) return
    follow.current = false
    root.current?.querySelector<HTMLElement>(`[data-day="${cursor}"]`)?.focus()
  }, [open, cursor])

  // The calendar opens low in a scrolling sheet: bring all of it into view.
  useEffect(() => {
    if (open) root.current?.scrollIntoView({ block: 'nearest' })
  }, [open])

  const toggle = () => {
    if (!open) {
      setCursor(value || today)
      follow.current = true
    }
    setOpen(!open)
  }

  const pick = (next: string) => {
    onChange(next)
    setOpen(false)
    trigger.current?.focus()
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      // Closes the calendar only, not the sheet around it.
      e.preventDefault()
      setOpen(false)
      trigger.current?.focus()
      return
    }
    if (!(e.target as HTMLElement).dataset.day) return
    const days = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
    const months = { PageUp: -1, PageDown: 1 }[e.key]
    if (days === undefined && months === undefined) return
    e.preventDefault()
    follow.current = true
    setCursor(days !== undefined ? shiftDays(cursor, days) : shiftMonth(cursor, months!))
  }

  return (
    <div className="field datefield" ref={root}>
      <span id={id}>{label}</span>
      <button ref={trigger} type="button" className="date-trigger" aria-labelledby={`${id} ${id}-value`} aria-expanded={open} onClick={toggle}>
        <span id={`${id}-value`}>{value ? show(full, value) : 'bez terminu'}</span>
      </button>
      {open && (
        <div className="calendar" role="group" aria-label="Kalendarz" onKeyDown={onKeyDown}>
          <div className="cal-head">
            <button type="button" className="cal-nav prev" aria-label="Poprzedni miesiąc" onClick={() => setCursor(shiftMonth(cursor, -1))} />
            <strong aria-live="polite">{show(heading, cursor)}</strong>
            <button type="button" className="cal-nav next" aria-label="Następny miesiąc" onClick={() => setCursor(shiftMonth(cursor, 1))} />
          </div>
          <div className="cal-grid">
            {WEEKDAYS.map((d) => <span key={d} className="cal-week" aria-hidden="true">{d}</span>)}
            {monthGrid(cursor).map((day, i) => day ? (
              <button
                key={day}
                type="button"
                data-day={day}
                className={day === today ? 'cal-day today' : 'cal-day'}
                tabIndex={day === cursor ? 0 : -1}
                aria-pressed={day === value}
                aria-label={show(full, day)}
                onClick={() => pick(day)}
              >
                {Number(day.slice(8))}
              </button>
            ) : <span key={`empty-${i}`} />)}
          </div>
          <div className="cal-foot">
            <button type="button" className="btn ghost" onClick={() => pick(today)}>Dziś</button>
            <button type="button" className="btn ghost" onClick={() => pick('')}>Bez terminu</button>
          </div>
        </div>
      )}
    </div>
  )
}
