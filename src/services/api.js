// Lớp gọi nghiệp vụ: mỗi hàm là một API REST của Spring Boot (Swagger: http://localhost:8080/swagger-ui.html).
// Các trang chỉ gọi qua đây; tên hàm giữ nguyên từ bản giao diện chạy dữ liệu giả để không phải sửa trang.
import { authKind, del, get, http, patch, post, sendWithToken } from '@/services/httpClient'
import { useAuth } from '@/stores/authStore'
import { useTable } from '@/stores/tableStore'
import { resetChatForAuthChange } from '@/stores/chatSessionStorage'

/** Tên tập dữ liệu ở FE -> đường dẫn REST. */
const PATHS = {
  users: '/users', roles: '/roles', categories: '/categories', tags: '/tags', items: '/items', ingredients: '/ingredients',
  floors: '/floors', areas: '/areas', tables: '/tables', vouchers: '/vouchers', shifts: '/shifts', schedules: '/schedules',
  reservations: '/reservations', orders: '/orders', bills: '/bills', reviews: '/reviews', customers: '/customers', myOrders: '/me/orders',
  inventoryTx: '/inventory-transactions', auditLogs: '/audit-logs', serviceRequests: '/service-requests', chatSessions: '/chat-sessions',
  // Đơn đang phục vụ và món của chúng: số lượng có giới hạn nên trả hết, không phân trang
  activeOrders: '/orders/active', activeLines: '/order-items/active',
}
/** Bảng lớn: GET trả { items, nextCursor } (phân trang theo con trỏ), đọc bằng usePaged, không dùng useCol. */
export const PAGED = new Set(['reservations', 'orders', 'bills', 'reviews', 'customers', 'myOrders', 'inventoryTx', 'vouchers', 'chatSessions', 'auditLogs'])

/** Chuỗi truy vấn từ object: bỏ giá trị rỗng, mảng thành tham số lặp lại, ngày (dayjs, Date) thành ISO. */
export function qs(params = {}) {
  const u = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v == null || v === '') return
    ;(Array.isArray(v) ? v : [v]).forEach((x) => u.append(k, typeof x?.toISOString === 'function' ? x.toISOString() : String(x)))
  })
  const s = u.toString()
  return s ? `?${s}` : ''
}
function path(col) {
  if (!PATHS[col]) throw new Error(`Không có API cho "${col}"`)
  return PATHS[col]
}

