import { describe, expect, it } from 'vitest'
import { confirmRule, missing, strength } from '@/utils/password'

describe('chính sách mật khẩu', () => {
  it('123456 thiếu gần hết điều kiện', () => {
    expect(missing('123456')).toEqual(['8–72 ký tự', 'chữ thường', 'chữ hoa', 'ký tự đặc biệt'])
  })
  it('mật khẩu demo đạt đủ', () => {
    expect(missing('Nhahang@2026')).toEqual([])
    expect(strength('Nhahang@2026')).toBe(5)
  })
  it('nhập lại mật khẩu phải khớp', async () => {
    const rule = confirmRule('password')({ getFieldValue: () => 'Nhahang@2026' })
    await expect(rule.validator(null, 'Nhahang@2026')).resolves.toBeUndefined()
    await expect(rule.validator(null, 'khac')).rejects.toThrow('Hai mật khẩu không khớp')
  })
})
