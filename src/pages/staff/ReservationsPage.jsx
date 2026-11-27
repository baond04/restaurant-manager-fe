import { Button, DatePicker, Dropdown, Form, Input, InputNumber, Modal, Select, Table } from 'antd'
import { Ellipsis, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { api } from '@/services/api'
import { byId, useApiQuery, useCol, usePaged, useRun } from '@/hooks/useApi'
import { useDebounced } from '@/hooks/useDebounced'
import { dayRange } from '@/utils/range'
import { useStaff } from '@/stores/authStore'
import TablePicker, { TimeSelect } from '@/components/common/TablePicker'
import { LoadMore, PageHeader, RowActions, StatusTag, Toolbar } from '@/components/common/ui'
import { RES_STATUS, toOptions } from '@/constants'
import { atSlot, busyWindow, tableConflict } from '@/utils/booking'
import { dayjs, fmtDateTime } from '@/utils/format'
import * as R from '@/utils/rules'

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
      {editing && <ReservationForm value={editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function ReservationForm({ value, onClose }) {
  const run = useRun()
  const { data: floors } = useCol('floors')
  const { data: areas } = useCol('areas')
  const { data: tables } = useCol('tables')
  const [form] = Form.useForm()
  const [search, setSearch] = useState('')
  const customers = usePaged('customers', { q: useDebounced(search.trim()) }, { limit: 10 })
  const isNew = !value.id
  const init = isNew
    ? { date: dayjs(), slot: undefined, guestCount: 2, tableIds: [], status: 'CONFIRMED' }
    : { ...value, date: dayjs(value.time), slot: dayjs(value.time).format('HH:mm') }
  const date = Form.useWatch('date', form) ?? init.date
  const slot = Form.useWatch('slot', form)
  const guests = Form.useWatch('guestCount', form) ?? init.guestCount
  const picked = Form.useWatch('tableIds', form) ?? init.tableIds
  const tmap = byId(tables)
  const seats = picked.reduce((s, id) => s + (tmap[id]?.seats || 0), 0)
  // Lượt đặt quanh ngày đã chọn (±3 giờ) để biết bàn nào trùng giờ; một ngày không quá 100 lượt
  const around = { from: dayjs(date).startOf('day').subtract(3, 'hour'), to: dayjs(date).endOf('day').add(3, 'hour'), sort: 'asc', limit: 100 }
  const reservations = useApiQuery({ queryKey: ['db', 'reservations', 'around', around.from.toISOString()], queryFn: () => api.page('reservations', around) }).data?.items ?? []
  const customerOptions = customers.rows.map((u) => ({ value: u.id, label: `${u.fullName} · ${u.phone}`, u }))
  if (value.customerId && !customerOptions.some((o) => o.value === value.customerId)) customerOptions.unshift({ value: value.customerId, label: `${value.guestName} · ${value.guestPhone}` })

  const submit = (v) => {
    const time = atSlot(v.date, v.slot).toISOString()
    const body = { guestName: v.guestName.trim(), guestPhone: v.guestPhone.trim(), customerId: v.customerId ?? null, guestCount: v.guestCount, time, tableIds: v.tableIds, areaId: tmap[v.tableIds[0]]?.areaId ?? null, note: v.note || '' }
    run(() => (isNew ? api.create('reservations', { ...body, status: 'CONFIRMED' }) : api.update('reservations', value.id, body)), isNew ? 'Đã thêm đặt bàn' : 'Đã lưu').then(onClose, () => {})
  }

  return (
    <Modal open title={isNew ? 'Thêm đặt bàn' : 'Sửa đặt bàn'} width={760} okText="Lưu" cancelText="Hủy" onCancel={onClose} onOk={form.submit} confirmLoading={run.pending} destroyOnHidden>
      <Form form={form} layout="vertical" initialValues={init} onFinish={submit} requiredMark={false}>
        <div className="grid-3">
          <Form.Item name="customerId" label="Khách có tài khoản">
            <Select allowClear showSearch filterOption={false} onSearch={setSearch} placeholder="Gõ tên hoặc số điện thoại" options={customerOptions} loading={customers.isLoading}
              notFoundContent={search ? 'Không tìm thấy khách' : null}
              onChange={(id, opt) => { if (opt?.u) form.setFieldsValue({ guestName: opt.u.fullName, guestPhone: opt.u.phone }) }} />
          </Form.Item>
          <Form.Item name="guestName" label="Tên khách" rules={R.name('Tên khách', 100)}><Input maxLength={100} /></Form.Item>
          <Form.Item name="guestPhone" label="Số điện thoại" rules={R.phone()}><Input inputMode="tel" maxLength={10} /></Form.Item>
          <Form.Item name="date" label="Ngày" rules={[{ required: true }]}><DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} disabledDate={(d) => d.isBefore(dayjs(), 'day')} onChange={() => form.setFieldsValue({ slot: undefined, tableIds: [] })} /></Form.Item>
          <Form.Item name="slot" label="Giờ đến" rules={[{ required: true, message: 'Chọn giờ' }]}>
            <TimeSelect isPast={(s) => !!date && atSlot(date, s).isBefore(dayjs().subtract(15, 'minute'))} onChange={() => form.setFieldsValue({ tableIds: [] })} />
          </Form.Item>
          <Form.Item name="guestCount" label="Số khách" rules={R.num('Số khách', 2, 12)}><InputNumber min={2} max={12} precision={0} style={{ width: '100%' }} /></Form.Item>
        </div>
        <Form.Item name="tableIds" label={`Bàn (đã chọn ${seats}/${guests} chỗ)`} rules={[{ required: true, type: 'array', min: 1, message: 'Chọn ít nhất một bàn' }, { validator: () => (seats >= guests ? Promise.resolve() : Promise.reject(new Error('Chưa đủ chỗ cho số khách'))) }]}>
          {slot ? (
            <TablePicker multiple needSeats={guests} floors={floors} areas={areas} tables={tables}
              disabledReason={(t) => { const c = tableConflict(reservations, t.id, atSlot(date, slot), value.id); return c ? `Bận ${busyWindow(c.time)}` : null }} />
          ) : <span className="muted">Chọn giờ đến để xem bàn còn trống</span>}
        </Form.Item>
        <Form.Item name="note" label="Ghi chú"><Input.TextArea rows={2} maxLength={255} showCount /></Form.Item>
      </Form>
    </Modal>
  )
}
