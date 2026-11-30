// Gọi REST của Spring Boot (/api/v1). Dev: Vite chuyển /api sang http://localhost:8080 (vite.config.js) nên cookie refresh cùng origin.
// Access token chỉ giữ trong bộ nhớ (authStore); refresh token nằm ở cookie HttpOnly, trình duyệt tự gửi tới /api/v1/auth.
// Nhân viên và khách có hai cookie riêng: trang /staff dùng phiên nhân viên, còn lại dùng phiên khách.
import { useEffect } from 'react'
import { useAuth } from '@/stores/authStore'
import { useTable } from '@/stores/tableStore'

const BASE = '/api/v1'

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

/** Trang tại bàn (/ban) dùng token phiên bàn khi đã vào bàn; chưa vào bàn vẫn dùng token đăng nhập để gắn tài khoản vào yêu cầu. */
export const onTablePage = () => window.location.pathname.startsWith('/ban')
function tableToken() {
  return onTablePage() ? useTable.getState().session?.token : null
}
function currentToken() {
  return tableToken() || useAuth.getState().token
}

async function send(method, path, body, token) {
  const form = body instanceof FormData // tải tệp: trình duyệt tự đặt Content-Type multipart kèm boundary
  const res = await fetch(BASE + path, {
    method,
    credentials: 'same-origin',
    headers: { ...(body !== undefined && !form && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
    body: body === undefined ? undefined : form ? body : JSON.stringify(body),
  })
  if (res.status === 204) return null
  const text = await res.text()
  let data = null
  try { data = text ? JSON.parse(text) : null } catch { data = null } // lỗi từ nginx (413, 502) là HTML, không phải JSON
  if (!res.ok && !data) throw new ApiError(res.status, res.status === 413 ? 'Tệp quá lớn' : res.status >= 500 ? 'Máy chủ đang bận, thử lại sau' : `Lỗi ${res.status}`)
  // BE trả lỗi dạng RFC 7807 (ProblemDetail): thông báo tiếng Việt nằm ở detail
  if (!res.ok) throw new ApiError(res.status, data?.detail || data?.title || `Lỗi ${res.status}`)
  return data
}

/** Loại phiên của trang đang mở: trang nhân viên (/staff) hay trang khách. */
export const authKind = () => (window.location.pathname.startsWith('/staff') ? 'STAFF' : 'CUSTOMER')

let refreshing = null
/** Đổi cookie refresh (của đúng loại phiên trang đang mở) lấy access token mới; nhiều request cùng hết hạn thì chỉ gọi một lần. */
export function refreshSession(kind = authKind()) {
  refreshing ??= send('POST', `/auth/refresh?kind=${kind}`)
    .then((r) => { useAuth.getState().setSession(r); return r })
    .catch(() => { useAuth.getState().clearSession(); return null })
    .finally(() => { refreshing = null })
  return refreshing
}

/** asUser: khách đã đăng nhập thì dùng token tài khoản cả ở trang bàn (token phiên bàn không mang danh tính khách). */
export async function http(method, path, body, asUser = false) {
  const token = () => (asUser && useAuth.getState().token) || currentToken()
  const table = !!tableToken() && !(asUser && useAuth.getState().token)
  try {
    return await send(method, path, body, token())
  } catch (e) {
    // Access token hết hạn (15 phút): làm mới một lần rồi gửi lại. Token khách tại bàn không làm mới được.
    if (e.status !== 401 || table || path.startsWith('/auth/') || !useAuth.getState().token) throw e
    if (!(await refreshSession())) throw e
    return send(method, path, body, token())
  }
}

/**
 * Layout gọi để chắc phiên trong bộ nhớ đúng loại với khu vực (kind): chuyển từ trang nhân viên sang trang khách trong cùng tab
 * thì bỏ phiên nhân viên và lấy phiên khách từ cookie khách. Trả true khi phiên đã sẵn sàng và đúng loại (hoặc chưa đăng nhập).
 */
export function useAreaSession(kind) {
  const ready = useAuth((s) => s.ready)
  const wrong = useAuth((s) => !!s.user && s.user.kind !== kind)
  useEffect(() => {
    if (ready && wrong) { useAuth.getState().reset(); refreshSession(kind) }
  }, [ready, wrong, kind])
  return ready && !wrong
}

/** Gửi với một token chỉ định (không tự làm mới), ví dụ token phiên bàn khi gửi giỏ từ trang Giỏ món. */
export const sendWithToken = (method, path, body, token) => send(method, path, body, token)

export const get = (path) => http('GET', path)
export const post = (path, body = {}) => http('POST', path, body)
export const patch = (path, body) => http('PATCH', path, body)
export const del = (path) => http('DELETE', path)
