import { Form, Modal } from 'antd'
import { useState } from 'react'
import { api } from '@/services/api'
import { useRun } from '@/hooks/useApi'
import { trimAll } from '@/utils/rules'

/**
 * Modal thêm/sửa dùng chung. value = {} là thêm mới, có id là sửa.
 * Bỏ khoảng trắng đầu cuối trước khi gửi; khóa nút Lưu khi đang gửi (bấm hai lần không tạo hai bản ghi).
 * Lỗi máy chủ đã báo bằng toast (useRun) nên modal giữ nguyên để sửa tiếp.
 */
export default function FormModal({ value, title, onClose, onSubmit, children, width = 560, okText = 'Lưu' }) {
  const [form] = Form.useForm()
  const [saving, setSaving] = useState(false)
  const isNew = !value?.id
  const finish = (v) => {
    setSaving(true)
    Promise.resolve(onSubmit(trimAll(v), isNew)).then(onClose, () => {}).finally(() => setSaving(false))
  }
  return (
    <Modal open title={`${isNew ? 'Thêm' : 'Sửa'} ${title}`} width={width} okText={okText} cancelText="Hủy" onCancel={onClose} onOk={form.submit}
      confirmLoading={saving} destroyOnHidden maskClosable={false}>
      <Form form={form} layout="vertical" requiredMark="optional" initialValues={value} onFinish={finish} scrollToFirstError>
        {typeof children === 'function' ? children(form) : children}
      </Form>
    </Modal>
  )
}

/** Lưu và xóa một bảng, có thông báo. */
export function useCrud(col, label) {
  const run = useRun()
  return {
    save: (value, data, isNew = !value?.id) => run(() => (isNew ? api.create(col, data) : api.update(col, value.id, data)), isNew ? `Đã thêm ${label}` : 'Đã lưu'),
    remove: (id) => run(() => api.remove(col, id), `Đã xóa ${label}`),
    run,
  }
}
