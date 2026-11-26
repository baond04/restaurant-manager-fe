// Chính sách mật khẩu, cùng luật với BE (dto/request/PasswordPolicy.java): 8–72 ký tự, có chữ thường, chữ hoa, số, ký tự đặc biệt.
const CHECKS = [
  [(p) => p.length >= 8 && p.length <= 72, '8–72 ký tự'],
  [(p) => /[a-z]/.test(p), 'chữ thường'],
  [(p) => /[A-Z]/.test(p), 'chữ hoa'],
  [(p) => /\d/.test(p), 'số'],
  [(p) => /[^A-Za-z0-9]/.test(p), 'ký tự đặc biệt'],
]

/** Các điều kiện còn thiếu; mảng rỗng là đạt. */
export const missing = (p = '') => CHECKS.filter(([ok]) => !ok(p)).map(([, label]) => label)

/** Điểm 0–5 cho thanh đo độ mạnh. */
export const strength = (p = '') => CHECKS.length - missing(p).length

/** Ô "nhập lại mật khẩu" phải khớp ô `field` (dùng kèm dependencies={[field]}). */
export const confirmRule = (field) => ({ getFieldValue }) => ({
  validator: (_, v) => (v === getFieldValue(field) ? Promise.resolve() : Promise.reject(new Error('Hai mật khẩu không khớp'))),
})

/** Luật cho antd Form.Item. */
export const passwordRule = {
  validator: (_, v) => {
    const m = missing(v || '')
    return m.length ? Promise.reject(new Error(`Mật khẩu cần có: ${m.join(', ')}`)) : Promise.resolve()
  },
}
