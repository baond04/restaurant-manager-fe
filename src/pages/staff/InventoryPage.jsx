import { Alert, AutoComplete, Button, DatePicker, Form, Input, InputNumber, Popconfirm, Select, Table, Tabs } from 'antd'
import { ClipboardCheck, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { api } from '@/services/api'
import { byId, useCol, usePaged, useRun } from '@/hooks/useApi'
import { dayRange } from '@/utils/range'
import { useStaff } from '@/stores/authStore'
import FormModal, { useCrud } from '@/components/common/FormModal'
import { LoadMore, PageHeader, RowActions, StatusTag, Toolbar } from '@/components/common/ui'
import { TX_TYPE, toOptions } from '@/constants'
import { dayjs, fmtDateTime, matches, money } from '@/utils/format'
import * as R from '@/utils/rules'

export default function InventoryPage() {
  const { can } = useStaff()
  return (
    <>
      <PageHeader title="Kho nguyên liệu" />
      <Tabs destroyOnHidden items={[
        { key: 'ing', label: 'Nguyên liệu', children: <IngredientsTab /> },
        { key: 'tx', label: 'Phiếu nhập, xuất', children: <TxTab /> },
        can('inventory:write') && { key: 'count', label: 'Kiểm kê', children: <StocktakeTab /> },
      ].filter(Boolean)} />
    </>
  )
}

/** Kiểm kê: nhập số đếm thực tế; dòng lệch sổ sách thành phiếu điều chỉnh (máy chủ tính lại chênh lệch theo tồn lúc lưu). */
function StocktakeTab() {
  const run = useRun()
  const { data, isLoading } = useCol('ingredients')
  const [counts, setCounts] = useState({})
  const [note, setNote] = useState('')
  const [q, setQ] = useState('')
  const [result, setResult] = useState(null)
  const rows = data.filter((g) => matches(q, g.name)).sort((a, b) => a.name.localeCompare(b.name))
  const entered = Object.entries(counts).filter(([, v]) => v != null)
  const diffs = entered.map(([id, v]) => { const g = data.find((x) => x.id === +id); return g ? { g, d: v - g.stock } : null }).filter((x) => x && x.d !== 0)
  const value = diffs.reduce((s, { g, d }) => s + d * g.cost, 0)
  const save = () => run(() => api.stocktake(entered.map(([id, v]) => ({ ingredientId: +id, counted: v })), note.trim()), 'Đã lưu kiểm kê')
    .then((r) => { setResult(r); setCounts({}); setNote('') }, () => {})

  return (
    <>
      {result && <Alert type="success" showIcon closable onClose={() => setResult(null)} style={{ marginBottom: 12 }}
        title={`Đã kiểm ${result.checked} nguyên liệu, điều chỉnh ${result.adjusted} dòng, chênh lệch ${money(result.valueDiff)}`} />}
      <Toolbar>
        <Input allowClear prefix={<Search size={16} />} placeholder="Tìm nguyên liệu" value={q} onChange={(e) => setQ(e.target.value)} />
        <Input placeholder="Ghi chú đợt kiểm kê (ví dụ: cuối ngày 25/11)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} style={{ width: 320 }} />
        <div style={{ flex: 1 }} />
        <span className="muted">{entered.length} đã đếm · {diffs.length} lệch · {money(value)}</span>
        <Popconfirm title={`Lưu kiểm kê? ${diffs.length} nguyên liệu lệch sẽ được điều chỉnh về số đếm.`} okText="Lưu" cancelText="Không" onConfirm={save} disabled={!entered.length}>
          <Button type="primary" icon={<ClipboardCheck size={16} />} disabled={!entered.length} loading={run.pending}>Lưu kiểm kê</Button>
        </Popconfirm>
      </Toolbar>
      <Table rowKey="id" loading={isLoading} dataSource={rows} pagination={false} scroll={{ x: 640, y: 520 }} size="middle" columns={[
        { title: 'Nguyên liệu', dataIndex: 'name' },
        { title: 'Tồn sổ sách', className: 'num', render: (_, g) => `${g.stock} ${g.unit}` },
        { title: 'Đếm thực tế', width: 170, render: (_, g) => (
          <InputNumber min={0} max={1_000_000} step={0.1} value={counts[g.id]} placeholder="Chưa đếm" style={{ width: '100%' }} suffix={g.unit}
            onChange={(v) => setCounts((c) => ({ ...c, [g.id]: v }))} aria-label={`Số đếm ${g.name}`} />
        ) },
        { title: 'Chênh lệch', className: 'num', render: (_, g) => {
          if (counts[g.id] == null) return <span className="muted">—</span>
          const d = +(counts[g.id] - g.stock).toFixed(3)
          return <b style={{ color: d < 0 ? '#b91c1c' : d > 0 ? '#15803d' : undefined }}>{d > 0 ? '+' : ''}{d} {g.unit} · {money(d * g.cost)}</b>
        } },
      ]} />
    </>
  )
}

function IngredientsTab() {
  const { can } = useStaff()
  const write = can('inventory:write')
  const { data, isLoading } = useCol('ingredients')
  const crud = useCrud('ingredients', 'nguyên liệu')
  const [q, setQ] = useState('')
  const [low, setLow] = useState()
  const [unit, setUnit] = useState()
  const [sort, setSort] = useState()
  const [editing, setEditing] = useState(null)
  const units = [...new Set(data.map((g) => g.unit))]
  const filtered = data.filter((g) => matches(q, g.name) && (low === undefined || (g.stock < g.minStock) === low) && (!unit || g.unit === unit))
  const rows = sort
    ? [...filtered].sort((a, b) => (
      sort === 'name-asc' ? a.name.localeCompare(b.name)
        : sort === 'name-desc' ? b.name.localeCompare(a.name)
          : sort === 'stock-asc' ? a.stock / (a.minStock || 1) - b.stock / (b.minStock || 1)
            : sort === 'stock-desc' ? b.stock / (b.minStock || 1) - a.stock / (a.minStock || 1)
              : sort === 'val-asc' ? a.stock * a.cost - b.stock * b.cost
                : b.stock * b.cost - a.stock * a.cost
    ))
    : filtered
  return (
    <>
      <Toolbar onReset={() => { setQ(''); setLow(); setUnit(); setSort() }}>
        <Input allowClear prefix={<Search size={16} />} placeholder="Tìm nguyên liệu" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select allowClear placeholder="Mức tồn" value={low} onChange={setLow} options={[{ value: true, label: 'Dưới mức tối thiểu' }, { value: false, label: 'Đủ' }]} />
        <Select allowClear placeholder="Đơn vị" value={unit} onChange={setUnit} options={units.map((u) => ({ value: u, label: u }))} />
        <Select allowClear placeholder="Sắp xếp" value={sort} onChange={setSort} options={[
          { value: 'name-asc', label: 'Tên A → Z' },
          { value: 'name-desc', label: 'Tên Z → A' },
          { value: 'stock-asc', label: 'Tồn thấp → cao' },
          { value: 'stock-desc', label: 'Tồn cao → thấp' },
          { value: 'val-asc', label: 'Giá trị tồn tăng' },
          { value: 'val-desc', label: 'Giá trị tồn giảm' },
        ]} />
        <div style={{ flex: 1 }} />
        {write && <Button type="primary" icon={<Plus size={16} />} onClick={() => setEditing({ stock: 0, minStock: 1 })}>Thêm nguyên liệu</Button>}
      </Toolbar>
      <Table rowKey="id" loading={isLoading} dataSource={rows} pagination={false} scroll={{ x: 760, y: 480 }} columns={[
        { title: 'Tên', dataIndex: 'name' },
        { title: 'Đơn vị', dataIndex: 'unit', width: 90 },
        { title: 'Tồn', dataIndex: 'stock', width: 120, className: 'num', render: (v, g) => <span className={v < g.minStock ? 'text-bad' : ''}>{v}{v < g.minStock && ' (thiếu)'}</span> },
        { title: 'Tối thiểu', dataIndex: 'minStock', width: 100, className: 'num' },
        { title: 'Giá nhập', dataIndex: 'cost', width: 120, className: 'num', render: money },
        { title: 'Giá trị tồn', width: 130, className: 'num', render: (_, g) => money(g.stock * g.cost) },
        write && { title: '', width: 90, render: (_, g) => <RowActions onEdit={() => setEditing(g)} onDelete={() => crud.remove(g.id)} /> },
      ].filter(Boolean)} />
      {editing && (
        <FormModal title="nguyên liệu" value={editing} onClose={() => setEditing(null)} onSubmit={(v) => crud.save(editing, v)}>
          <div className="grid-2">
            <Form.Item name="name" label="Tên" rules={[...R.name('Tên nguyên liệu', 80), { validator: (_, v) => (!v || !data.some((g) => g.id !== editing.id && g.name.trim().toLowerCase() === v.trim().toLowerCase()) ? Promise.resolve() : Promise.reject(new Error('Đã có nguyên liệu cùng tên'))) }]}><Input maxLength={80} /></Form.Item>
            <Form.Item name="unit" label="Đơn vị" rules={R.name('Đơn vị', 20)}><AutoComplete options={units.map((u) => ({ value: u }))} placeholder="kg, lít, chai" maxLength={20} /></Form.Item>
            {!editing.id && <Form.Item name="stock" label="Tồn ban đầu" extra="Ghi thành phiếu nhập tồn đầu kỳ" rules={R.num('Tồn ban đầu', 0, 1_000_000, false)}><InputNumber min={0} max={1_000_000} style={{ width: '100%' }} /></Form.Item>}
            <Form.Item name="minStock" label="Mức tối thiểu" extra="Dưới mức này sẽ báo thiếu" rules={R.num('Mức tối thiểu', 0, 1_000_000)}><InputNumber min={0} max={1_000_000} style={{ width: '100%' }} /></Form.Item>
            <Form.Item name="cost" label="Giá nhập mỗi đơn vị" rules={R.num('Giá nhập', 0, 100_000_000)}><InputNumber min={0} step={1000} {...R.moneyInput} /></Form.Item>
          </div>
        </FormModal>
      )}
    </>
  )
}

function TxTab() {
  const { user, can } = useStaff()
  const { data: ings } = useCol('ingredients')
  const ingMap = byId(ings)
  const users = byId(useCol('users').data)
  const crud = useCrud('inventoryTx', 'phiếu')
  const [range, setRange] = useState([dayjs().subtract(29, 'day'), dayjs()])
  const [type, setType] = useState()
  const [ing, setIng] = useState()
  const [adding, setAdding] = useState(null)
  // Lọc ở máy chủ, mới nhất trước, tải từng trang (phân trang theo con trỏ)
  const page = usePaged('inventoryTx', { ...dayRange(range), type, ingredientId: ing })
  return (
    <>
      <Toolbar onReset={() => { setType(); setIng(); setRange([dayjs().subtract(29, 'day'), dayjs()]) }}>
        <DatePicker.RangePicker value={range} onChange={setRange} format="DD/MM/YYYY" allowClear={false} />
        <Select allowClear placeholder="Loại phiếu" value={type} onChange={setType} options={toOptions(TX_TYPE)} />
        <Select allowClear showSearch={{ optionFilterProp: 'label' }} placeholder="Nguyên liệu" value={ing} onChange={setIng} options={ings.map((g) => ({ value: g.id, label: g.name }))} />
        <div style={{ flex: 1 }} />
        {can('inventory:write') && <Button type="primary" icon={<Plus size={16} />} onClick={() => setAdding({ type: 'IMPORT' })}>Tạo phiếu</Button>}
      </Toolbar>
      <Table rowKey="id" loading={page.isLoading} dataSource={page.rows} pagination={false} scroll={{ x: 760 }} columns={[
        { title: 'Thời gian', dataIndex: 'createdAt', render: fmtDateTime },
        { title: 'Loại', dataIndex: 'type', render: (v) => <StatusTag map={TX_TYPE} value={v} /> },
        { title: 'Nguyên liệu', render: (_, t) => ingMap[t.ingredientId]?.name },
        { title: 'Số lượng', className: 'num', render: (_, t) => `${t.type === 'IMPORT' || (t.type === 'ADJUST' && t.qty > 0) ? '+' : t.type === 'ADJUST' ? '' : '-'}${t.qty} ${ingMap[t.ingredientId]?.unit ?? ''}` },
        { title: 'Thành tiền', className: 'num', render: (_, t) => money(Math.abs(t.qty) * t.unitCost) },
        { title: 'Ghi chú', dataIndex: 'note' },
        { title: 'Người lập', render: (_, t) => users[t.employeeId]?.fullName ?? 'Hệ thống' },
      ]} />
      <LoadMore page={page} unit="phiếu" />
      {adding && (
        <FormModal title="phiếu kho" value={adding} onClose={() => setAdding(null)}
          onSubmit={(v) => crud.save(null, { ...v, unitCost: ingMap[v.ingredientId].cost, employeeId: user.id }, true)}>
          <Form.Item name="type" label="Loại" rules={[{ required: true }]}><Select options={toOptions(TX_TYPE).filter((o) => o.value !== 'CONSUME')} /></Form.Item>
          <Form.Item name="ingredientId" label="Nguyên liệu" rules={[{ required: true, message: 'Chọn nguyên liệu' }]}>
            <Select showSearch={{ optionFilterProp: 'label' }} options={ings.map((g) => ({ value: g.id, label: `${g.name} (tồn ${g.stock} ${g.unit})` }))} />
          </Form.Item>
          <Form.Item name="qty" label="Số lượng (điều chỉnh: số âm để giảm)" dependencies={['type', 'ingredientId']} rules={[{ required: true, message: 'Nhập số lượng' }, ({ getFieldValue }) => ({ validator: (_, v) => {
            if (v == null) return Promise.resolve()
            const t = getFieldValue('type'), g = ingMap[getFieldValue('ingredientId')]
            if (v === 0) return Promise.reject(new Error('Số lượng phải khác 0'))
            if (t !== 'ADJUST' && v < 0) return Promise.reject(new Error('Số lượng phải lớn hơn 0'))
            if (Math.abs(v) > 1_000_000) return Promise.reject(new Error('Số lượng quá lớn'))
            if (g && (t === 'EXPORT' ? -v : t === 'ADJUST' ? v : 0) + g.stock < 0) return Promise.reject(new Error(`Tồn hiện có ${g.stock} ${g.unit}, không xuất quá số này`))
            return Promise.resolve()
          } })]}><InputNumber style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="note" label="Ghi chú" dependencies={['type']} rules={[...R.text(255), ({ getFieldValue }) => ({ validator: (_, v) => (getFieldValue('type') !== 'IMPORT' && !v?.trim() ? Promise.reject(new Error('Ghi lý do xuất hoặc điều chỉnh')) : Promise.resolve()) })]}>
            <Input maxLength={255} placeholder="Nhà cung cấp, lý do xuất, kiểm kê" />
          </Form.Item>
        </FormModal>
      )}
    </>
  )
}
