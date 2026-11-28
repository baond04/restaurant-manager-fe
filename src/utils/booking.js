import dayjs from 'dayjs'

export const DINING_MINUTES = 60 // thời lượng ăn uống trung bình 1 tiếng
export const CLEANING_MINUTES = 15 // thời gian dọn bàn 15 phút
export const RESERVATION_MINUTES = DINING_MINUTES + CLEANING_MINUTES // mỗi lượt đặt giữ bàn 75 phút (1 tiếng 15 phút)
export const LEAD_MINUTES = 30 // đặt trước ít nhất 30 phút
const ACTIVE = ['PENDING', 'CONFIRMED', 'SEATED']

/** Khung giờ đến, mỗi 30 phút từ 10:00 đến 21:00. */
export const SLOTS = Array.from({ length: 23 }, (_, i) => `${String(10 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)

/** Ngày sớm nhất còn đặt được. */
export const firstDay = () => (dayjs().add(LEAD_MINUTES, 'minute').isAfter(dayjs().hour(21)) ? dayjs().add(1, 'day') : dayjs())

/** Lượt đặt khác đang giữ bàn này trong khoảng ±75 phút (1 tiếng ăn + 15 phút dọn) quanh thời điểm `at`. */
export function tableConflict(reservations, tableId, at, excludeId) {
  const t = dayjs(at)
  return reservations.find((r) => r.id !== excludeId && ACTIVE.includes(r.status) && r.tableIds.includes(tableId) && Math.abs(dayjs(r.time).diff(t, 'minute')) < RESERVATION_MINUTES)
}

/** Khoảng giờ giữ bàn "HH:mm–HH:mm" (giờ đặt + 75 phút). */
export const busyWindow = (time) => `${dayjs(time).format('HH:mm')}–${dayjs(time).add(RESERVATION_MINUTES, 'minute').format('HH:mm')}`

/** Ghép ngày (dayjs) với "HH:mm". */
export const atSlot = (date, slot) => dayjs(date).hour(+slot.slice(0, 2)).minute(+slot.slice(3)).second(0).millisecond(0)

/** Các lượt đặt đang hiệu lực của một bàn trong ngày `date`, sắp xếp theo giờ đến. */
export function tableDayReservations(reservations, tableId, date) {
  return reservations
    .filter((r) => ACTIVE.includes(r.status) && r.tableIds.includes(tableId) && dayjs(r.time).isSame(date, 'day'))
    .sort((a, b) => a.time.localeCompare(b.time))
}

/**
 * Trạng thái và thông tin hiển thị của một bàn trên sơ đồ:
 * - isLive = true: trạng thái thực tại thời điểm hiện tại, có nhắc lượt đặt sắp tới trong ngày hôm nay nếu bàn đang trống.
 * - isLive = false: trạng thái dự kiến tại thời điểm `viewAt` (kiểm trùng ±75 phút với lịch đặt; giữ OCCUPIED nếu sát giờ hiện tại).
 */
export function effectiveTableState(table, { reservations = [], orders = [], viewAt, isLive = true, now = dayjs() } = {}) {
  const o = orders.find((x) => x.tableId === table.id && x.status === 'OPEN')
  if (isLive) {
    const todayActive = reservations
      .filter((r) => ACTIVE.includes(r.status) && r.tableIds.includes(table.id) && dayjs(r.time).isSame(now, 'day') && dayjs(r.time).isAfter(now.subtract(RESERVATION_MINUTES, 'minute')))
      .sort((a, b) => a.time.localeCompare(b.time))
    const current = table.status === 'RESERVED' ? todayActive[0] : null
    const upcoming = table.status === 'AVAILABLE' ? todayActive[0] : null
    return { status: table.status, order: o, conflict: current, upcoming }
  }
  const at = dayjs(viewAt)
  const conflict = tableConflict(reservations, table.id, at)
  const nearNow = Math.abs(at.diff(now, 'minute')) < RESERVATION_MINUTES
  if (conflict) return { status: 'RESERVED', order: nearNow ? o : null, conflict, upcoming: null }
  if (nearNow && table.status === 'OCCUPIED') return { status: 'OCCUPIED', order: o, conflict: null, upcoming: null }
  return { status: 'AVAILABLE', order: null, conflict: null, upcoming: null }
}
