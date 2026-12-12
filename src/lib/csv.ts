import type { Data } from '../types'

const BOM = '﻿'
const SEP = ';'

/** Text cell: neutralise spreadsheet formulas, then quote when needed. */
const text = (v: string | null | undefined): string => {
  let s = v ?? ''
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
/** Numeric cell: decimal comma, never prefixed (it is not text). */
const num = (v: number | null | undefined): string => (v == null ? '' : String(v).replace('.', ','))
const bool = (v: boolean): string => (v ? 'tak' : 'nie')

const line = (cells: string[]) => cells.join(SEP)

/** Live rows as three sections (items, variants, payments), each with a header row, separated by a blank line. UTF-8 BOM first. */
export function toCsv(data: Data): string {
  const sortedCats = [...data.categories].sort((a, b) => a.position - b.position)
  const catName = new Map<string, string>(data.categories.map((c): [string, string] => [c.id, c.name]))
  const catOrder = new Map<string, number>(sortedCats.map((c, i): [string, number] => [c.id, i]))
  const itemName = new Map<string, string>(data.items.map((i): [string, string] => [i.id, i.name]))

  const items = [...data.items]
    .sort((a, b) => (catOrder.get(a.category_id) ?? 0) - (catOrder.get(b.category_id) ?? 0) || a.position - b.position)
    .map((i) => line([
      text(catName.get(i.category_id)), text(i.name), text(i.room), text(i.source),
      num(i.price_min), num(i.price_max), num(i.quantity), text(i.unit), text(i.status),
      num(i.actual), bool(i.included), bool(i.optional), text(i.note),
    ]))

  const variants = data.variants.map((v) => line([
    text(itemName.get(v.item_id)), text(v.name), num(v.price_min), num(v.price_max),
    text(v.url), bool(v.selected), text(v.note),
  ]))

  const payments = [...data.payments]
    .sort((a, b) => a.position - b.position)
    .map((p) => line([text(p.name), num(p.amount), text(p.trigger_text), text(p.due_date), bool(p.paid)]))

  const sections = [
    [line(['category', 'name', 'room', 'source', 'price_min', 'price_max', 'quantity', 'unit', 'status', 'actual', 'included', 'optional', 'note']), ...items],
    [line(['item', 'name', 'price_min', 'price_max', 'url', 'selected', 'note']), ...variants],
    [line(['name', 'amount', 'trigger_text', 'due_date', 'paid']), ...payments],
  ]

  return BOM + sections.map((rows) => rows.join('\r\n')).join('\r\n\r\n') + '\r\n'
}
