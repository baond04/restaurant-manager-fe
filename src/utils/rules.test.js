import { describe, expect, it } from 'vitest'
import { isEmail, isPhone } from '@/utils/rules'

describe('validation helpers', () => {
  it('kiểm tra đúng định dạng email và số điện thoại', () => {
    expect(isEmail('baotran1@gmail.com')).toBe(true)
    expect(isEmail('  An.Nguyen@nhahang.vn ')).toBe(true)
    expect(isEmail('')).toBe(false)
    expect(isEmail('sai-dinh-dang')).toBe(false)
    expect(isEmail('a@b')).toBe(false)

    expect(isPhone('0901234567')).toBe(true)
    expect(isPhone('1234567890')).toBe(false)
    expect(isPhone('090123')).toBe(false)
  })
})

