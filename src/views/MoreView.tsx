import { useState } from 'react'
import type { Category, Data, Table, ViewProps } from '../types'
import { parseAmount } from '../lib/format'
import { toCsv } from '../lib/csv'
import { Sheet } from '../ui/Sheet'
import { CategoryList } from './CategoryList'
import './more.css'

type Actions = ViewProps['actions']

export function MoreView({ data, all, actions }: ViewProps) {
  return (
    <div className="more-root">
      <BudgetSection budget={data.settings.budget} actions={actions} />
      <CategoriesSection data={data} actions={actions} />
      <TrashSection all={all} actions={actions} />
      <ExportSection data={data} />
    </div>
  )
}

function BudgetSection({ budget, actions }: { budget: number; actions: Actions }) {
  const [value, setValue] = useState(budget.toFixed(2).replace('.', ','))
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async () => {
    const parsed = parseAmount(value)
    if (parsed === null) {
      setError('Podaj kwotę, np. 150000.')
      return
    }
    setError('')
    setInfo('')
    setBusy(true)
    const ok = await actions.save('settings', { id: 1, budget: parsed })
    setBusy(false)
    if (ok) setInfo('Zapisano.')
  }

  return (
    <section className="pad">
      <h2>Budżet</h2>
      <div className="card">
        <label className="field">
          <span>Budżet (zł)</span>
          <input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
        {error && <p className="notice" role="alert">{error}</p>}
        {info && <p className="muted more-info" role="status">{info}</p>}
        <div className="more-actions">
          <button type="button" className="btn" disabled={busy} onClick={() => void save()}>Zapisz</button>
        </div>
      </div>
    </section>
  )
}

function CategoriesSection({ data, actions }: { data: Data; actions: Actions }) {
  const cats = [...data.categories].sort((a, b) => a.position - b.position)
  const nextPosition = cats.reduce((m, c) => Math.max(m, c.position), 0) + 1
  const [editing, setEditing] = useState<Category | 'new' | null>(null)

  return (
    <section className="pad">
      <h2>Kategorie</h2>
      {cats.length > 1 && <p className="muted">Przeciągnij za uchwyt, aby zmienić kolejność.</p>}
      <CategoryList cats={cats} actions={actions} onEdit={setEditing} />
      <div className="more-actions">
        <button type="button" className="btn" onClick={() => setEditing('new')}>+ Dodaj kategorię</button>
      </div>

      {editing && (
        <CategorySheet
          key={editing === 'new' ? 'new' : editing.id}
          category={editing === 'new' ? null : editing}
          position={nextPosition}
          actions={actions}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  )
}

function CategorySheet({ category, position, actions, onClose }: {
  category: Category | null
  position: number
  actions: Actions
  onClose: () => void
}) {
  const [name, setName] = useState(category?.name ?? '')
  const [color, setColor] = useState(category?.color ?? '#cccccc')
  const [inContract, setInContract] = useState(category?.in_contract ?? false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const save = async () => {
    if (!name.trim()) {
      setError('Podaj nazwę kategorii.')
      return
    }
    setError('')
    setBusy(true)
    const ok = await actions.save('categories', {
      ...(category ? { id: category.id } : { position }),
      name: name.trim(),
      color,
      in_contract: inContract,
    })
    setBusy(false)
    if (ok) onClose()
  }

  const remove = async () => {
    if (!category) return
    const sure = window.confirm(
      `Usunąć kategorię „${category.name}”? Wszystkie pozycje w niej znikną z kosztorysu, dopóki nie przywrócisz kategorii z Kosza.`,
    )
    if (!sure) return
    setBusy(true)
    const ok = await actions.remove('categories', category.id)
    setBusy(false)
    if (ok) onClose()
  }

  return (
    <Sheet title={category ? 'Kategoria' : 'Nowa kategoria'} onClose={onClose}>
      <label className="field">
        <span>Nazwa</span>
        <input value={name} required onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="field">
        <span>Kolor</span>
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
      </label>
      <label className="check">
        <input type="checkbox" checked={inContract} onChange={(e) => setInContract(e.target.checked)} />
        Pozycje objęte harmonogramem płatności
      </label>
      {error && <p className="notice" role="alert">{error}</p>}
      <div className="wrap more-actions">
        <button type="button" className="btn" disabled={busy} onClick={() => void save()}>Zapisz</button>
        {category && (
          <>
            <button type="button" className="btn danger" disabled={busy} onClick={() => void remove()}>Usuń (do kosza)</button>
          </>
        )}
      </div>
    </Sheet>
  )
}

type TrashRow = { key: string; table: Exclude<Table, 'settings'>; id: string; label: string; name: string; deleted_at: string }

function TrashSection({ all, actions }: { all: Data; actions: Actions }) {
  const gather = (
    table: Exclude<Table, 'settings'>,
    label: string,
    rows: { id: string; name: string; deleted_at: string | null }[],
  ): TrashRow[] =>
    rows.flatMap((r) => (r.deleted_at ? [{ key: `${table}:${r.id}`, table, id: r.id, label, name: r.name, deleted_at: r.deleted_at }] : []))

  const rows = [
    ...gather('categories', 'Kategoria', all.categories),
    ...gather('items', 'Pozycja', all.items),
    ...gather('variants', 'Wariant', all.variants),
    ...gather('payments', 'Płatność', all.payments),
  ].sort((a, b) => b.deleted_at.localeCompare(a.deleted_at))

  const [busy, setBusy] = useState(false)
  const restore = async (row: TrashRow) => {
    setBusy(true)
    await actions.restore(row.table, row.id)
    setBusy(false)
  }

  return (
    <section className="pad">
      <h2>Kosz</h2>
      {rows.length === 0 ? (
        <p className="empty muted">Kosz jest pusty</p>
      ) : (
        <div className="card">
          {rows.map((r) => (
            <div key={r.key} className="line">
              <span>
                <small>{r.label}</small>
                {r.name}
              </span>
              <button type="button" className="btn ghost" disabled={busy} onClick={() => void restore(r)}>Przywróć</button>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function ExportSection({ data }: { data: Data }) {
  const exportCsv = () => {
    const blob = new Blob([toCsv(data)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `kosztorys-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <section className="pad">
      <h2>Eksport</h2>
      <div className="more-actions">
        <button type="button" className="btn" onClick={exportCsv}>Eksport do CSV</button>
      </div>
    </section>
  )
}
