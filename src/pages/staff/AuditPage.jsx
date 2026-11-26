import { DatePicker, Input, Select, Table, Tag } from 'antd'
import { Search } from 'lucide-react'
import { useState } from 'react'
import { useCol, usePaged } from '@/hooks/useApi'
import { useDebounced } from '@/hooks/useDebounced'
import { LoadMore, PageHeader, Toolbar } from '@/components/common/ui'
import { dayjs, fmtDateTime } from '@/utils/format'
import { dayRange } from '@/utils/range'

const ACTIONS = {
  VOID: ['Hủy hóa đơn', 'red'], CANCEL_ITEM: ['Hủy món', 'orange'], CHANGE_PRICE: ['Đổi giá', 'gold'], SOLD_OUT: ['Báo hết món', 'default'], AVAILABLE: ['Mở bán lại', 'default'],
  EXPORT: ['Xuất kho', 'orange'], ADJUST: ['Điều chỉnh kho', 'gold'], CREATE: ['Thêm', 'green'], UPDATE: ['Sửa', 'blue'], DELETE: ['Xóa', 'red'],
  LOCK: ['Khóa tài khoản', 'red'], UNLOCK: ['Mở khóa', 'green'], RESET_PASSWORD: ['Đặt lại mật khẩu', 'purple'], CHANGE_ROLE: ['Đổi vai trò', 'purple'],
  CHANGE_PERMISSIONS: ['Đổi quyền', 'purple'], STOCKTAKE: ['Kiểm kê', 'cyan'], CANCEL: ['Hủy đặt bàn', 'orange'], NO_SHOW: ['Khách không đến', 'default'],
}
const ENTITIES = { bill: 'Hóa đơn', order: 'Đơn', item: 'Món', ingredient: 'Kho', user: 'Tài khoản', role: 'Vai trò', voucher: 'Voucher', reservation: 'Đặt bàn', settings: 'Cài đặt' }

/** Nhật ký thao tác nhạy cảm: ai làm gì, lúc nào. Chỉ đọc; lọc ở máy chủ, mới nhất trước, phân trang theo con trỏ. */
export default function AuditPage() {
  const { data: users } = useCol('users')
  const [q, setQ] = useState('')
  const [action, setAction] = useState()
  const [entity, setEntity] = useState()
  const [userId, setUserId] = useState()
  const [range, setRange] = useState([dayjs().subtract(6, 'day'), dayjs()])
  const page = usePaged('auditLogs', { q: useDebounced(q.trim()), action, entity, userId, ...dayRange(range) }, { limit: 30 })

  return (
    <>
      <PageHeader title="Nhật ký thao tác" />
      <Toolbar onReset={() => { setQ(''); setAction(); setEntity(); setUserId(); setRange([dayjs().subtract(6, 'day'), dayjs()]) }}>
        <Input allowClear prefix={<Search size={16} />} placeholder="Nội dung, người làm" value={q} onChange={(e) => setQ(e.target.value)} />
        <DatePicker.RangePicker value={range} onChange={(v) => v && setRange(v)} format="DD/MM/YYYY" allowClear={false} disabledDate={(d) => d.isAfter(dayjs(), 'day')} />
        <Select allowClear placeholder="Thao tác" value={action} onChange={setAction} style={{ minWidth: 170 }} options={Object.entries(ACTIONS).map(([value, [label]]) => ({ value, label }))} />
        <Select allowClear placeholder="Đối tượng" value={entity} onChange={setEntity} options={Object.entries(ENTITIES).map(([value, label]) => ({ value, label }))} />
        <Select allowClear showSearch={{ optionFilterProp: 'label' }} placeholder="Người làm" value={userId} onChange={setUserId} style={{ minWidth: 180 }}
          options={users.map((u) => ({ value: u.id, label: u.fullName }))} />
      </Toolbar>
      <Table rowKey="id" loading={page.isLoading} dataSource={page.rows} pagination={false} scroll={{ x: 800 }} locale={{ emptyText: 'Không có thao tác trong khoảng này' }} columns={[
        { title: 'Thời gian', dataIndex: 'createdAt', render: fmtDateTime, width: 150 },
        { title: 'Người làm', dataIndex: 'userName', render: (v) => v ?? <span className="muted">Hệ thống</span>, width: 170 },
        { title: 'Thao tác', dataIndex: 'action', width: 160, render: (v) => <Tag color={ACTIONS[v]?.[1]}>{ACTIONS[v]?.[0] ?? v}</Tag> },
        { title: 'Đối tượng', dataIndex: 'entity', width: 110, render: (v) => ENTITIES[v] ?? v },
        { title: 'Chi tiết', dataIndex: 'detail' },
      ]} />
      <LoadMore page={page} unit="dòng" />
    </>
  )
}
