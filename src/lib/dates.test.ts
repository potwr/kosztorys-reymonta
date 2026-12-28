import { describe, it, expect } from 'vitest'
import { monthGrid, shiftDays, shiftMonth } from './dates'

describe('monthGrid', () => {
  it('starts weeks on Monday and pads before the first day', () => {
    // 1 January 2027 is a Friday.
    const grid = monthGrid('2027-01-15')
    expect(grid.slice(0, 5)).toEqual([null, null, null, null, '2027-01-01'])
    expect(grid.at(-1)).toBe('2027-01-31')
  })

  it('handles a leap February', () => {
    expect(monthGrid('2028-02-01').filter(Boolean)).toHaveLength(29)
  })
})

describe('shifting', () => {
  it('crosses month and year by days', () => {
    expect(shiftDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(shiftDays('2027-03-01', -1)).toBe('2027-02-28')
    // Daylight saving change must not lose a day.
    expect(shiftDays('2027-03-28', 1)).toBe('2027-03-29')
  })

  it('keeps the day of month, clamped to the month length', () => {
    expect(shiftMonth('2027-01-31', 1)).toBe('2027-02-28')
    expect(shiftMonth('2027-01-15', -1)).toBe('2026-12-15')
  })
})
