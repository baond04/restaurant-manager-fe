import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/**
 * Vào bàn bằng tên bàn (không QR). request: yêu cầu đang chờ nhân viên xác nhận { id, secret, tableCode, withCart };
 * session: phiên bàn sau khi được xác nhận { token, tableId, tableCode, orderId } (token khách tại bàn, hết hạn sau 4 giờ).
 * Lưu localStorage: tải lại trang vẫn đang chờ hoặc vẫn ở bàn.
 */
export const useTable = create(persist((set) => ({
  request: null,
  session: null,
  setRequest: (request) => set({ request }),
  setSession: (session) => set({ session, request: null }),
  leave: () => set({ session: null, request: null }),
}), { name: 'nhc-table' }))
