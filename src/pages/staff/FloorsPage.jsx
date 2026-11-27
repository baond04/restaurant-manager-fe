import { Button, Form, Input, InputNumber, Select, Switch, Table, Tag } from 'antd'
import { Layers, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { api } from '@/services/api'
import { useCol } from '@/hooks/useApi'
import FormModal, { useCrud } from '@/components/common/FormModal'
import { PageHeader, RowActions, StatusTag, Toolbar } from '@/components/common/ui'
import { SEAT_FILTERS, seatBucket, TABLE_STATUS, toOptions } from '@/constants'
import { matches } from '@/utils/format'
import * as R from '@/utils/rules'

export default function FloorsPage() {
  const { data: floors } = useCol('floors')
  const { data: areas } = useCol('areas')
  const { data: tables } = useCol('tables')
  const floorCrud = useCrud('floors', 'tầng')
  const [floorId, setFloorId] = useState(1)
  const [editFloor, setEditFloor] = useState(null)
  const sortedFloors = [...floors].sort((a, b) => a.level - b.level)
  const floor = sortedFloors.find((f) => f.id === floorId) ?? sortedFloors[0]

  const countFloorTables = (fid) => {
    const areaIds = new Set(areas.filter((a) => a.floorId === fid).map((a) => a.id))
    return tables.filter((t) => areaIds.has(t.areaId)).length
  }

  return (
    <>
      <PageHeader title="Tầng và bàn" extra={<Button icon={<Plus size={16} />} onClick={() => setEditFloor({ level: floors.length + 1, isActive: true })}>Thêm tầng</Button>} />
      <div className="split">
        <nav className="card tree" aria-label="Tầng">
          {sortedFloors.map((f) => (
            <button type="button" key={f.id} className="tree-area" aria-current={f.id === floor?.id} onClick={() => setFloorId(f.id)}>
              <span className="row-gap"><Layers size={16} aria-hidden="true" /><b>{f.name}</b>{!f.isActive && <Tag>Ngừng</Tag>}</span>
              <span className="muted">{countFloorTables(f.id)} bàn</span>
            </button>
          ))}
        </nav>
        <section>
          {floor && (
            <div className="row-gap" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: 16 }}>{floor.name}</h2>
              {!floor.isActive && <Tag>Ngừng dùng</Tag>}
              <div style={{ flex: 1 }} />
              <RowActions onEdit={() => setEditFloor(floor)} onDelete={() => floorCrud.remove(floor.id)} />
            </div>
          )}
          {floor && <FloorTables floor={floor} areas={areas} />}
        </section>
      </div>

      {editFloor && (
        <FormModal title="tầng" value={editFloor} onClose={() => setEditFloor(null)} onSubmit={(v) => floorCrud.save(editFloor, v)}>
          <Form.Item name="name" label="Tên" rules={R.name('Tên tầng', 60)}><Input placeholder="Tầng 4" maxLength={60} /></Form.Item>
          <Form.Item name="level" label="Thứ tự tầng" rules={R.num('Thứ tự tầng', -5, 100)}><InputNumber min={-5} max={100} /></Form.Item>
          <Form.Item name="isActive" label="Đang dùng" valuePropName="checked"><Switch /></Form.Item>
        </FormModal>
      )}
    </>
  )
}

