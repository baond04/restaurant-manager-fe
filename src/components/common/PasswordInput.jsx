import { Input } from 'antd'
import { missing, strength } from '@/utils/password'

const LEVEL = ['Rất yếu', 'Rất yếu', 'Yếu', 'Trung bình', 'Khá', 'Mạnh']
const COLOR = ['#d9d9d9', '#d4380d', '#d4380d', '#d48806', '#7cb305', '#389e0d']

/** Ô mật khẩu kèm thanh đo độ mạnh và điều kiện còn thiếu (dùng trong antd Form.Item). */
export default function PasswordInput({ value = '', onChange, ...rest }) {
  const s = value ? strength(value) : 0
  const m = missing(value)
  return (
    <>
      <Input.Password value={value} onChange={onChange} autoComplete="new-password" {...rest} />
      {value && (
        <div style={{ marginTop: 6 }} aria-live="polite">
          <div style={{ display: 'flex', gap: 4 }} aria-hidden="true">
            {[1, 2, 3, 4, 5].map((i) => <span key={i} style={{ flex: 1, height: 4, borderRadius: 2, background: i <= s ? COLOR[s] : '#f0f0f0' }} />)}
          </div>
          <span style={{ fontSize: 12, color: COLOR[s] }}>{LEVEL[s]}{m.length ? ` · thiếu ${m.join(', ')}` : ''}</span>
        </div>
      )}
    </>
  )
}
