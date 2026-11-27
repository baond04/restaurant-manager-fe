import { Button, Form, Input } from 'antd'
import { UtensilsCrossed } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import SiteFooter from '@/components/common/SiteFooter'
import { signIn } from '@/services/api'

export default function StaffLogin() {
  const nav = useNavigate()
  const [form] = Form.useForm()
  const [busy, setBusy] = useState(false)

  const submit = ({ email, password }) => {
    setBusy(true)
    signIn(email.trim(), password, 'STAFF')
      .then(() => nav('/staff'), (e) => form.setFields([{ name: 'password', errors: [e.message] }]))
      .finally(() => setBusy(false))
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <div className="login-wrap flex-1">
        <div className="login-card">
          <div className="brand" style={{ padding: 0, marginBottom: 20 }}><UtensilsCrossed size={22} aria-hidden="true" /> Nhà Hàng Cam</div>
          <h1 style={{ fontSize: 20, marginBottom: 16 }}>Đăng nhập nhân viên</h1>
          <Form form={form} layout="vertical" onFinish={submit} requiredMark={false}>
            <Form.Item name="email" label="Email hoặc số điện thoại" rules={[{ required: true, message: 'Nhập email' }]}><Input autoComplete="username" /></Form.Item>
            <Form.Item name="password" label="Mật khẩu" rules={[{ required: true, message: 'Nhập mật khẩu' }]}><Input.Password autoComplete="current-password" /></Form.Item>
            <Button type="primary" htmlType="submit" block size="large" loading={busy}>Đăng nhập</Button>
            <p style={{ marginTop: 12, textAlign: 'center' }}><Link to="/forgot-password">Quên mật khẩu?</Link></p>
          </Form>
        </div>
      </div>
      <SiteFooter />
    </div>
  )
}