function FloorTables({ floor, areas }) {
  const { data: all } = useCol('tables')
  const crud = useCrud('tables', 'bàn')
  const [q, setQ] = useState('')
  const [seats, setSeats] = useState()
  const [status, setStatus] = useState()
  const [sort, setSort] = useState()
  const [editing, setEditing] = useState(null)
  const [bulk, setBulk] = useState(null)
  const floorAreas = areas.filter((a) => a.floorId === floor.id)
  const floorAreaIds = new Set(floorAreas.map((a) => a.id))
  const filtered = all.filter((t) => floorAreaIds.has(t.areaId) && matches(q, t.code) && (!seats || seatBucket(t.seats) === seats) && (!status || t.status === status))
  const rows = sort
    ? [...filtered].sort((a, b) => (sort === 'code-asc' ? a.code.localeCompare(b.code) : sort === 'code-desc' ? b.code.localeCompare(a.code) : sort === 'seats-asc' ? a.seats - b.seats : b.seats - a.seats))
    : filtered

  const ensureAreaId = async () => {
    if (floorAreas[0]) return floorAreas[0].id
    const created = await api.create('areas', { floorId: floor.id, name: floor.name, type: 'HALL', serviceFeePercent: 0, minSpend: 0, isActive: true })
    return created.id
  }

  return (
    <>
      <Toolbar onReset={() => { setQ(''); setSeats(); setStatus(); setSort() }}>
        <Input allowClear prefix={<Search size={16} />} placeholder="Mã bàn" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select allowClear placeholder="Số chỗ" value={seats} onChange={setSeats} options={SEAT_FILTERS.map(([v, l]) => ({ value: v, label: l }))} />
        <Select allowClear placeholder="Trạng thái" value={status} onChange={setStatus} options={toOptions(TABLE_STATUS)} />
        <Select allowClear placeholder="Sắp xếp" value={sort} onChange={setSort} options={[
          { value: 'code-asc', label: 'Mã bàn A → Z' },
          { value: 'code-desc', label: 'Mã bàn Z → A' },
          { value: 'seats-asc', label: 'Số chỗ ít → nhiều' },
          { value: 'seats-desc', label: 'Số chỗ nhiều → ít' },
        ]} />
        <div style={{ flex: 1 }} />
        <Button onClick={() => setBulk({ prefix: '', from: 1, count: 4, seats: 4 })}>Thêm hàng loạt</Button>
        <Button type="primary" icon={<Plus size={16} />} onClick={() => setEditing({ seats: 4, status: 'AVAILABLE', isActive: true })}>Thêm bàn</Button>
      </Toolbar>
      <Table rowKey="id" dataSource={rows} pagination={false} scroll={{ x: 640, y: 480 }} columns={[
        { title: 'Mã bàn', dataIndex: 'code' },
        { title: 'Số chỗ', dataIndex: 'seats', width: 100, className: 'num' },
        { title: 'Trạng thái', dataIndex: 'status', width: 140, render: (v) => <StatusTag map={TABLE_STATUS} value={v} /> },
        { title: 'Đang dùng', dataIndex: 'isActive', width: 110, render: (v, t) => <Switch size="small" checked={v} aria-label="Đang dùng" onChange={(on) => crud.save(t, { isActive: on, status: on ? 'AVAILABLE' : 'DISABLED' })} disabled={t.status === 'OCCUPIED'} /> },
        { title: '', width: 100, render: (_, t) => <RowActions onEdit={() => setEditing(t)} onDelete={() => crud.remove(t.id)} /> },
      ]} />
      {editing && (
        <FormModal title="bàn" value={editing} onClose={() => setEditing(null)} onSubmit={async (v) => crud.save(editing, { ...v, areaId: editing.areaId ?? await ensureAreaId() })}>
          <div className="grid-2">
            <Form.Item name="code" label="Mã bàn" normalize={(v) => v?.toUpperCase()} rules={[...R.code('mã bàn', /^[A-Za-z0-9-]{1,10}$/, 'Tối đa 10 ký tự: chữ không dấu, số, dấu gạch'),
              { validator: (_, v) => (!v || !all.some((t) => t.id !== editing.id && t.code.toUpperCase() === v.toUpperCase()) ? Promise.resolve() : Promise.reject(new Error('Mã bàn đã tồn tại'))) }]}><Input maxLength={10} placeholder="A01" /></Form.Item>
            <Form.Item name="seats" label="Số chỗ" rules={R.num('Số chỗ', 1, 40)}><InputNumber min={1} max={40} style={{ width: '100%' }} /></Form.Item>
          </div>
        </FormModal>
      )}
      {bulk && (
        <FormModal title="nhiều bàn" value={bulk} onClose={() => setBulk(null)} onSubmit={async (v) => { const areaId = await ensureAreaId(); return crud.run(() => api.bulkAddTables({ ...v, areaId }), `Đã thêm ${v.count} bàn`) }}>
          {(form) => (
            <>
              <div className="grid-2">
                <Form.Item name="prefix" label="Tiền tố" normalize={(v) => v?.toUpperCase()} rules={R.code('tiền tố', /^[A-Za-z0-9-]{1,6}$/, 'Tối đa 6 ký tự không dấu, ví dụ A')}><Input placeholder="A" maxLength={6} /></Form.Item>
                <Form.Item name="from" label="Bắt đầu từ số" rules={R.num('Số bắt đầu', 1, 999)}><InputNumber min={1} max={999} style={{ width: '100%' }} /></Form.Item>
                <Form.Item name="count" label="Số bàn" rules={R.num('Số bàn', 1, 50)}><InputNumber min={1} max={50} style={{ width: '100%' }} /></Form.Item>
                <Form.Item name="seats" label="Số chỗ mỗi bàn" rules={R.num('Số chỗ', 1, 40)}><InputNumber min={1} max={40} style={{ width: '100%' }} /></Form.Item>
              </div>
              <Form.Item noStyle shouldUpdate>
                {() => {
                  const { prefix = '', from = 1, count = 0 } = form.getFieldsValue()
                  return count > 0 && prefix && <p className="muted">Sẽ tạo {prefix}{String(from).padStart(2, '0')} đến {prefix}{String(from + count - 1).padStart(2, '0')}</p>
                }}
              </Form.Item>
            </>
          )}
        </FormModal>
      )}
    </>
  )
}
