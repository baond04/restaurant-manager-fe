import { DatePicker, Form, Input, Modal, Select } from 'antd'
import { useState } from 'react'
import FormModal from '@/components/common/FormModal'
import PasswordInput from '@/components/common/PasswordInput'
import { ACCOUNT_STATUS, toOptions, WORK_STATUS } from '@/constants'
import { api } from '@/services/api'
import { useRun } from '@/hooks/useApi'
import { dayjs } from '@/utils/format'
import { confirmRule, passwordRule } from '@/utils/password'
import * as R from '@/utils/rules'

const NO_LOGIN = 0 // nhân viên không dùng hệ thống; BE hiểu roleId 0 là gỡ vai trò (role_id null)

/**
 * Thêm, sửa nhân viên. Dùng ở trang Nhân viên và ca (quản lý) và trang Người dùng (quản trị).
 * Có vai trò thì đăng nhập được: tạo mới phải đặt mật khẩu tạm (cùng chính sách mật khẩu với BE).
 * roles: vai trò được phép gán (quản lý không thấy vai trò Quản trị).
 */
export default function StaffForm({ value, roles, onClose, onSave }) {
  const isNew = !value.id
  return (
    <FormModal title="nhân viên" value={{ ...value, roleId: value.roleId ?? NO_LOGIN, hireDate: value.hireDate ? dayjs(value.hireDate) : dayjs() }} width={680} onClose={onClose}
      onSubmit={({ confirm: _c, roleId, hireDate, password, ...v }) => onSave({
        ...v, roleId, hireDate: hireDate.format('YYYY-MM-DD'),
        ...(isNew && { kind: 'STAFF', status: 'ACTIVE', ...(roleId !== NO_LOGIN && { password }) }),
      })}>
      <div className="grid-2">
        <Form.Item name="fullName" label="Họ tên" rules={R.name('Họ tên', 100)}><Input maxLength={100} autoComplete="off" /></Form.Item>
        <Form.Item name="position" label="Chức vụ" rules={R.name('Chức vụ', 60)}><Input maxLength={60} placeholder="Phục vụ, Thu ngân, Bếp chính" /></Form.Item>
        <Form.Item name="email" label="Email" rules={R.email()}><Input autoComplete="off" /></Form.Item>
        <Form.Item name="phone" label="Điện thoại" rules={R.phone()}><Input inputMode="tel" maxLength={10} /></Form.Item>
        <Form.Item name="roleId" label="Vai trò (quyền dùng hệ thống)" rules={[{ required: true, message: 'Chọn vai trò' }]}>
          <Select options={[{ value: NO_LOGIN, label: 'Không đăng nhập hệ thống' }, ...roles.map((r) => ({ value: r.id, label: r.name }))]} />
        </Form.Item>
        <Form.Item name="hireDate" label="Ngày vào làm" rules={[{ required: true, message: 'Chọn ngày' }]}>
          <DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} disabledDate={(d) => d.isAfter(dayjs(), 'day')} />
        </Form.Item>
        <Form.Item name="workStatus" label="Tình trạng làm việc" rules={[{ required: true }]}><Select options={toOptions(WORK_STATUS)} /></Form.Item>
        {!isNew && <Form.Item name="status" label="Tài khoản"><Select options={toOptions(ACCOUNT_STATUS)} /></Form.Item>}
      </div>
      {isNew && (
        <Form.Item noStyle shouldUpdate={(a, b) => a.roleId !== b.roleId}>
          {({ getFieldValue }) => getFieldValue('roleId') !== NO_LOGIN && (
            <div className="grid-2">
              <Form.Item name="password" label="Mật khẩu tạm" rules={[{ required: true, message: 'Nhập mật khẩu tạm' }, passwordRule]}><PasswordInput /></Form.Item>
              <Form.Item name="confirm" label="Nhập lại mật khẩu" dependencies={['password']} rules={[{ required: true, message: 'Nhập lại mật khẩu' }, confirmRule('password')]}>
                <Input.Password autoComplete="new-password" />
              </Form.Item>
            </div>
          )}
        </Form.Item>
      )}
    </FormModal>
  )
}

/** Quản trị đặt mật khẩu mới cho một nhân viên; người đó bị đăng xuất khỏi mọi thiết bị. */
export function ResetPasswordModal({ user, onClose }) {
  const run = useRun()
  const [form] = Form.useForm()
  const [saving, setSaving] = useState(false)
  const submit = ({ password }) => {
    setSaving(true)
    run(() => api.update('users', user.id, { password }), `Đã đặt mật khẩu mới cho ${user.fullName}`).then(onClose, () => {}).finally(() => setSaving(false))
  }
  return (
    <Modal open title={`Đặt lại mật khẩu: ${user.fullName}`} okText="Đặt mật khẩu" cancelText="Hủy" onCancel={onClose} onOk={form.submit} confirmLoading={saving} destroyOnHidden>
      <p className="muted">Đưa mật khẩu này cho nhân viên; họ đổi lại sau khi đăng nhập. Mọi thiết bị đang đăng nhập của họ sẽ bị đăng xuất.</p>
      <Form form={form} layout="vertical" onFinish={submit}>
        <Form.Item name="password" label="Mật khẩu mới" rules={[{ required: true, message: 'Nhập mật khẩu' }, passwordRule]}><PasswordInput /></Form.Item>
        <Form.Item name="confirm" label="Nhập lại" dependencies={['password']} rules={[{ required: true, message: 'Nhập lại mật khẩu' }, confirmRule('password')]}><Input.Password autoComplete="new-password" /></Form.Item>
      </Form>
    </Modal>
  )
}
