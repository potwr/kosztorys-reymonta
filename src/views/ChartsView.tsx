import { summarize } from '../lib/calc'
import { zl, zlRange } from '../lib/format'
import type { Payment, ViewProps } from '../types'
import './charts.css'

/** Percent of scale, clamped; 0 when scale is 0 (no division by zero). */
const pct = (v: number, scale: number) => (scale > 0 ? Math.min(100, Math.max(0, (v / scale) * 100)) : 0)

const fmtDate = (d: string) => {
  const dt = new Date(d.length <= 10 ? `${d}T00:00:00` : d)
  return Number.isNaN(dt.getTime()) ? d : dt.toLocaleDateString('pl-PL')
}

/** Dated payments first (ascending), undated last; ties keep list position. */
const byDue = (a: Payment, b: Payment) => {
  if (!a.due_date && !b.due_date) return a.position - b.position
  if (!a.due_date) return 1
  if (!b.due_date) return -1
  return a.due_date.localeCompare(b.due_date) || a.position - b.position
}

function BudgetChart({ data }: ViewProps) {
  const total = summarize(data.items, data.variants)
  const budget = data.settings.budget
  const scale = Math.max(budget, total.max, 0)
  const fitMin = total.min <= budget
  const fitMax = total.max <= budget

  let status: string
  if (total.max === 0) status = 'Brak wycen: nie ma czego porównać z budżetem.'
  else if (fitMax) status = `Maksimum mieści się w budżecie, zapas ${zl(budget - total.max)}.`
  else if (fitMin) status = `Minimum mieści się w budżecie (zapas ${zl(budget - total.min)}), maksimum przekracza budżet o ${zl(total.max - budget)}.`
  else status = `Minimum przekracza budżet o ${zl(total.min - budget)}, maksimum o ${zl(total.max - budget)}.`
  if (total.unpriced > 0) status += ` Bez wyceny: ${total.unpriced} poz., nie wliczone.`

  const description = `Budżet ${zl(budget)}. Minimum ${zl(total.min)}, maksimum ${zl(total.max)}. ${status}`

  return (
    <section className="ch-section" aria-labelledby="ch-budget-h">
      <h2 id="ch-budget-h">Budżet</h2>
      {scale <= 0 ? (
        <p className="muted">Ustaw budżet lub dodaj wyceny, aby zobaczyć wykres.</p>
      ) : (
        <>
          <div className="ch-budget" role="img" aria-label={description}>
            <div className="ch-track ch-track-tall" aria-hidden="true">
              <div className="ch-range" style={{ width: `${pct(total.max, scale)}%` }} />
              <div className="ch-min" style={{ width: `${pct(total.min, scale)}%` }} />
              <div className="ch-marker" style={{ left: `${pct(budget, scale)}%` }} />
            </div>
            <div className="ch-budget-axis" aria-hidden="true">
              <span>0 zł</span>
              {pct(budget, scale) > 15 && pct(budget, scale) < 65 && <span className="ch-budget-mark" style={{ left: `${pct(budget, scale)}%` }}>Budżet</span>}
              <span className="ch-budget-end">{zl(scale)}</span>
            </div>
          </div>
          <dl className="ch-values">
            <div><dt>Budżet</dt><dd className="num">{zl(budget)}</dd></div>
            <div><dt>Minimum</dt><dd className="num">{zl(total.min)}</dd></div>
            <div><dt>Maksimum</dt><dd className="num">{zl(total.max)}</dd></div>
          </dl>
          <p className="ch-status">{status}</p>
        </>
      )}
    </section>
  )
}

function CategoryChart({ data }: ViewProps) {
  const rows = data.categories
    .map((c) => ({ c, s: summarize(data.items.filter((i) => i.category_id === c.id), data.variants) }))
  const priced = rows.filter((r) => r.s.max > 0).sort((a, b) => b.s.mid - a.s.mid)
  const unpriced = rows.filter((r) => r.s.max <= 0)
  const scale = Math.max(0, ...priced.map((r) => r.s.max))

  return (
    <section className="ch-section" aria-labelledby="ch-cat-h">
      <h2 id="ch-cat-h">Koszty według kategorii</h2>
      {priced.length === 0 ? (
        <p className="muted">Brak wycen w kategoriach.</p>
      ) : (
        <ul className="ch-rows">
          {priced.map(({ c, s }) => {
            const value = s.min === s.max ? zl(s.min) : zlRange(s.min, s.max)
            return (
              <li key={c.id} className="ch-row">
                <div className="row ch-row-label">
                  <span>{c.name}</span>
                  <span className="num">{value}</span>
                </div>
                <div className="ch-track" aria-hidden="true">
                  <div className="ch-range" style={{ width: `${pct(s.max, scale)}%`, background: c.color }} />
                  <div className="ch-min" style={{ width: `${pct(s.min, scale)}%`, background: c.color }} />
                </div>
                <span className="sr-only">{`${c.name}: ${value}`}</span>
              </li>
            )
          })}
        </ul>
      )}
      {unpriced.length > 0 && (
        <p className="muted ch-unpriced">Bez wycen: {unpriced.map((r) => r.c.name).join(', ')}</p>
      )}
    </section>
  )
}

function PaymentsChart({ data }: ViewProps) {
  const list = [...data.payments].sort(byDue)
  const scale = Math.max(0, ...list.map((p) => p.amount))
  const total = list.reduce((sum, p) => sum + p.amount, 0)
  const paid = list.filter((p) => p.paid).reduce((sum, p) => sum + p.amount, 0)
  let running = 0

  return (
    <section className="ch-section" aria-labelledby="ch-pay-h">
      <h2 id="ch-pay-h">Płatności w czasie</h2>
      {list.length === 0 ? (
        <p className="muted">Brak płatności.</p>
      ) : (
        <>
          <p className="ch-status">
            Razem {zl(total)}, zapłacone {zl(paid)}, pozostało {zl(total - paid)}.
          </p>
          <ol className="ch-rows">
            {list.map((p) => {
              running += p.amount
              const date = p.due_date ? fmtDate(p.due_date) : 'bez daty'
              return (
                <li key={p.id} className="ch-row">
                  <div className="row ch-row-label">
                    <span>
                      {p.name} <small className="muted">· {date}</small>
                      {p.paid && <span className="ch-badge">zapłacone</span>}
                    </span>
                    <span className="num">{zl(p.amount)}</span>
                  </div>
                  <div className="ch-track" aria-hidden="true">
                    <div
                      className={p.paid ? 'ch-bar ch-bar-paid' : 'ch-bar ch-bar-unpaid'}
                      style={{ width: `${pct(p.amount, scale)}%` }}
                    />
                  </div>
                  <div className="muted num ch-cum">narastająco {zl(running)}</div>
                  <span className="sr-only">
                    {`${p.name}, ${date}, ${zl(p.amount)}, ${p.paid ? 'zapłacone' : 'niezapłacone'}, narastająco ${zl(running)}`}
                  </span>
                </li>
              )
            })}
          </ol>
        </>
      )}
    </section>
  )
}

export function ChartsView(props: ViewProps) {
  return (
    <div className="pad ch-root">
      <BudgetChart {...props} />
      <CategoryChart {...props} />
      <PaymentsChart {...props} />
    </div>
  )
}
