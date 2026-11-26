import { beforeEach, describe, expect, it } from 'vitest'
import { cartTotals, useCart } from '@/stores/cartStore'

const cart = () => useCart.getState()

describe('giỏ món', () => {
  beforeEach(() => cart().clear())

  it('cùng món cùng ghi chú thì cộng dồn, khác ghi chú thì tách dòng', () => {
    cart().add(1, 2)
    cart().add(1, 1)
    cart().add(1, 1, 'ít cay')
    expect(cart().lines.map((l) => [l.itemId, l.qty, l.note])).toEqual([[1, 3, ''], [1, 1, 'ít cay']])
  })

  it('sửa số lượng tối đa 50 phần; về 0 thì bỏ dòng', () => {
    cart().add(2, 1, 'không hành')
    cart().add(2, 1)
    const key = cart().lines.find((l) => !l.note).key
    cart().add(2, 99)
    expect(cart().lines.find((l) => !l.note).qty).toBe(50)
    cart().patch(key, { qty: 0 })
    expect(cart().lines).toHaveLength(1)
    expect(cart().lines[0].note).toBe('không hành')
  })

  it('tạm tính theo giá hiện tại, bỏ món không còn trong thực đơn', () => {
    cart().add(1, 2)
    cart().add(3, 1)
    expect(cartTotals(cart().lines, { 1: { price: 50000 } })).toEqual({ count: 2, total: 100000 })
  })
})
