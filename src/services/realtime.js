import { create } from 'zustand'

const hasAny = (perms, list) => list.some((p) => perms.includes(p))

/** Trạng thái kết nối WebSocket dùng chung để tắt polling khi đã nhận đẩy thời gian thực. */
export const useRealtimeState = create((set) => ({
  connected: false,
  setConnected: (connected) => set({ connected }),
}))

/** Khi đã nối WebSocket thì tắt polling; nếu mất kết nối tạm thời thì dùng fallback dài. */
export function useLiveInterval(fallbackMs = false) {
  const connected = useRealtimeState((s) => s.connected)
  return connected ? false : fallbackMs
}

/** Ánh xạ tên kênh STOMP BE phát sang các queryKey React Query cần làm mới. */
export function queryKeysForTopic(topic) {
  if (!topic) return []
  if (/^\/topic\/join\/\d+$/.test(topic)) return [['join-status']]
  if (/^\/topic\/order\/\d+$/.test(topic)) {
    return [['db', 'activeOrders'], ['db', 'activeLines'], ['db', 'serviceRequests'], ['db', 'bills'], ['db', 'orderInfo'], ['db', 'vnpay-wait']]
  }
  if (/^\/topic\/customer\/\d+$/.test(topic)) return [['db', 'myOrders'], ['db', 'reservations'], ['db', 'activeOrders'], ['db', 'activeLines']]
  switch (topic) {
    case '/topic/items':
      return [['db', 'items'], ['db', 'categories'], ['db', 'tags'], ['db', 'itemStats']]
    case '/topic/tables':
      return [['db', 'tables'], ['db', 'areas'], ['db', 'floors'], ['db', 'dashboard']]
    case '/topic/reservations/availability':
      return [['db', 'reservations', 'availability']]
    case '/topic/reservations':
      return [['db', 'reservations'], ['db', 'navCounts'], ['db', 'dashboard']]
    case '/topic/kitchen':
      return [['db', 'kitchen'], ['db', 'navCounts'], ['db', 'activeLines']]
    case '/topic/orders':
      return [['db', 'activeOrders'], ['db', 'activeLines'], ['db', 'orders'], ['db', 'orderInfo'], ['db', 'navCounts'], ['db', 'dashboard'], ['db', 'vnpay-wait']]
    case '/topic/bills':
      return [['db', 'bills'], ['db', 'billStats'], ['db', 'activeOrders'], ['db', 'vnpay-wait'], ['db', 'navCounts'], ['db', 'dashboard']]
    case '/topic/service':
      return [['db', 'serviceRequests'], ['db', 'navCounts']]
    case '/topic/joins':
      return [['db', 'joinRequests'], ['db', 'joinHistory'], ['db', 'navCounts']]
    case '/topic/schedules':
      return [['db', 'schedules'], ['db', 'shifts'], ['db', 'scheduleRequests']]
    case '/topic/inventory':
      return [['db', 'ingredients'], ['db', 'inventoryTx'], ['db', 'dashboard']]
    case '/topic/dashboard':
      return [['db', 'dashboard']]
    case '/topic/nav':
      return [['db', 'navCounts']]
    default:
      return []
  }
}

/** Danh sách kênh STOMP được phép subscribe ứng với phiên hiện tại (khớp kiểm tra quyền ở WebSocketAuthInterceptor). */
export function topicsForSession({ mode, user, perms = [], tableSession, joinRequest, pathname = '/' }) {
  const topics = new Set(['/topic/items', '/topic/tables', '/topic/reservations/availability'])
  if (mode === 'staff') {
    if (user?.kind !== 'STAFF') return [...topics]
    topics.add('/topic/nav')
    if (hasAny(perms, ['kitchen:operate', 'order:view', 'order:create', 'table:view', 'dashboard:view'])) topics.add('/topic/kitchen')
    if (hasAny(perms, ['order:view', 'order:create', 'table:view', 'bill:view', 'dashboard:view', 'report:view', 'customer:view', 'request:handle'])) {
      topics.add('/topic/orders')
    }
    if (hasAny(perms, ['request:handle', 'table:view', 'report:view', 'bill:view', 'bill:pay'])) topics.add('/topic/service')
    if (hasAny(perms, ['request:handle', 'table:operate'])) topics.add('/topic/joins')
    if (hasAny(perms, ['bill:view', 'bill:pay', 'report:view', 'dashboard:view'])) topics.add('/topic/bills')
    if (perms.includes('reservation:view')) topics.add('/topic/reservations')
    if (hasAny(perms, ['staff:view', 'schedule:manage', 'schedule:view_own'])) topics.add('/topic/schedules')
    if (hasAny(perms, ['inventory:view', 'inventory:write', 'dashboard:view'])) topics.add('/topic/inventory')
    if (hasAny(perms, ['dashboard:view', 'report:view'])) topics.add('/topic/dashboard')
    return [...topics]
  }
  if (joinRequest?.id) topics.add(`/topic/join/${joinRequest.id}`)
  if (pathname.startsWith('/ban') && tableSession?.orderId && tableSession?.token) {
    topics.add(`/topic/order/${tableSession.orderId}`)
    return [...topics]
  }
  if (user?.kind === 'CUSTOMER' && user?.id) topics.add(`/topic/customer/${user.id}`)
  return [...topics]
}
