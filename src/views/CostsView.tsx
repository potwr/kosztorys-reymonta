import { useMemo, useState } from 'react'
import { byRoom, itemRange, summarize } from '../lib/calc'
import { positions, zl, zlRange } from '../lib/format'
import type { Category, Item, ViewProps, Variant } from '../types'
import { ItemSheet } from './costs/ItemSheet'
import { VariantForm } from './costs/VariantForm'
import { VariantThumb } from './costs/VariantThumb'
import { STATUS, textOn } from './costs/shared'
import './costs.css'

type Sum = ReturnType<typeof summarize>

const goTo = (id: string) => {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.getElementById(`cat-${id}`)?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' })
}

/** Koszty: budget header with swatch fan bar, filters, one colour band per category. */
export function CostsView({ data, actions }: ViewProps) {
  const [room, setRoom] = useState<string | null>(null)
  const [editor, setEditor] = useState<{ itemId: string | null; categoryId: string | null } | null>(null)
  const [variantEdit, setVariantEdit] = useState<{ variant: Variant; unit: string | null } | null>(null)
  const { categories, items, variants, settings } = data

  const rooms = useMemo(
    () => [...new Set(items.map((i) => i.room?.trim()).filter((r): r is string => !!r))].sort((a, b) => a.localeCompare(b, 'pl')),
    [items],
  )
  const activeRoom = room !== null && rooms.includes(room) ? room : null
  const included = useMemo(() => items.filter((i) => i.included), [items])
  const total = useMemo(() => summarize(included, variants), [included, variants])
  const sums = useMemo(
    () => new Map(categories.map((c) => [c.id, summarize(included.filter((i) => i.category_id === c.id), variants)] as const)),
    [categories, included, variants],
  )

  if (categories.length === 0) return <p className="empty">Brak kategorii kosztorysu.</p>

  const budget = settings.budget
  const left = budget - total.mid
  const over = left < 0
  const denom = Math.max(budget, total.mid)
  const pct = (n: number) => (denom > 0 ? `${(n / denom) * 100}%` : '0%')

  return (
    <div className="b">
      <div className="c-side">
        <header className="c-head">
          <p className="sub">{over ? 'Przekroczone o' : `Zostaje z ${zl(budget)}`}</p>
          <p className={over ? 'big num bad' : 'big num'}>{zl(Math.abs(left))}</p>
          <p className="sub">Razem {zl(total.mid)}, widełki {zlRange(total.min, total.max)}</p>
          <div className="fan" aria-hidden="true">
            {/* A zero-width segment would still take a gap, doubling the space between its neighbours. */}
            {categories.filter((c) => sums.get(c.id)!.mid > 0).map((c) => (
              <i key={c.id} title={c.name} style={{ width: pct(sums.get(c.id)!.mid), background: c.color }} />
            ))}
            {left > 0 && <i className="rest" style={{ width: pct(left) }} />}
          </div>
        </header>

        <div className="c-body">
          {rooms.length > 0 && (
            <div className="chips-row" role="group" aria-label="Filtr według pokoju">
              <button type="button" className="chip" aria-pressed={activeRoom === null} onClick={() => setRoom(null)}>Wszystkie</button>
              {rooms.map((r) => (
                <button key={r} type="button" className="chip" aria-pressed={activeRoom === r} onClick={() => setRoom(r)}>{r}</button>
              ))}
            </div>
          )}
          {total.unpriced > 0 && <p className="notice">{positions(total.unpriced)} bez wyceny</p>}
          <nav className="toc" aria-label="Spis treści">
            {categories.map((c) => (
              <button key={c.id} type="button" style={{ background: c.color, color: textOn(c.color) }} onClick={() => goTo(c.id)}>{c.name}</button>
            ))}
          </nav>
        </div>
      </div>

      <div className="c-bands">
        {categories.map((c) => (
          <Band
            key={c.id}
            category={c}
            shown={items.filter((i) => i.category_id === c.id && (activeRoom === null || i.room?.trim() === activeRoom)).sort(byRoom)}
            sum={sums.get(c.id)!}
            variants={variants}
            onOpen={(itemId) => setEditor({ itemId, categoryId: null })}
            onAdd={() => setEditor({ itemId: null, categoryId: c.id })}
            onEditVariant={(variant, unit) => setVariantEdit({ variant, unit })}
          />
        ))}
      </div>

      {editor && (
        <ItemSheet
          data={data}
          itemId={editor.itemId}
          defaultCategoryId={editor.categoryId}
          actions={actions}
          onClose={() => setEditor(null)}
        />
      )}

      {variantEdit && (
        <VariantForm
          key={variantEdit.variant.id}
          itemId={variantEdit.variant.item_id}
          unit={variantEdit.unit}
          initial={variantEdit.variant}
          actions={actions}
          onDone={() => setVariantEdit(null)}
        />
      )}
    </div>
  )
}

function Band({ category, shown, sum, variants, onOpen, onAdd, onEditVariant }: {
  category: Category; shown: Item[]; sum: Sum; variants: Variant[]
  onOpen: (itemId: string) => void; onAdd: () => void
  onEditVariant: (variant: Variant, unit: string | null) => void
}) {
  return (
    <section id={`cat-${category.id}`} className="swatch" style={{ background: category.color, color: textOn(category.color) }}>
      <div className="row band-head">
        <h2>{category.name}</h2>
        <span className="num">{zlRange(sum.min, sum.max)}</span>
      </div>
      {shown.length > 0 && (
        <div className="card">
          {shown.map((i) => <ItemRow key={i.id} item={i} variants={variants} onOpen={() => onOpen(i.id)} onEditVariant={(v) => onEditVariant(v, i.unit)} />)}
        </div>
      )}
      <button type="button" className="add-item" onClick={onAdd}>+ Dodaj pozycję</button>
    </section>
  )
}

function ItemRow({ item, variants, onOpen, onEditVariant }: {
  item: Item; variants: Variant[]; onOpen: () => void; onEditVariant: (variant: Variant) => void
}) {
  const own = variants.filter((v) => v.item_id === item.id)
  const range = itemRange(item, own)
  const meta = [
    STATUS[item.status],
    item.source === 'gm' ? 'GM Design' : item.source === 'termolit' ? 'Termolit' : null,
    item.room?.trim() || null,
    item.optional ? 'opcjonalne' : null,
    item.included ? null : 'nie liczę',
  ].filter(Boolean).join(', ')

  return (
    <div className="item">
      <button type="button" className={item.included ? 'line' : 'line off'} onClick={onOpen}>
        <span>{item.name}<small>{meta}</small></span>
        <span className="num">{range ? zlRange(range.min, range.max) : 'dodaj cenę'}</span>
      </button>
      {own.length > 0 && (
        <div className="vars">
          {own.map((v) => <VariantThumb key={v.id} variant={v} onEdit={() => onEditVariant(v)} />)}
        </div>
      )}
    </div>
  )
}
