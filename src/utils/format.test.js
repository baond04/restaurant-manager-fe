import { describe, expect, it } from 'vitest'
import { duration } from '@/utils/format'

describe('duration', () => {
  it('đọc được ở mọi khoảng', () => {
    expect(duration(45)).toBe('45 phút')
    expect(duration(125)).toBe('2 giờ 5 phút')
    expect(duration(120)).toBe('2 giờ')
    expect(duration(17280)).toBe('12 ngày')
    expect(duration(125, true)).toBe('2g05')
    expect(duration(7, true)).toBe("7'")
  })
})
