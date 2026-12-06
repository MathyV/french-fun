// Calendar days: local day of a Date, and day arithmetic that ignores daylight saving time. The Dates are built
// from local components, so the expectations hold in every time zone the tests run in.
import { describe, expect, it } from 'vitest'
import { addDays, daysBetween, isDay, localDay } from '../src/core/progress/index.ts'

describe('localDay', () => {
  it('uses the local calendar date', () => {
    expect(localDay(new Date(2026, 8, 1, 0, 0))).toBe('2026-09-01')
    expect(localDay(new Date(2026, 8, 1, 23, 59, 59))).toBe('2026-09-01')
    expect(localDay(new Date(2027, 0, 5, 12))).toBe('2027-01-05')
  })

  it('is right on the days daylight saving time starts and ends (Europe: 2027-03-28 and 2026-10-25)', () => {
    expect(localDay(new Date(2027, 2, 28, 0, 30))).toBe('2027-03-28')
    expect(localDay(new Date(2027, 2, 28, 23, 30))).toBe('2027-03-28')
    expect(localDay(new Date(2026, 9, 25, 0, 30))).toBe('2026-10-25')
    expect(localDay(new Date(2026, 9, 25, 23, 30))).toBe('2026-10-25')
  })
})

describe('addDays and daysBetween', () => {
  it('step over month, year and leap days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01')
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
    expect(addDays('2026-09-01', 0)).toBe('2026-09-01')
  })

  it('count whole days across daylight saving changes', () => {
    expect(addDays('2027-03-27', 1)).toBe('2027-03-28')
    expect(addDays('2027-03-28', 1)).toBe('2027-03-29')
    expect(addDays('2026-10-24', 14)).toBe('2026-11-07')
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2)
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2)
    expect(daysBetween('2026-09-01', '2027-06-30')).toBe(302)
    expect(daysBetween('2026-09-02', '2026-09-01')).toBe(-1)
  })

  it('agree with each other', () => {
    for (const n of [-400, -1, 0, 1, 3, 7, 14, 365]) {
      expect(daysBetween('2026-10-20', addDays('2026-10-20', n))).toBe(n)
    }
  })

  it('reject malformed days and fractional steps', () => {
    expect(() => addDays('2026-2-1', 1)).toThrow(/not a day/)
    expect(() => daysBetween('2026-02-30', '2026-03-01')).toThrow(/not a day/)
    expect(() => addDays('2026-02-01', 0.5)).toThrow(/not an integer/)
  })
})

describe('isDay', () => {
  it('accepts real dates only', () => {
    expect(isDay('2028-02-29')).toBe(true)
    expect(isDay('2027-02-29')).toBe(false)
    expect(isDay('2026-13-01')).toBe(false)
    expect(isDay('2026-09-01T00:00')).toBe(false)
  })
})
