import { describe, it, expect } from 'vitest'
import { byRoom, itemRange, summarize } from './calc'
import type { Item, Variant } from '../types'

const baseItem = (over: Partial<Item> = {}): Item => ({
  id: 'i1', category_id: 'c1', name: 'Item', note: null, room: null,
  source: 'own', price_min: null, price_max: null,
  quantity: null, unit: null,
  status: 'estimate', actual: null,
  included: true, optional: false, position: 0, deleted_at: null,
  ...over,
})

const baseVariant = (over: Partial<Variant> = {}): Variant => ({
  id: 'v1', item_id: 'i1', name: 'V', price_min: null, price_max: null,
  url: null, image_url: null, note: null, selected: false, deleted_at: null,
  ...over,
})

describe('itemRange', () => {
  it('returns null when nothing is priced', () => {
    expect(itemRange(baseItem(), [])).toBeNull()
  })

  it('uses item price_min/price_max', () => {
    expect(itemRange(baseItem({ price_min: 10, price_max: 20 }), [])).toEqual({ min: 10, max: 20 })
  })

  it('rule 1: actual overrides everything and is not multiplied by quantity', () => {
    const item = baseItem({ actual: 500, price_min: 1, price_max: 2, quantity: 10, unit: 'm2' })
    expect(itemRange(item, [])).toEqual({ min: 500, max: 500 })
  })

  it('rule 1: actual of 0 is a valid price', () => {
    expect(itemRange(baseItem({ actual: 0, price_min: 5, price_max: 5 }), [])).toEqual({ min: 0, max: 0 })
  })

  it('rule 2: selected priced variant wins over item price and other variants', () => {
    const item = baseItem({ price_min: 1, price_max: 1 })
    const variants = [
      baseVariant({ id: 'a', price_min: 100, price_max: 100, selected: false }),
      baseVariant({ id: 'b', price_min: 30, price_max: 40, selected: true }),
      baseVariant({ id: 'c', price_min: 500, price_max: 500, selected: false }),
    ]
    expect(itemRange(item, variants)).toEqual({ min: 30, max: 40 })
  })

  it('rule 2: selected variant without price falls back to priced variants span', () => {
    const variants = [
      baseVariant({ id: 'a', price_min: 10, price_max: 12, selected: false }),
      baseVariant({ id: 'b', price_min: 20, price_max: 25, selected: false }),
      baseVariant({ id: 'c', price_min: null, price_max: null, selected: true }),
    ]
    expect(itemRange(baseItem({ price_min: 1, price_max: 1 }), variants)).toEqual({ min: 10, max: 25 })
  })

  it('rule 2: no selected variant -> lowest min and highest max over priced variants', () => {
    const variants = [
      baseVariant({ id: 'a', price_min: 50, price_max: 60 }),
      baseVariant({ id: 'b', price_min: 20, price_max: 30 }),
      baseVariant({ id: 'c', price_min: null, price_max: null }),
    ]
    expect(itemRange(baseItem({ price_min: 1, price_max: 2 }), variants)).toEqual({ min: 20, max: 60 })
  })

  it('rule 2: ignores variants of other items and deleted variants', () => {
    const variants = [
      baseVariant({ id: 'x', item_id: 'other', price_min: 999, price_max: 999, selected: true }),
      baseVariant({ id: 'y', price_min: 7, price_max: 7, deleted_at: '2026-01-01T00:00:00Z' }),
      baseVariant({ id: 'z', price_min: 3, price_max: 4 }),
    ]
    expect(itemRange(baseItem(), variants)).toEqual({ min: 3, max: 4 })
  })

  it('rule 2: deleted selected variant is not used', () => {
    const variants = [
      baseVariant({ id: 'a', price_min: 8, price_max: 8, selected: true, deleted_at: '2026-01-01T00:00:00Z' }),
      baseVariant({ id: 'b', price_min: 2, price_max: 4 }),
    ]
    expect(itemRange(baseItem(), variants)).toEqual({ min: 2, max: 4 })
  })

  it('rule 2: variants with no price and no priced item price -> null', () => {
    const variants = [baseVariant({ price_min: null, price_max: null, selected: true })]
    expect(itemRange(baseItem(), variants)).toBeNull()
  })

  it('rule 3: only min filled means both equal min', () => {
    expect(itemRange(baseItem({ price_min: 15, price_max: null }), [])).toEqual({ min: 15, max: 15 })
  })

  it('rule 3: only max filled means both equal max', () => {
    expect(itemRange(baseItem({ price_min: null, price_max: 15 }), [])).toEqual({ min: 15, max: 15 })
  })

  it('rule 3: single-sided variant price is normalized too', () => {
    const variants = [baseVariant({ price_min: null, price_max: 9, selected: true })]
    expect(itemRange(baseItem(), variants)).toEqual({ min: 9, max: 9 })
  })

  it('rule 3: 0 is a valid price', () => {
    expect(itemRange(baseItem({ price_min: 0, price_max: 0 }), [])).toEqual({ min: 0, max: 0 })
    expect(itemRange(baseItem({ price_min: 0, price_max: null }), [])).toEqual({ min: 0, max: 0 })
  })

  it('rule 4: quantity multiplies the price when set', () => {
    expect(itemRange(baseItem({ price_min: 10, price_max: 20, quantity: 3 }), [])).toEqual({ min: 30, max: 60 })
  })

  it('rule 4: no unit and no quantity -> multiplier 1', () => {
    expect(itemRange(baseItem({ price_min: 10, price_max: 20 }), [])).toEqual({ min: 10, max: 20 })
  })

  it('rule 4: quantity without unit still multiplies', () => {
    expect(itemRange(baseItem({ price_min: 4, price_max: 4, quantity: 2.5 }), [])).toEqual({ min: 10, max: 10 })
  })

  it('rule 4: unit set but quantity null -> unpriced', () => {
    expect(itemRange(baseItem({ price_min: 10, price_max: 20, unit: 'm2' }), [])).toBeNull()
  })

  it('rule 4: empty unit string counts as no unit', () => {
    expect(itemRange(baseItem({ price_min: 10, price_max: 10, unit: '' }), [])).toEqual({ min: 10, max: 10 })
  })

  it('rule 4: quantity 0 multiplies to 0', () => {
    expect(itemRange(baseItem({ price_min: 10, price_max: 10, unit: 'szt', quantity: 0 }), [])).toEqual({ min: 0, max: 0 })
  })

  it('rule 4 applies to variant-derived prices', () => {
    const variants = [baseVariant({ price_min: 5, price_max: 6, selected: true })]
    expect(itemRange(baseItem({ quantity: 4, unit: 'm' }), variants)).toEqual({ min: 20, max: 24 })
  })
})

