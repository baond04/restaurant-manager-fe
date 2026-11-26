import { Button, Form, Input, Result } from 'antd'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import PasswordInput from '@/components/common/PasswordInput'
import { api } from '@/services/api'
import { useRun } from '@/hooks/useApi'
import { confirmRule, passwordRule } from '@/utils/password'

/** Quên mật khẩu: nhập email, máy chủ gửi link đặt lại (luôn báo đã gửi để không lộ email nào đã đăng ký). */
export function ForgotPasswordPage() {
  const run = useRun()
  const [sent, setSent] = useState(false)
  return (
    <div className="wrap page" style={{ maxWidth: 440 }}>
      <h1 className="page-title">Quên mật khẩu</h1>
      {sent ? (
        <Result status="success" title="Đã gửi email" subTitle="Nếu email đã đăng ký, bạn sẽ nhận link đặt lại mật khẩu trong vài phút (hết hạn sau 30 phút)."
          extra={<Link to="/login">Về đăng nhập</Link>} />
      ) : (
        <Form layout="vertical" requiredMark={false} onFinish={({ email }) => run(() => api.forgotPassword(email.trim())).then(() => setSent(true), () => {})}>
          <Form.Item name="email" label="Email đã đăng ký" rules={[{ required: true, type: 'email', message: 'Email không hợp lệ' }]}><Input autoComplete="email" /></Form.Item>
          <Button type="primary" htmlType="submit" block size="large" loading={run.pending}>Gửi link đặt lại</Button>
        </Form>
      )}
    </div>
  )
}

/** Đặt mật khẩu mới từ link trong email; xong thì mọi thiết bị bị đăng xuất. */
export function ResetPasswordPage({ staff = false }) {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const run = useRun()
  const token = params.get('token')
  const login = staff ? '/staff/login' : '/login'
  return (
    <div className="wrap page" style={{ maxWidth: 440 }}>
      <h1 className="page-title">Đặt mật khẩu mới</h1>
      {!token ? <Result status="warning" title="Link không hợp lệ" extra={<Link to={login}>Về đăng nhập</Link>} /> : (
        <Form layout="vertical" requiredMark={false} onFinish={({ password }) => run(() => api.resetPassword(token, password), 'Đã đặt mật khẩu mới, hãy đăng nhập lại').then(() => nav(login), () => {})}>
          <Form.Item name="password" label="Mật khẩu mới" rules={[{ required: true, message: 'Nhập mật khẩu' }, passwordRule]}><PasswordInput /></Form.Item>
          <Form.Item name="confirm" label="Nhập lại mật khẩu" dependencies={['password']} rules={[{ required: true, message: 'Nhập lại mật khẩu' }, confirmRule('password')]}>
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block size="large" loading={run.pending}>Lưu mật khẩu</Button>
        </Form>
      )}
    </div>
  )
}