export const api = {
  list: (col) => {
    if (PAGED.has(col)) throw new Error(`"${col}" phân trang theo con trỏ: dùng usePaged hoặc api.page`)
    return get(path(col))
  },
  /** Một trang: { items, nextCursor }. Gửi lại nextCursor (cursor) để lấy trang sau. */
  page: (col, params = {}) => get(`${path(col)}${qs(params)}`),
  create: (col, data) => post(path(col), data),
  // Đánh giá chỉ đổi được trạng thái ẩn/hiện (kiểm duyệt), không sửa nội dung của khách
  update: (col, id, data) => (col === 'reviews' ? patch(`/reviews/${id}/visibility`, { hidden: data.hidden }) : patch(`${path(col)}/${id}`, data)),
  remove: (col, id) => del(`${path(col)}/${id}`),

  // Tài khoản
  login: (login, password, kind) => post('/auth/login', { login, password, kind }),
  register: (data) => post('/auth/register', data).then((r) => { resetChatForAuthChange(); return r }),
  logout: (kind) => post(`/auth/logout?kind=${kind}`),
  changePassword: (oldPassword, newPassword) => post('/auth/password', { oldPassword, newPassword }),
  forgotPassword: (email) => post('/auth/forgot', { email }),
  resetPassword: (token, newPassword) => post('/auth/reset', { token, newPassword }),
  customer: (id) => get(`/customers/${id}`),

  // Bàn và đơn
  openTable: (tableId, { guestCount, reservationId = null, customerId = null, customerPhone = null, customerEmail = null }) =>
    post(`/tables/${tableId}/open`, {
      guestCount,
      reservationId,
      customerId,
      customerPhone: customerPhone || null,
      customerEmail: customerEmail || null,
    }),
  attachCustomer: (orderId, target) => post(`/orders/${orderId}/customer`, typeof target === 'string' ? { phone: target } : {
    phone: target?.phone || null,
    email: target?.email || null,
  }),
  setTableStatus: (tableId, status) => post(`/tables/${tableId}/status`, { status }),
  moveTable: (orderId, toTableId) => post(`/orders/${orderId}/move`, { toTableId }),
  addOrderItems: ({ orderId, tableId, type = 'DINE_IN', lines, source = 'STAFF' }) =>
    post('/orders/items', { orderId, tableId, type, source, lines: lines.map(({ itemId, qty, note, source: s }) => ({ itemId, qty, note, source: s })) }),
  cancelOrder: (orderId) => post(`/orders/${orderId}/cancel`),
  cancelOrderItem: (id, reason) => post(`/order-items/${id}/cancel`, { reason }),
  setLineStatus: (id, status) => post(`/order-items/${id}/status`, { status }),
  confirmOrderItem: (id) => post(`/order-items/${id}/confirm`),
  confirmOrderServed: (orderId) => post(`/orders/${orderId}/confirm-served`),
  kitchenLines: () => get('/kitchen/lines'),
  setItemAvailable: (id, available) => post(`/items/${id}/availability`, { available }),

  // Vào bàn bằng tên bàn: khách gửi yêu cầu (kèm giỏ), nhân viên xác nhận thì máy khách nhận token phiên bàn.
  // Gửi từ trang thường nên kèm token tài khoản nếu đã đăng nhập: đơn của bàn gắn vào tài khoản (lịch sử ăn).
  requestJoin: ({ tableCode, guestCount, guestName, lines = [] }) =>
    post('/table-sessions/requests', { tableCode, guestCount, guestName: guestName || null, lines: lines.map(({ itemId, qty, note, source }) => ({ itemId, qty, note, source })) }),
  joinStatus: (id, secret) => get(`/table-sessions/requests/${id}?secret=${encodeURIComponent(secret)}`),
  cancelJoin: (id, secret) => post(`/table-sessions/requests/${id}/cancel`, { secret }),
  joinRequests: () => get('/join-requests'),
  joinHistory: () => get('/join-requests/history'),
  approveJoin: (id, guestCount = null) => post(`/join-requests/${id}/approve`, { guestCount }),
  rejectJoin: (id, reason) => post(`/join-requests/${id}/reject`, { reason }),
  /** Đã vào bàn: gửi giỏ thẳng xuống bếp bằng token phiên bàn (gọi được từ trang Giỏ món, không cần đang ở /ban). */
  sendToTable: (lines) => sendWithToken('POST', '/orders/items',
    { source: 'MENU', lines: lines.map(({ itemId, qty, note, source }) => ({ itemId, qty, note, source })) }, useTable.getState().session?.token),
  createServiceRequest: (type) => post('/table-sessions/request', { type }),
  ackRequest: (id) => post(`/service-requests/${id}/ack`),
  doneRequest: (id) => post(`/service-requests/${id}/done`),

  // Thanh toán
  billPreview: (orderId, { voucherId } = {}) =>
    get(`/orders/${orderId}/bill-preview${voucherId ? `?voucherId=${voucherId}` : ''}`),
  payBill: (orderId, { voucherId = null, method, customerPhone = null, customerEmail = null }) =>
    post(`/orders/${orderId}/pay`, { voucherId, method, customerPhone: customerPhone || null, customerEmail: customerEmail || null }),
  voidBill: (id, reason) => post(`/bills/${id}/void`, { reason }),
  orderInfo: (orderId) => get(`/orders/${orderId}/info`),
  // VNPay: tạo link sang trang thanh toán; trang quay về gửi nguyên chuỗi ?vnp_... để máy chủ kiểm chữ ký
  vnpayStatus: () => get('/payments/vnpay/status'),
  vnpayCreate: (orderId, source = 'table') => post(`/orders/${orderId}/vnpay?source=${encodeURIComponent(source)}`),
  vnpayReturn: (search) => get(`/payments/vnpay/return${search}`),
  invoice: (billId) => get(`/bills/${billId}/invoice`),
  invoiceByToken: (token) => get(`/invoices/${encodeURIComponent(token)}`),
  replyReview: (id, reply) => post(`/reviews/${id}/reply`, { reply }),
  itemReviews: (itemId, limit = 5, cursor) => get(`/items/${itemId}/reviews${qs({ limit, cursor })}`),
  billStats: (params) => get(`/bills/stats${qs(params)}`),

  // Số liệu tổng hợp tính ở máy chủ
  itemStats: () => get('/items/stats'),
  navCounts: () => get('/nav-counts'),
  dashboard: () => get('/reports/dashboard'),
  reportSummary: (params) => get(`/reports/summary${qs(params)}`),

  // Lịch ca theo khoảng ngày (YYYY-MM-DD), tối đa 62 ngày
  schedules: (from, to) => get(`/schedules${qs({ from, to })}`),
  copyScheduleWeek: (targetWeekStart) => post('/schedules/copy-week', { targetWeekStart }),
  checkInSchedule: (id) => post(`/schedules/${id}/check-in`),
  setScheduleAttendance: (id, status) => post(`/schedules/${id}/attendance`, { status }),
  scheduleSummary: (month) => get(`/schedules/summary${qs({ month })}`),
  scheduleRequests: (status) => get(`/schedule-requests${qs({ status })}`),
  createScheduleRequest: (body) => post('/schedule-requests', body),
  cancelScheduleRequest: (id) => post(`/schedule-requests/${id}/cancel`),
  approveScheduleRequest: (id, areaId = null) => post(`/schedule-requests/${id}/approve`, { areaId }),
  rejectScheduleRequest: (id, reason) => post(`/schedule-requests/${id}/reject`, { reason }),
  // Voucher đang dùng được (thu ngân chọn khi thanh toán)
  runningVouchers: () => get('/vouchers?state=RUNNING&limit=100').then((p) => p.items),

  // Đặt bàn
  availability: (from, to) => get(`/reservations/availability?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
  setReservationStatus: (id, status) => post(`/reservations/${id}/status`, { status }),

  // Kiểm kê: lines [{ ingredientId, counted }]
  stocktake: (lines, note) => post('/inventory/stocktake', { lines, note }),

  // Ảnh món: trả { url } để lưu vào trường image
  uploadImage: (file) => { const f = new FormData(); f.append('file', file); return post('/uploads', f) },

  // Tầng, bàn, vai trò
  bulkAddTables: (body) => post('/tables/bulk', body),
  cloneRole: (fromId, { code, name }) => post(`/roles/${fromId}/clone`, { code, name }),

  // Cài đặt, nhật ký, ưu đãi công khai
  publicSettings: () => get('/settings/public'),
  settings: () => get('/settings'),
  saveSettings: (body) => patch('/settings', body),
  publicVouchers: () => get('/vouchers/public'),

  // Trợ lý AI
  // trợ lý cần biết khách là ai (dị ứng trong tài khoản, gợi ý cá nhân hóa) cả khi khách đang ở trang bàn
  chat: (sessionId, message) => http('POST', '/chat', { sessionId, message }, true),
  chatFeedback: (sessionId, value, addedToCart = false) => http('POST', `/chat/${sessionId}/feedback`, { value, addedToCart }, true),
  myChatSessions: (cursor) => http('GET', `/me/chat-sessions${qs({ cursor })}`, undefined, true),
  myChatMessages: (sessionId) => http('GET', `/me/chat-sessions/${encodeURIComponent(sessionId)}/messages`, undefined, true),
  aiModel: () => get('/ai/model'),
  chatMessages: (sessionId) => get(`/chat-sessions/${encodeURIComponent(sessionId)}/messages`),
  retrain: () => post('/ai/retrain'),
}

/** Đăng nhập rồi lưu phiên; trả người dùng để trang điều hướng. */
export async function signIn(login, password, kind) {
  const r = await api.login(login, password, kind)
  if (kind === 'CUSTOMER') resetChatForAuthChange()
  useAuth.getState().setSession(r)
  return r.user
}

/** Thu hồi refresh token ở máy chủ (lỗi mạng vẫn xóa phiên phía trình duyệt). */
export async function signOut() {
  const kind = useAuth.getState().user?.kind ?? authKind()
  await api.logout(kind).catch(() => {})
  if (kind === 'CUSTOMER') resetChatForAuthChange()
  useAuth.getState().clearSession()
}
