import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import {
  differenceDays,
  differenceFullWeeks,
  differenceWeeks,
  format,
  getWeekOfYear,
  getWeekYear,
  getWeeksInYear,
  startOfWeek,
  startOfYear,
  toDate,
  yearWeekToDate,
} from '../src'

describe('date', () => {
  it('pads two-digit years', () => {
    expect(format(new Date(2005, 0, 1), 'yy')).toBe('05')
    expect(format(new Date(2000, 5, 1), 'yy-MM')).toBe('00-06')
  })

  it('finds the start of a year with a custom starting month', () => {
    expect(startOfYear(new Date(2024, 11, 15), 11)).toEqual(new Date(2024, 11, 1))
    expect(startOfYear(new Date(2024, 2, 15), 4)).toEqual(new Date(2023, 4, 1))
    expect(startOfYear(new Date(2024, 2, 31), 1)).toEqual(new Date(2024, 1, 1))
    expect(startOfYear(new Date(2024, 0, 1), -1)).toEqual(new Date(2023, 11, 1))
  })

  describe.each(['America/New_York', 'Asia/Shanghai', 'UTC'])('local dates in %s', timezone => {
    beforeAll(() => {
      vi.stubEnv('TZ', timezone)
    })
    afterAll(() => {
      vi.unstubAllEnvs()
    })

    it('reads ISO date-only strings at local midnight and respects explicit offsets', () => {
      expect(toDate('2024-01-05')).toEqual(new Date(2024, 0, 5))
      expect(toDate('2024-02')).toEqual(new Date(2024, 1, 1))
      expect(toDate('2024')).toEqual(new Date(2024, 0, 1))
      expect(toDate('2024-01-05T00:00:00-05:00').getTime()).toBe(Date.UTC(2024, 0, 5, 5))
      expect(() => toDate('2024-13-01', true)).toThrow(RangeError)
    })

    it('counts calendar days across spring and autumn clock changes', () => {
      expect(differenceDays(new Date(2024, 2, 9), new Date(2024, 2, 11))).toBe(2)
      expect(differenceDays(new Date(2024, 10, 4), new Date(2024, 10, 2))).toBe(-2)
    })

    it('counts calendar week boundaries separately from full weeks', () => {
      const saturday = new Date(2024, 2, 9)
      const nextSaturday = new Date(2024, 2, 16)
      const friday = new Date(2024, 2, 15)

      expect(differenceWeeks(saturday, friday, 1)).toBe(1)
      expect(differenceFullWeeks(saturday, friday)).toBe(0)
      expect(differenceFullWeeks(saturday, nextSaturday)).toBe(1)
    })
  })
})

describe('week dates', () => {
  it('assigns the entire New Year week to the new week-year', () => {
    for (let day = 28; day <= 34; ++day) {
      const date = new Date(2025, 11, day)

      expect(getWeekYear(date)).toBe(2026)
      expect(getWeekOfYear(date)).toBe(1)
      expect(yearWeekToDate(2026, 1)).toEqual(new Date(2025, 11, 28))
    }
  })

  it('round trips leap years and year boundaries for every week start', () => {
    for (let start = 0; start < 7; ++start) {
      for (const year of [2000, 2004, 2008, 2012, 2016, 2024, 2025, 2026]) {
        expect([52, 53]).toContain(getWeeksInYear(year, start))

        for (let day = 1; day <= 366; ++day) {
          const date = new Date(year, 0, day)
          const weekYear = getWeekYear(date, start)
          const week = getWeekOfYear(date, start)

          expect(week).toBeGreaterThanOrEqual(1)
          expect(week).toBeLessThanOrEqual(getWeeksInYear(weekYear, start))
          expect(yearWeekToDate(weekYear, week, start)).toEqual(startOfWeek(date, start))
        }
      }
    }
  })

  it('round trips a week in a two-digit calendar year', () => {
    const date = yearWeekToDate(42, 2)
    expect(date.getFullYear()).toBe(42)
    expect(getWeekYear(date)).toBe(42)
    expect(getWeekOfYear(date)).toBe(2)
  })

  it('keeps Friday week boundaries across the skipped date in Apia', ({ onTestFinished }) => {
    vi.stubEnv('TZ', 'Pacific/Apia')
    onTestFinished(() => {
      vi.unstubAllEnvs()
    })
    const friday = new Date(2012, 0, 6)
    expect(yearWeekToDate(2012, 2, 5)).toEqual(friday)
    expect(getWeekOfYear(friday, 5)).toBe(2)
    expect(getWeeksInYear(2012, 5)).toBe(52)
  })

  it('counts calendar weeks across daylight saving transitions', ({ onTestFinished }) => {
    vi.stubEnv('TZ', 'America/New_York')
    onTestFinished(() => {
      vi.unstubAllEnvs()
    })
    expect(getWeekOfYear(new Date(2024, 2, 17))).toBe(12)
    expect(yearWeekToDate(2024, 12)).toEqual(new Date(2024, 2, 17))
    expect(getWeekOfYear(new Date(2024, 10, 10))).toBe(46)
  })
})
