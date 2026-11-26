import { Alert, Button, Form, Input, Spin } from 'antd'
import { useEffect } from 'react'
import { api } from '@/services/api'
import { useApiQuery, useRun } from '@/hooks/useApi'
import { PageHeader } from '@/components/common/ui'

// Cùng luật với SettingsService ở BE
const RULES = {
  name: [{ required: true, whitespace: true, message: 'Nhập tên nhà hàng' }, { min: 2, max: 100, message: '2–100 ký tự' }],
  address: [{ required: true, whitespace: true, message: 'Nhập địa chỉ' }, { min: 5, max: 255, message: '5–255 ký tự' }],
  phone: [{ required: true, message: 'Nhập số điện thoại' }, { pattern: /^[0-9 .+]{8,20}$/, message: '8–20 chữ số, được dùng dấu cách, dấu chấm' }],
  taxCode: [{ required: true, message: 'Nhập mã số thuế' }, { pattern: /^\d{10}(-\d{3})?$/, message: '10 số, chi nhánh thêm -3 số' }],
  openHours: [{ required: true, whitespace: true, message: 'Nhập giờ mở cửa' }, { max: 100, message: 'Tối đa 100 ký tự' }],
  bankId: [{ required: true, message: 'Nhập mã ngân hàng' }, { pattern: /^[A-Za-z0-9]{2,12}$/, message: 'Mã VietQR, ví dụ MB, VCB, 970422' }],
  bankAccount: [{ required: true, message: 'Nhập số tài khoản' }, { pattern: /^\d{6,20}$/, message: '6–20 chữ số' }],
  accountName: [{ required: true, message: 'Nhập tên chủ tài khoản' }, { pattern: /^[A-Z0-9 ]{2,50}$/, message: 'Viết hoa không dấu, tối đa 50 ký tự' }],
  policies: [{ max: 3000, message: 'Tối đa 3000 ký tự' }],
}

/** Cài đặt nhà hàng: in trên hóa đơn, dùng cho mã VietQR và hiện ở trang khách. Chỉ gửi các mục đã sửa. */
export default function SettingsPage() {
  const run = useRun()
  const [form] = Form.useForm()
  const q = useApiQuery({ queryKey: ['db', 'settings'], queryFn: api.settings })
  useEffect(() => { if (q.data) form.setFieldsValue(q.data) }, [q.data, form])

  const save = (v) => {
    const changed = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, (x ?? '').trim()]).filter(([k, x]) => x !== (q.data?.[k] ?? '')))
    if (!Object.keys(changed).length) return
    run(() => api.saveSettings(changed), 'Đã lưu cài đặt').catch(() => {})
  }

  if (!q.data) return <><PageHeader title="Cài đặt nhà hàng" /><Spin style={{ display: 'block', margin: '48px auto' }} /></>
  return (
    <>
      <PageHeader title="Cài đặt nhà hàng" />
      <Form form={form} layout="vertical" onFinish={save} requiredMark={false} style={{ maxWidth: 880 }} scrollToFirstError>
        <section className="card settings-section">
          <h2 className="card-title">Thông tin in trên hóa đơn</h2>
          <div className="grid-2">
            <Form.Item name="name" label="Tên nhà hàng" rules={RULES.name}><Input maxLength={100} /></Form.Item>
            <Form.Item name="phone" label="Số điện thoại" rules={RULES.phone}><Input maxLength={20} /></Form.Item>
            <Form.Item name="address" label="Địa chỉ" rules={RULES.address}><Input maxLength={255} /></Form.Item>
            <Form.Item name="taxCode" label="Mã số thuế" rules={RULES.taxCode}><Input maxLength={14} /></Form.Item>
            <Form.Item name="openHours" label="Giờ mở cửa" rules={RULES.openHours}><Input maxLength={100} placeholder="10:00–22:00 hằng ngày" /></Form.Item>
          </div>
        </section>
        <section className="card settings-section">
          <h2 className="card-title">Tài khoản nhận chuyển khoản (VietQR)</h2>
          <Alert type="warning" showIcon style={{ marginBottom: 16 }} title="Kiểm tra kỹ: khách chuyển tiền vào đúng tài khoản này khi quét mã trên hóa đơn và tại bàn." />
          <div className="grid-3">
            <Form.Item name="bankId" label="Mã ngân hàng" rules={RULES.bankId}><Input maxLength={12} placeholder="MB" /></Form.Item>
            <Form.Item name="bankAccount" label="Số tài khoản" rules={RULES.bankAccount}><Input maxLength={20} inputMode="numeric" /></Form.Item>
            <Form.Item name="accountName" label="Tên chủ tài khoản" rules={RULES.accountName} normalize={(v) => v?.toUpperCase()}><Input maxLength={50} placeholder="NHA HANG CAM" /></Form.Item>
          </div>
        </section>
        <section className="card settings-section">
          <h2 className="card-title">Quy định của nhà hàng</h2>
          <Form.Item name="policies" label="Hiện ở trang chủ cho khách, mỗi dòng một ý" rules={RULES.policies}>
            <Input.TextArea rows={6} maxLength={3000} showCount placeholder={'Giữ bàn 15 phút sau giờ hẹn\nPhòng VIP nhận từ 10 khách\nCó chỗ gửi xe máy miễn phí'} />
          </Form.Item>
        </section>
        <div className="row-gap" style={{ justifyContent: 'flex-end' }}>
          <Button onClick={() => form.setFieldsValue(q.data)}>Hoàn tác</Button>
          <Button type="primary" htmlType="submit" loading={run.pending}>Lưu cài đặt</Button>
        </div>
      </Form>
    </>
  )
}
