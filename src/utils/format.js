import dayjs from 'dayjs'
import 'dayjs/locale/vi'

dayjs.locale('vi')

export const money = (n) => `${Math.round(n || 0).toLocaleString('vi-VN')}đ`
export const fmtDate = (d) => (d ? dayjs(d).format('DD/MM/YYYY') : '')
export const fmtDateTime = (d) => (d ? dayjs(d).format('DD/MM/YYYY HH:mm') : '')
export const fmtTime = (d) => (d ? dayjs(d).format('HH:mm') : '')
export const minutesSince = (d) => Math.max(0, dayjs().diff(dayjs(d), 'minute'))
/** Số phút thành chữ dễ đọc: "45 phút", "2 giờ 5 phút", "3 ngày". short cho ô nhỏ: "45'", "2g05", "3 ngày". */
export function duration(min, short = false) {
  if (min < 60) return short ? `${min}'` : `${min} phút`
  if (min < 1440) {
    const h = Math.floor(min / 60), m = min % 60
    return short ? `${h}g${String(m).padStart(2, '0')}` : `${h} giờ${m ? ` ${m} phút` : ''}`
  }
  return `${Math.floor(min / 1440)} ngày`
}
export const since = (d, short) => duration(minutesSince(d), short)
export const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase()
/** Tìm không dấu trên nhiều trường. */
export const matches = (q, ...fields) => !q || fields.some((f) => norm(f).includes(norm(q)))
/** Lọc theo khoảng ngày [from, to] của antd RangePicker. */
export const inRange = (d, range) => !range?.[0] || (dayjs(d).isAfter(range[0].startOf('day')) && dayjs(d).isBefore(range[1].endOf('day')))
export { dayjs }