describe('summarize', () => {
  it('empty input -> zeros', () => {
    expect(summarize([], [])).toEqual({ min: 0, max: 0, mid: 0, unpriced: 0, count: 0 })
  })

  it('rule 5: ignores deleted items and included === false', () => {
    const items = [
      baseItem({ id: 'a', price_min: 10, price_max: 10 }),
      baseItem({ id: 'b', price_min: 100, price_max: 100, deleted_at: '2026-01-01T00:00:00Z' }),
      baseItem({ id: 'c', price_min: 1000, price_max: 1000, included: false }),
    ]
    expect(summarize(items, [])).toEqual({ min: 10, max: 10, mid: 10, unpriced: 0, count: 1 })
  })

  it('rule 5: unpriced counted items add 0 and are counted', () => {
    const items = [
      baseItem({ id: 'a', price_min: 10, price_max: 20 }),
      baseItem({ id: 'b' }),
      baseItem({ id: 'c', price_min: 5, price_max: 5, unit: 'm2' }),
    ]
    expect(summarize(items, [])).toEqual({ min: 10, max: 20, mid: 15, unpriced: 2, count: 3 })
  })

  it('rule 5: unpriced excludes items that are ignored', () => {
    const items = [
      baseItem({ id: 'a' }),
      baseItem({ id: 'b', deleted_at: '2026-01-01T00:00:00Z' }),
      baseItem({ id: 'c', included: false }),
    ]
    expect(summarize(items, [])).toEqual({ min: 0, max: 0, mid: 0, unpriced: 1, count: 1 })
  })

  it('rule 5: sums ranges, mid is average of min and max', () => {
    const items = [
      baseItem({ id: 'a', price_min: 10, price_max: 30 }),
      baseItem({ id: 'b', price_min: 5, price_max: 7, quantity: 2 }),
    ]
    expect(summarize(items, [])).toEqual({ min: 20, max: 44, mid: 32, unpriced: 0, count: 2 })
  })

  it('rule 5: actual counts as a fixed range in sums', () => {
    const items = [
      baseItem({ id: 'a', actual: 100 }),
      baseItem({ id: 'b', price_min: 1, price_max: 3 }),
    ]
    expect(summarize(items, [])).toEqual({ min: 101, max: 103, mid: 102, unpriced: 0, count: 2 })
  })

  it('rule 5: uses variants for items when given', () => {
    const items = [baseItem({ id: 'a' })]
    const variants = [
      baseVariant({ item_id: 'a', price_min: 2, price_max: 4 }),
      baseVariant({ item_id: 'a', price_min: 6, price_max: 8 }),
    ]
    expect(summarize(items, variants)).toEqual({ min: 2, max: 8, mid: 5, unpriced: 0, count: 1 })
  })

  it('rule 5: rounds sums to 2 decimals', () => {
    const items = [
      baseItem({ id: 'a', price_min: 0.1, price_max: 0.1, quantity: 3 }),
      baseItem({ id: 'b', price_min: 0.2, price_max: 0.2 }),
    ]
    expect(summarize(items, [])).toEqual({ min: 0.5, max: 0.5, mid: 0.5, unpriced: 0, count: 2 })
  })

  it('rule 5: mid is rounded to 2 decimals', () => {
    const items = [baseItem({ id: 'a', price_min: 1, price_max: 2 })]
    expect(summarize(items, [])).toEqual({ min: 1, max: 2, mid: 1.5, unpriced: 0, count: 1 })
    const items2 = [baseItem({ id: 'a', price_min: 1, price_max: 2.01 })]
    expect(summarize(items2, []).mid).toBe(1.51)
  })
})

describe('byRoom', () => {
  it('sorts rooms A-Z (Polish), no room last, keeping incoming order within a room', () => {
    const items = [
      baseItem({ id: 'none1', room: null }),
      baseItem({ id: 'z', room: 'Łazienka' }),
      baseItem({ id: 'k1', room: 'Kuchnia' }),
      baseItem({ id: 'none2', room: '  ' }),
      baseItem({ id: 'k2', room: 'Kuchnia ' }),
      baseItem({ id: 's', room: 'Salon' }),
    ]
    expect(items.sort(byRoom).map((i) => i.id)).toEqual(['k1', 'k2', 'z', 's', 'none1', 'none2'])
  })
})
