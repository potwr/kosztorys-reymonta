import { useState } from 'react'
import { summarize } from '../lib/calc'
import { parseAmount, zlExact } from '../lib/format'
import type { Payment, ViewProps } from '../types'
import { Sheet } from '../ui/Sheet'
import './payments.css'

type Actions = ViewProps['actions']

const dateFmt = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' })
const formatDue = (iso: string) => dateFmt.format(new Date(`${iso}T00:00:00`))
const pad = (n: number) => String(n).padStart(2, '0')
const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const amountInput = (n: number) => n.toFixed(2).replace('.', ',')

export function PaymentsView({ data, actions }: ViewProps) {
  const payments = [...data.payments].sort((a, b) => a.position - b.position)
  const [editing, setEditing] = useState<Payment | 'new' | null>(null)
  const [busy, setBusy] = useState(false)

  const today = todayIso()
  const unpaidSum = payments.filter((p) => !p.paid).reduce((s, p) => s + p.amount, 0)
  const paidCount = payments.filter((p) => p.paid).length
  const scheduleSum = payments.reduce((s, p) => s + p.amount, 0)
  const nextPosition = payments.reduce((m, p) => Math.max(m, p.position), 0) + 1

  // Contract check: items in categories flagged in_contract, compared with the schedule total.
  const contractCatIds = new Set(data.categories.filter((c) => c.in_contract === true).map((c) => c.id))
  const contractItems = data.items.filter((i) => contractCatIds.has(i.category_id))
  const contractItemIds = new Set(contractItems.map((i) => i.id))
  const contractSum = contractCatIds.size > 0
    ? summarize(contractItems, data.variants.filter((v) => contractItemIds.has(v.item_id))).mid
    : 0
  const diff = Math.abs(contractSum - scheduleSum)

  const togglePaid = async (p: Payment) => {
    setBusy(true)
    await actions.save('payments', { id: p.id, paid: !p.paid })
    setBusy(false)
  }

  return (
    <div className="pay-root">
      <section className="pad">
        <h1>Do zapłaty z harmonogramu</h1>
        <p className="big num">{zlExact(unpaidSum)}</p>
        <p className="muted">Zapłacone {paidCount} z {payments.length}</p>
        {contractCatIds.size > 0 && diff > 1 && (
          <p className="notice" role="status">
            Harmonogram ({zlExact(scheduleSum)}) nie zgadza się z pozycjami objętymi umową ({zlExact(contractSum)}). Różnica {zlExact(diff)}.
          </p>
        )}
      </section>

      <section className="pad pt0">
        {payments.length === 0 && <p className="empty muted">Brak płatności w harmonogramie.</p>}
        <div className="card">
          {payments.map((p) => {
            const overdue = !p.paid && !!p.due_date && p.due_date < today
            return (
              <div key={p.id} className={['line', 'pay-line', p.paid && 'off', overdue && 'pay-overdue'].filter(Boolean).join(' ')}>
                <input
                  type="checkbox"
                  className="pay-check"
                  checked={p.paid}
                  disabled={busy}
                  aria-label={`Zapłacono: ${p.name}`}
                  onChange={() => void togglePaid(p)}
                />
                <button type="button" className="pay-main" onClick={() => setEditing(p)}>
                  <span>
                    <strong>{p.name}</strong>
                    {p.trigger_text && <small>{p.trigger_text}</small>}
                    <small>
                      {p.due_date ? formatDue(p.due_date) : 'bez terminu'}
                      {overdue && ' · po terminie'}
                    </small>
                  </span>
                  <span className="num">{zlExact(p.amount)}</span>
                </button>
              </div>
            )
          })}
        </div>
        <div className="pay-add">
          <button type="button" className="btn" disabled={busy} onClick={() => setEditing('new')}>+ Dodaj płatność</button>
        </div>
      </section>

      {editing && (
        <PaymentSheet
          key={editing === 'new' ? 'new' : editing.id}
          payment={editing === 'new' ? null : editing}
          position={nextPosition}
          actions={actions}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}

function PaymentSheet({ payment, position, actions, onClose }: {
  payment: Payment | null
  position: number
  actions: Actions
  onClose: () => void
}) {
  const [name, setName] = useState(payment?.name ?? '')
  const [amount, setAmount] = useState(payment ? amountInput(payment.amount) : '')
  const [trigger, setTrigger] = useState(payment?.trigger_text ?? '')
  const [due, setDue] = useState(payment?.due_date ?? '')
  const [paid, setPaid] = useState(payment?.paid ?? false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const save = async () => {
    const parsed = parseAmount(amount)
    if (!name.trim()) {
      setError('Podaj nazwę płatności.')
      return
    }
    if (parsed === null) {
      setError('Podaj kwotę, np. 1234,56.')
      return
    }
    setError('')
    setBusy(true)
    const ok = await actions.save('payments', {
      ...(payment ? { id: payment.id } : { position }),
      name: name.trim(),
      amount: parsed,
      trigger_text: trigger.trim() || null,
      due_date: due || null,
      paid,
    })
    setBusy(false)
    if (ok) onClose()
  }

  const remove = async () => {
    if (!payment) return
    setBusy(true)
    const ok = await actions.remove('payments', payment.id)
    setBusy(false)
    if (ok) onClose()
  }

  return (
    <Sheet title={payment ? 'Płatność' : 'Nowa płatność'} onClose={onClose}>
      <label className="field">
        <span>Nazwa</span>
        <input value={name} required onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="field">
        <span>Kwota (zł)</span>
        <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </label>
      <label className="field">
        <span>Warunek płatności</span>
        <input value={trigger} onChange={(e) => setTrigger(e.target.value)} />
      </label>
      <label className="field">
        <span>Termin</span>
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
      </label>
      <label className="check">
        <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
        Zapłacone
      </label>
      {error && <p className="notice" role="alert">{error}</p>}
      <div className="wrap pay-actions">
        <button type="button" className="btn" disabled={busy} onClick={() => void save()}>Zapisz</button>
        {payment && (
          <button type="button" className="btn danger" disabled={busy} onClick={() => void remove()}>Usuń (do kosza)</button>
        )}
      </div>
    </Sheet>
  )
}
