import type { Item, Variant } from '../types'

export type Range = { min: number; max: number }

export type Summary = { min: number; max: number; mid: number; unpriced: number; count: number }

/** A price pair with one side filled means both sides equal it. Neither filled -> null. */
function normalize(price_min: number | null, price_max: number | null): Range | null {
  if (price_min == null && price_max == null) return null
  const lo = price_min ?? price_max as number
  const hi = price_max ?? price_min as number
  return { min: lo, max: hi }
}

export function itemRange(item: Item, variants: Variant[]): Range | null {
  // Actual is the final total: never multiplied by quantity.
  if (item.actual != null) return { min: item.actual, max: item.actual }

  const own = variants.filter(v => v.item_id === item.id && v.deleted_at == null)

  // 2a. Selected variant with a price wins.
  const selected = own.find(v => v.selected && normalize(v.price_min, v.price_max) != null)
  let base: Range | null = null
  if (selected) {
    base = normalize(selected.price_min, selected.price_max)
  } else {
    // 2b. Otherwise span over all priced variants.
    const priced = own.map(v => normalize(v.price_min, v.price_max)).filter((r): r is Range => r != null)
    if (priced.length > 0) {
      base = {
        min: Math.min(...priced.map(r => r.min)),
        max: Math.max(...priced.map(r => r.max)),
      }
    } else {
      // 2c. Fall back to the item's own price.
      base = normalize(item.price_min, item.price_max)
    }
  }
  if (base == null) return null

  // 4. Quantity multiplier.
  let multiplier = 1
  if (item.unit != null && item.unit !== '') {
    if (item.quantity == null) return null
    multiplier = item.quantity
  } else if (item.quantity != null) {
    multiplier = item.quantity
  }

  return { min: base.min * multiplier, max: base.max * multiplier }
}

const round2 = (n: number) => Math.round(n * 100) / 100

export function summarize(items: Item[], variants: Variant[]): Summary {
  const counted = items.filter(i => i.deleted_at == null && i.included !== false)
  let min = 0
  let max = 0
  let unpriced = 0
  for (const item of counted) {
    const r = itemRange(item, variants)
    if (r == null) {
      unpriced++
    } else {
      min += r.min
      max += r.max
    }
  }
  return {
    min: round2(min),
    max: round2(max),
    mid: round2((min + max) / 2),
    unpriced,
    count: counted.length,
  }
}

/** Rooms A-Z, no room last. Sort is stable, so the query's position/name order holds within a room. */
export function byRoom(a: Item, b: Item): number {
  const x = a.room?.trim(), y = b.room?.trim()
  if (!x || !y) return Number(!x) - Number(!y)
  return x.localeCompare(y, 'pl')
}
