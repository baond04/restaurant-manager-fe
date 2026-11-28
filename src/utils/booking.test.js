import { describe, expect, it } from 'vitest'
import dayjs from 'dayjs'
import { effectiveTableState, tableDayReservations } from '@/utils/booking'

describe('trạng thái sơ đồ bàn theo lịch đặt', () => {
  const today = dayjs().startOf('day')
  const table = { id: 1, code: 'A1', seats: 4, status: 'AVAILABLE' }
  const res18 = { id: 10, status: 'CONFIRMED', tableIds: [1], time: today.hour(18).minute(0).toISOString() }
  const res12 = { id: 11, status: 'CONFIRMED', tableIds: [1], time: today.hour(12).minute(0).toISOString() }

  it('lọc và sắp xếp lượt đặt trong ngày của từng bàn', () => {
    const cancelled = { id: 12, status: 'CANCELLED', tableIds: [1], time: today.hour(15).minute(0).toISOString() }
    const otherDay = { id: 13, status: 'CONFIRMED', tableIds: [1], time: today.add(1, 'day').hour(18).toISOString() }
    const list = tableDayReservations([res18, cancelled, res12, otherDay], 1, today)
    expect(list.map((r) => r.id)).toEqual([11, 10])
  })

  it('chế độ Hiện tại vẫn giữ AVAILABLE và nhắc lượt đặt sắp tới', () => {
    const now = today.hour(14).minute(0)
    const st = effectiveTableState(table, { reservations: [res18], isLive: true, now })
    expect(st.status).toBe('AVAILABLE')
    expect(st.upcoming?.id).toBe(10)
  })

  it('chế độ Theo giờ đánh dấu RESERVED trong khoảng ±75 phút', () => {
    const at1830 = today.hour(18).minute(30)
    const at2000 = today.hour(20).minute(0)
    expect(effectiveTableState(table, { reservations: [res18], viewAt: at1830, isLive: false }).status).toBe('RESERVED')
    expect(effectiveTableState(table, { reservations: [res18], viewAt: at2000, isLive: false }).status).toBe('AVAILABLE')
  })
})
