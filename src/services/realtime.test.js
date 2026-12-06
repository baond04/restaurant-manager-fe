import { describe, expect, it } from 'vitest'
import { queryKeysForTopic, topicsForSession, useRealtimeState } from '@/services/realtime'

describe('realtime WebSocket STOMP', () => {
  it('ánh xạ đúng topic sang queryKey React Query cần làm mới', () => {
    expect(queryKeysForTopic('/topic/kitchen')).toEqual([['db', 'kitchen'], ['db', 'navCounts'], ['db', 'activeLines']])
    expect(queryKeysForTopic('/topic/join/15')).toEqual([['join-status']])
    expect(queryKeysForTopic('/topic/order/99')).toContainEqual(['db', 'activeOrders'])
    expect(queryKeysForTopic('/topic/order/99')).toContainEqual(['db', 'vnpay-wait'])
    expect(queryKeysForTopic('/topic/customer/7')).toEqual([['db', 'myOrders'], ['db', 'reservations'], ['db', 'activeOrders'], ['db', 'activeLines']])
    expect(queryKeysForTopic('/topic/unknown')).toEqual([])
  })

  it('chọn đúng tập kênh subscribe theo vai trò và ngữ cảnh', () => {
    const anon = topicsForSession({ mode: 'customer', user: null, pathname: '/menu' })
    expect(anon).toEqual(['/topic/items', '/topic/tables', '/topic/reservations/availability'])

    const waitingJoin = topicsForSession({ mode: 'customer', user: { id: 7, kind: 'CUSTOMER' }, joinRequest: { id: 12 }, pathname: '/' })
    expect(waitingJoin).toContain('/topic/join/12')
    expect(waitingJoin).toContain('/topic/customer/7')
    expect(waitingJoin).not.toContain('/topic/kitchen')

    const onTable = topicsForSession({
      mode: 'customer',
      user: { id: 7, kind: 'CUSTOMER' },
      tableSession: { orderId: 55, token: 'guest-jwt' },
      pathname: '/ban',
    })
    expect(onTable).toContain('/topic/order/55')
    expect(onTable).not.toContain('/topic/orders')

    const kitchenStaff = topicsForSession({
      mode: 'staff',
      user: { id: 2, kind: 'STAFF' },
      perms: ['kitchen:operate'],
      pathname: '/staff/kitchen',
    })
    expect(kitchenStaff).toContain('/topic/kitchen')
    expect(kitchenStaff).toContain('/topic/nav')
    expect(kitchenStaff).not.toContain('/topic/bills')
  })

  it('cập nhật trạng thái kết nối socket để tắt/bật fallback polling', () => {
    useRealtimeState.getState().setConnected(true)
    expect(useRealtimeState.getState().connected).toBe(true)
    useRealtimeState.getState().setConnected(false)
    expect(useRealtimeState.getState().connected).toBe(false)
  })
})

