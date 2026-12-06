// Calendar days in the student's local time zone. A day is a 'YYYY-MM-DD' string so it compares with < and >
// and survives JSON unchanged. Day arithmetic works on the calendar date alone (through UTC, which has no
// daylight saving time), so a day is never 23 or 25 hours long.

/** A calendar day 'YYYY-MM-DD'. */
export type Day = string

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const MS_PER_DAY = 86_400_000

/** True when `s` is a 'YYYY-MM-DD' string naming a real calendar date. */
export function isDay(s: string): boolean {
  const match = DAY_PATTERN.exec(s)
  if (match === null) return false
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

/** The local calendar day of `date`. */
export function localDay(date: Date): Day {
  return format(date.getFullYear(), date.getMonth() + 1, date.getDate())
}

/** The day `n` days after `day` (before it for negative `n`). */
export function addDays(day: Day, n: number): Day {
  if (!Number.isInteger(n)) throw new Error(`addDays: ${n} is not an integer`)
  const date = new Date(utcMidnight(day) + n * MS_PER_DAY)
  return format(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate())
}

/** Number of days from `from` to `to`: positive when `to` is later. */
export function daysBetween(from: Day, to: Day): number {
  return (utcMidnight(to) - utcMidnight(from)) / MS_PER_DAY
}

function utcMidnight(day: Day): number {
  if (!isDay(day)) throw new Error(`not a day (YYYY-MM-DD): ${JSON.stringify(day)}`)
  return Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)))
}

function format(year: number, month: number, day: number): Day {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}
