import { Button, DatePicker, Dropdown, Input, Select, Table } from 'antd'
import { Ellipsis, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { api } from '@/services/api'
import { byId, useCol, usePaged, useRun } from '@/hooks/useApi'
import { useDebounced } from '@/hooks/useDebounced'
import { dayRange } from '@/utils/range'
import { useStaff } from '@/stores/authStore'
import { LoadMore, PageHeader, RowActions, StatusTag, Toolbar } from '@/components/common/ui'
import { RES_STATUS, toOptions } from '@/constants'
import { dayjs, fmtDateTime } from '@/utils/format'
import ReservationModal from '@/pages/staff/components/ReservationModal'

const NEXT = {
  PENDING: [['CONFIRMED', 'Xác nhận'], ['CANCELLED', 'Từ chối']],
  CONFIRMED: [['SEATED', 'Nhận bàn'], ['NO_SHOW', 'Không đến'], ['CANCELLED', 'Hủy']],
  SEATED: [['COMPLETED', 'Hoàn thành']],
}

export default function ReservationsPage() {
  const { user, can } = useStaff()
  const run = useRun()
  const { data: floors } = useCol('floors')
  const tables = byId(useCol('tables').data)
  const areas = byId(useCol('areas').data)
  const [q, setQ] = useState('')
  const [range, setRange] = useState([dayjs(), dayjs().add(7, 'day')])
  const [status, setStatus] = useState([])
  const [floorId, setFloorId] = useState()
  const [editing, setEditing] = useState(null)

  // Lọc ở máy chủ, sắp tới trước, tải từng trang (phân trang theo con trỏ)
  const page = usePaged('reservations', { ...dayRange(range), status, floorId, q: useDebounced(q.trim()), sort: 'asc' })
  const manage = can('reservation:manage')

  const columns = [
    { title: 'Thời gian', dataIndex: 'time', render: fmtDateTime, width: 150 },
    { title: 'Người đặt', render: (_, r) => <><b>{r.guestName}</b><div className="muted">{r.guestPhone}</div></> },
    { title: 'Khách', dataIndex: 'guestCount', className: 'num', width: 90 },
    { title: 'Bàn', render: (_, r) => r.tableIds.map((id) => tables[id]?.code).join(', ') || <span className="muted">Chưa gán</span> },
    { title: 'Khu vực', render: (_, r) => areas[r.areaId]?.name },
    { title: 'Ghi chú', dataIndex: 'note', ellipsis: true },
    { title: 'Trạng thái', dataIndex: 'status', render: (v) => <StatusTag map={RES_STATUS} value={v} />, width: 130 },
    manage && {
      title: '', width: 110, render: (_, r) => (
        <RowActions onEdit={['PENDING', 'CONFIRMED'].includes(r.status) ? () => setEditing(r) : null} extra={NEXT[r.status] && (
          <Dropdown trigger={['click']} menu={{
            items: NEXT[r.status].map(([k, label]) => ({ key: k, label, danger: ['CANCELLED', 'NO_SHOW'].includes(k) })),
            onClick: ({ key }) => run(() => api.setReservationStatus(r.id, key, { openedBy: user.id }), RES_STATUS[key][0]),
          }}>
            <Button type="text" size="small" aria-label="Đổi trạng thái" icon={<Ellipsis size={16} />} />
          </Dropdown>
        )} />
      ),
    },
  ].filter(Boolean)

  return (
    <>
      <PageHeader title="Đặt bàn" extra={manage && <Button type="primary" icon={<Plus size={16} />} onClick={() => setEditing({})}>Thêm đặt bàn</Button>} />
      <Toolbar onReset={() => { setQ(''); setStatus([]); setFloorId(); setRange([dayjs(), dayjs().add(7, 'day')]) }}>
        <Input allowClear prefix={<Search size={16} />} placeholder="Tên, số điện thoại" value={q} onChange={(e) => setQ(e.target.value)} />
        <DatePicker.RangePicker value={range} onChange={setRange} format="DD/MM/YYYY" presets={[
          { label: 'Hôm nay', value: [dayjs(), dayjs()] }, { label: '7 ngày tới', value: [dayjs(), dayjs().add(7, 'day')] }, { label: '7 ngày qua', value: [dayjs().subtract(7, 'day'), dayjs()] },
        ]} />
        <Select mode="multiple" allowClear placeholder="Trạng thái" value={status} onChange={setStatus} options={toOptions(RES_STATUS)} style={{ minWidth: 200 }} />
        <Select allowClear placeholder="Tầng" value={floorId} onChange={setFloorId} options={floors.map((f) => ({ value: f.id, label: f.name }))} />
      </Toolbar>
      <Table rowKey="id" loading={page.isLoading} columns={columns} dataSource={page.rows} pagination={false} scroll={{ x: 900 }} />
      <LoadMore page={page} unit="lượt đặt" />
      {editing && <ReservationModal value={editing} onClose={() => setEditing(null)} />}
    </>
  )
}
