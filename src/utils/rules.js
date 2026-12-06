// Luật kiểm tra ô nhập dùng chung cho antd Form, cùng giới hạn với DTO ở BE (dto/request/*Request.java).
// Mỗi hàm trả một mảng rules để rải vào Form.Item: rules={[...R.name('Tên món', 120)]}.

/** Bắt buộc, không chấp nhận chuỗi toàn dấu cách, tối đa max ký tự. */
export const name = (label, max = 100) => [
  { required: true, whitespace: true, message: `Nhập ${label.toLowerCase()}` },
  { max, message: `${label} tối đa ${max} ký tự` },
]

/** Không bắt buộc, tối đa max ký tự. */
export const text = (max) => [{ max, message: `Tối đa ${max} ký tự` }]

export const phone = (required = true) => [
  ...(required ? [{ required: true, message: 'Nhập số điện thoại' }] : []),
  { pattern: /^0\d{9}$/, message: 'Số điện thoại gồm 10 số, bắt đầu bằng 0' },
]

export const email = (required = true) => [
  ...(required ? [{ required: true, message: 'Nhập email' }] : []),
  { type: 'email', message: 'Email không hợp lệ' },
  { max: 120, message: 'Email tối đa 120 ký tự' },
]

export const isPhone = (v) => /^0\d{9}$/.test(String(v ?? '').trim())
export const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v ?? '').trim())

/** Số trong khoảng [min, max]; required mặc định có. */
export const num = (label, min, max, required = true) => [
  ...(required ? [{ required: true, message: `Nhập ${label.toLowerCase()}` }] : []),
  { type: 'number', min, max, message: `${label} từ ${fmt(min)} đến ${fmt(max)}` },
]

/** Khoảng ngày [bắt đầu, kết thúc] của RangePicker: kết thúc phải sau bắt đầu. */
export const period = (label = 'thời gian') => [
  { required: true, message: `Chọn ${label}` },
  { validator: (_, v) => (!v?.[0] || !v?.[1] || v[1].isAfter(v[0]) ? Promise.resolve() : Promise.reject(new Error('Ngày kết thúc phải sau ngày bắt đầu'))) },
]

/** Mã viết hoa không dấu (voucher, vai trò). */
export const code = (label, re, hint) => [
  { required: true, whitespace: true, message: `Nhập ${label.toLowerCase()}` },
  { pattern: re, message: hint },
]

/** Ô nhập số tiền có dấu chấm ngăn nghìn. */
export const moneyInput = {
  formatter: (v) => (v === undefined || v === null || v === '' ? '' : `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')),
  parser: (v) => (v ? v.replace(/\D/g, '') : ''),
  style: { width: '100%' },
  suffix: 'đ',
}

const fmt = (n) => (Math.abs(n) >= 1000 ? n.toLocaleString('vi-VN') : String(n))

/** Bỏ khoảng trắng đầu cuối của mọi chuỗi trước khi gửi máy chủ. */
export const trimAll = (v) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x === 'string' ? x.trim() : x]))
