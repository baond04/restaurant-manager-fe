import { Button, Form, Input, Tabs } from 'antd'
import { Link, useLocation, useNavigate } from 'react-router'
import { useState } from 'react'
import PasswordInput from '@/components/common/PasswordInput'
import { api, signIn } from '@/services/api'
import { confirmRule, passwordRule } from '@/utils/password'
import { useRun } from '@/hooks/useApi'
import { useAuth } from '@/stores/authStore'
import * as R from '@/utils/rules'

export default function CustomerLogin() {
  const setSession = useAuth((s) => s.setSession)
  const nav = useNavigate()
  const from = useLocation().state?.from || '/'
  const run = useRun()
  const [form] = Form.useForm()
  const [busy, setBusy] = useState(false)

  const submit = ({ email, password }) => {
    setBusy(true)
    signIn(email.trim(), password, 'CUSTOMER')
      .then(() => nav(from, { replace: true }), (e) => form.setFields([{ name: 'password', errors: [e.message] }]))
      .finally(() => setBusy(false))
  }
  const register = (v) => run(() => api.register({ fullName: v.fullName.trim(), email: v.email.trim(), phone: v.phone.trim(), password: v.password }), 'Đã tạo tài khoản').then((r) => { setSession(r); nav(from, { replace: true }) }, () => {})

  return (
    <div className="auth-split">
      <img src="/img/interior.jpg" alt="" />
      <div className="auth-panel">
        <div className="auth-box">
          <Tabs items={[
            { key: 'in', label: 'Đăng nhập', children: (
              <Form form={form} name="login" layout="vertical" onFinish={submit} requiredMark={false}>
                <Form.Item name="email" label="Email" rules={R.email()}><Input autoComplete="username" inputMode="email" /></Form.Item>
                <Form.Item name="password" label="Mật khẩu" rules={[{ required: true, message: 'Nhập mật khẩu' }]}><Input.Password autoComplete="current-password" /></Form.Item>
                <Button type="primary" htmlType="submit" block size="large" loading={busy}>Đăng nhập</Button>
                <p style={{ marginTop: 12, textAlign: 'center' }}><Link to="/forgot-password">Quên mật khẩu?</Link></p>
              </Form>
            ) },
            { key: 'up', label: 'Đăng ký', children: (
              <Form name="register" layout="vertical" onFinish={register} requiredMark={false}>
                <Form.Item name="fullName" label="Họ tên" rules={R.name('Họ tên', 100)}><Input autoComplete="name" maxLength={100} /></Form.Item>
                <Form.Item name="email" label="Email" rules={R.email()}><Input autoComplete="email" inputMode="email" /></Form.Item>
                <Form.Item name="phone" label="Số điện thoại" rules={R.phone()}><Input autoComplete="tel" inputMode="tel" maxLength={10} /></Form.Item>
                <Form.Item name="password" label="Mật khẩu" dependencies={['email']} rules={[{ required: true, message: 'Nhập mật khẩu' }, passwordRule, ({ getFieldValue }) => ({
                  validator: (_, v) => { const u = (getFieldValue('email') || '').split('@')[0].toLowerCase(); return u.length >= 3 && v?.toLowerCase().includes(u) ? Promise.reject(new Error('Mật khẩu không được chứa tên email')) : Promise.resolve() },
                })]}><PasswordInput /></Form.Item>
                <Form.Item name="confirm" label="Nhập lại mật khẩu" dependencies={['password']} rules={[{ required: true, message: 'Nhập lại mật khẩu' }, confirmRule('password')]}>
                  <Input.Password autoComplete="new-password" />
                </Form.Item>
                <Button type="primary" htmlType="submit" block size="large" loading={run.pending}>Tạo tài khoản</Button>
              </Form>
            ) },
          ]} />
        </div>
      </div>
    </div>
  )
}
