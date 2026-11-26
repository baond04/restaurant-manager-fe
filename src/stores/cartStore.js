import { create } from 'zustand'
import { persist } from 'zustand/middleware'

const MAX_QTY = 50

/**
 * Giỏ món trên trình duyệt này: chọn ở nhà, đến quán nhập tên bàn để gửi (nhân viên xác nhận), hoặc gửi thẳng khi đã vào bàn.
 * Lưu localStorage để đóng tab không mất. Dòng: { key, itemId, qty, note, source } (source: MENU hoặc CHATBOT).
 */
export const useCart = create(persist((set) => ({
  lines: [],
  /** Thêm món; cùng món cùng ghi chú thì cộng dồn. */
  add: (itemId, qty = 1, note = '', source = 'MENU') => set((s) => {
    const ex = s.lines.find((l) => l.itemId === itemId && l.note === note)
    return { lines: ex ? s.lines.map((l) => (l === ex ? { ...l, qty: Math.min(MAX_QTY, l.qty + qty) } : l)) : [...s.lines, { key: crypto.randomUUID(), itemId, qty, note, source }] }
  }),
  patch: (key, p) => set((s) => ({ lines: p.qty === 0 ? s.lines.filter((l) => l.key !== key) : s.lines.map((l) => (l.key === key ? { ...l, ...p } : l)) })),
  remove: (key) => set((s) => ({ lines: s.lines.filter((l) => l.key !== key) })),
  clear: () => set({ lines: [] }),
}), { name: 'nhc-cart' }))

/** Số phần và tạm tính của giỏ theo giá hiện tại; món đã xóa khỏi thực đơn không tính. */
export function cartTotals(lines, itemsById) {
  const live = lines.filter((l) => itemsById[l.itemId])
  return { count: live.reduce((s, l) => s + l.qty, 0), total: live.reduce((s, l) => s + l.qty * itemsById[l.itemId].price, 0) }
}
