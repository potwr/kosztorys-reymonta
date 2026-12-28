// Calendar arithmetic on "yyyy-mm-dd" strings. UTC throughout, so clock changes cannot shift a day.

const parse = (iso: string) => new Date(`${iso}T00:00:00Z`)
const format = (d: Date) => d.toISOString().slice(0, 10)

export function todayIso(): string {
  const d = new Date()
  return format(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())))
}

export function shiftDays(iso: string, days: number): string {
  const d = parse(iso)
  d.setUTCDate(d.getUTCDate() + days)
  return format(d)
}

/** Same day of another month, or its last day when the month is shorter. */
export function shiftMonth(iso: string, months: number): string {
  const d = parse(iso)
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months + 1, 0))
  target.setUTCDate(Math.min(d.getUTCDate(), target.getUTCDate()))
  return format(target)
}

/** Days of the month holding `iso`, preceded by nulls so that weeks start on Monday. */
export function monthGrid(iso: string): (string | null)[] {
  const month = iso.slice(0, 7)
  const lead = (parse(`${month}-01`).getUTCDay() + 6) % 7
  const days: (string | null)[] = Array<null>(lead).fill(null)
  for (let day = `${month}-01`; day.startsWith(month); day = shiftDays(day, 1)) days.push(day)
  return days
}
