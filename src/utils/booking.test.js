import { describe, expect, it } from 'vitest'
import { busyWindow, RESERVATION_MINUTES, tableConflict } from '@/utils/booking'

describe('booking conflict (60m dining + 15m cleaning = 75m)', () => {
  const existing = [{ id: 1, status: 'CONFIRMED', tableIds: [10], time: '2026-11-28T18:00:00' }]

  it('uses 75 minutes total hold duration', () => {
    expect(RESERVATION_MINUTES).toBe(75)
    expect(busyWindow('2026-11-28T18:00:00')).toBe('18:00–19:15')
  })

  it('rejects slots overlapping within ±75 minutes and allows 19:30 after 18:00', () => {
    expect(tableConflict(existing, 10, '2026-11-28T17:00:00')).toBeTruthy()
    expect(tableConflict(existing, 10, '2026-11-28T18:30:00')).toBeTruthy()
    expect(tableConflict(existing, 10, '2026-11-28T19:00:00')).toBeTruthy()
    expect(tableConflict(existing, 10, '2026-11-28T19:30:00')).toBeUndefined()
    expect(tableConflict(existing, 10, '2026-11-28T16:30:00')).toBeUndefined()
  })
})

