// Chỉ lưu phiên đang mở trong tab. Khách đăng nhập lấy lịch sử thật từ BE.
// Khách vãng lai giữ lịch sử của tab vì không có tài khoản để tra cứu trên máy chủ.
const KEY = 'nhc-chat-session-v1'
let authEpoch = 0

function read() {
  try { return JSON.parse(sessionStorage.getItem(KEY) || '{}') || {} } catch { return {} }
}
function write(state) {
  try { sessionStorage.setItem(KEY, JSON.stringify(state)) } catch { /* storage có thể bị chặn */ }
}

export function activeChat(scope) {
  return read().active?.[scope] ?? null
}
export function setActiveChat(scope, id) {
  const state = read()
  state.active = { ...state.active, [scope]: id }
  write(state)
}
export function guestChats(scope) {
  return read().guests?.[scope] ?? []
}
export function saveGuestChat(scope, chat) {
  const state = read()
  const others = (state.guests?.[scope] ?? []).filter((s) => s.id !== chat.id)
  state.guests = { ...state.guests, [scope]: [chat, ...others] }
  write(state)
}
export function chatAuthEpoch() { return authEpoch }
export function resetChatForAuthChange() {
  authEpoch += 1
  try { sessionStorage.removeItem(KEY) } catch { /* storage có thể bị chặn */ }
}
