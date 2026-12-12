import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { Actions, Category } from '../types'

const moveTo = (ids: string[], id: string, index: number) => {
  const next = ids.filter((x) => x !== id)
  next.splice(index, 0, id)
  return next
}

/** Category rows, reordered by dragging the handle (mouse or touch) or with the arrow keys on it. */
export function CategoryList({ cats, actions, onEdit }: { cats: Category[]; actions: Actions; onEdit: (c: Category) => void }) {
  const list = useRef<HTMLDivElement>(null)
  // Local order while dragging and saving, so rows do not jump back before the reload.
  const [order, setOrder] = useState<string[] | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const saving = useRef(false)
  const ids = cats.map((c) => c.id)
  const shown = order ? order.flatMap((id) => cats.find((c) => c.id === id) ?? []) : cats

  const commit = async (next: string[]) => {
    if (next.join() === ids.join()) return setOrder(null)
    saving.current = true
    setOrder(next)
    await actions.reorder('categories', next)
    saving.current = false
    setOrder(null)
  }

  // Listeners sit on window: moving the dragged row in the DOM would drop pointer capture.
  const start = (e: PointerEvent, id: string) => {
    if (saving.current || e.button !== 0) return
    e.preventDefault()
    const pointer = e.pointerId
    let next = ids
    setDragId(id)
    setOrder(next)
    const move = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== pointer || !list.current) return
      const index = [...list.current.children].filter((row) => {
        const box = row.getBoundingClientRect()
        return (row as HTMLElement).dataset.id !== id && ev.clientY > box.top + box.height / 2
      }).length
      next = moveTo(next, id, index)
      setOrder(next)
      if (ev.clientY < 60) window.scrollBy(0, -12)
      else if (ev.clientY > window.innerHeight - 100) window.scrollBy(0, 12)
    }
    const end = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== pointer) return
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      setDragId(null)
      if (ev.type === 'pointerup') void commit(next)
      else setOrder(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }

  const key = (e: KeyboardEvent<HTMLButtonElement>, id: string) => {
    const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
    if (!step) return
    e.preventDefault()
    const index = ids.indexOf(id) + step
    if (saving.current || index < 0 || index >= ids.length) return
    const handle = e.currentTarget
    void commit(moveTo(ids, id, index))
    requestAnimationFrame(() => handle.focus())
  }

  return (
    <div className="card" ref={list}>
      {shown.length === 0 && <p className="empty muted">Brak kategorii.</p>}
      {shown.map((c) => (
        <div key={c.id} data-id={c.id} className={c.id === dragId ? 'line cat-row dragging' : 'line cat-row'}>
          <button
            type="button"
            className="drag-handle"
            aria-label={`Zmień kolejność: ${c.name}. Przeciągnij lub użyj strzałek góra i dół.`}
            onPointerDown={(e) => start(e, c.id)}
            onKeyDown={(e) => key(e, c.id)}
          >
            <span aria-hidden="true">⠿</span>
          </button>
          <button type="button" className="cat-edit" onClick={() => onEdit(c)}>
            <span className="wrap">
              <span className="cat-dot" style={{ background: c.color }} aria-hidden="true" />
              {c.name}
            </span>
            {c.in_contract && <small>objęta harmonogramem</small>}
          </button>
        </div>
      ))}
    </div>
  )
}
