import { Button, Form, Input, InputNumber, Select, Space, Switch, Table, Tabs, Tag } from 'antd'
import { Plus, Search, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { byId, useCol } from '@/hooks/useApi'
import { useStaff } from '@/stores/authStore'
import FormModal, { useCrud } from '@/components/common/FormModal'
import ImageInput from '@/components/common/ImageInput'
import { ItemThumb, PageHeader, RowActions, Toolbar } from '@/components/common/ui'
import { TAG_TYPE, toOptions } from '@/constants'
import { matches, money } from '@/utils/format'
import * as R from '@/utils/rules'

const PRICE_RANGES = [[0, 50000, 'Dưới 50.000đ'], [50000, 100000, '50.000–100.000đ'], [100000, 200000, '100.000–200.000đ'], [200000, Infinity, 'Trên 200.000đ']]
const SORT_OPTIONS = [
  { value: 'name-asc', label: 'Tên A → Z' },
  { value: 'name-desc', label: 'Tên Z → A' },
  { value: 'price-asc', label: 'Giá tăng dần' },
  { value: 'price-desc', label: 'Giá giảm dần' },
]

export default function MenuPage() {
  const [tab, setTab] = useState('items')
  return (
    <>
      <PageHeader title="Thực đơn" />
      <Tabs activeKey={tab} onChange={setTab} destroyOnHidden items={[
        { key: 'items', label: 'Món ăn', children: <ItemsTab /> },
        { key: 'cats', label: 'Danh mục', children: <CategoriesTab /> },
        { key: 'tags', label: 'Tag', children: <TagsTab /> },
      ]} />
    </>
  )
}

function ItemsTab() {
  const { can } = useStaff()
  const write = can('menu:write')
  const { data: items, isLoading } = useCol('items')
  const { data: cats } = useCol('categories')
  const { data: tags } = useCol('tags')
  const { data: ingredients } = useCol('ingredients')
  const catMap = byId(cats), tagMap = byId(tags)
  const crud = useCrud('items', 'món')
  const [f, setF] = useState({ q: '', cats: [], tag: undefined, avail: undefined, price: undefined, sort: undefined })
  const set = (p) => setF((x) => ({ ...x, ...p }))
  const [editing, setEditing] = useState(null)

  const filtered = items.filter((i) => matches(f.q, i.name) && (!f.cats.length || f.cats.includes(i.categoryId)) && (!f.tag || i.tagIds.includes(f.tag))
    && (f.avail === undefined || i.isAvailable === f.avail) && (f.price === undefined || (i.price >= PRICE_RANGES[f.price][0] && i.price < PRICE_RANGES[f.price][1])))
  const data = f.sort
    ? [...filtered].sort((a, b) => (f.sort === 'name-asc' ? a.name.localeCompare(b.name) : f.sort === 'name-desc' ? b.name.localeCompare(a.name) : f.sort === 'price-asc' ? a.price - b.price : b.price - a.price))
    : filtered

  return (
    <>
      <Toolbar onReset={() => setF({ q: '', cats: [], tag: undefined, avail: undefined, price: undefined, sort: undefined })}>
        <Input allowClear prefix={<Search size={16} />} placeholder="Tìm món" value={f.q} onChange={(e) => set({ q: e.target.value })} />
        <Select mode="multiple" allowClear placeholder="Danh mục" value={f.cats} onChange={(v) => set({ cats: v })} options={cats.map((c) => ({ value: c.id, label: c.name }))} style={{ minWidth: 200 }} />
        <Select allowClear showSearch={{ optionFilterProp: 'label' }} placeholder="Tag" value={f.tag} onChange={(v) => set({ tag: v })} options={tags.map((t) => ({ value: t.id, label: t.name }))} />
        <Select allowClear placeholder="Giá" value={f.price} onChange={(v) => set({ price: v })} options={PRICE_RANGES.map(([, , l], i) => ({ value: i, label: l }))} />
        <Select allowClear placeholder="Tình trạng" value={f.avail} onChange={(v) => set({ avail: v })} options={[{ value: true, label: 'Còn món' }, { value: false, label: 'Hết món' }]} />
        <Select allowClear placeholder="Sắp xếp" value={f.sort} onChange={(v) => set({ sort: v })} options={SORT_OPTIONS} />
        <div style={{ flex: 1 }} />
        {write && <Button type="primary" icon={<Plus size={16} />} onClick={() => setEditing({ isAvailable: true, tagIds: [], recipe: [], prepMinutes: 10 })}>Thêm món</Button>}
      </Toolbar>
      <Table className="fixed-row-table" tableLayout="fixed" rowKey="id" loading={isLoading} dataSource={data} scroll={{ x: 960, y: 480 }} pagination={false} columns={[
        { title: 'Món', width: 240, ellipsis: true, render: (_, i) => <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}><ItemThumb item={i} size={40} /><b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.name}</b></div> },
        { title: 'Danh mục', width: 140, ellipsis: true, render: (_, i) => catMap[i.categoryId]?.name },
        { title: 'Giá', width: 110, dataIndex: 'price', className: 'num', render: money },
        { title: 'Tag', width: 240, render: (_, i) => <div style={{ display: 'flex', gap: 4, flexWrap: 'nowrap', overflow: 'hidden' }}>{i.tagIds.map((t) => <Tag key={t}>{tagMap[t]?.name}</Tag>)}</div> },
        { title: 'Thời gian làm', width: 120, dataIndex: 'prepMinutes', className: 'num', render: (v) => `${v} phút` },
        { title: 'Còn món', width: 90, dataIndex: 'isAvailable', render: (v, i) => <Switch size="small" checked={v} disabled={!write} onChange={(on) => crud.save(i, { isAvailable: on })} aria-label="Còn món" /> },
        write && { title: '', width: 90, render: (_, i) => <RowActions onEdit={() => setEditing(i)} onDelete={() => crud.remove(i.id)} deleteTitle={`Xóa ${i.name}? Hóa đơn cũ vẫn giữ món này.`} /> },
      ].filter(Boolean)} />

      {editing && (
        <FormModal title="món" value={editing} width={720} onClose={() => setEditing(null)} onSubmit={(v) => crud.save(editing, { ...v, recipe: v.recipe || [] })}>
          <div className="grid-2">
            <Form.Item name="name" label="Tên món" rules={[...R.name('Tên món', 120), { validator: (_, v) => (!v || !items.some((i) => i.id !== editing.id && i.name.trim().toLowerCase() === v.trim().toLowerCase()) ? Promise.resolve() : Promise.reject(new Error('Đã có món cùng tên'))) }]}><Input maxLength={120} /></Form.Item>
            <Form.Item name="categoryId" label="Danh mục" rules={[{ required: true, message: 'Chọn danh mục' }]}><Select options={cats.map((c) => ({ value: c.id, label: c.name }))} /></Form.Item>
            <Form.Item name="price" label="Giá" rules={R.num('Giá', 1000, 100_000_000)}><InputNumber min={1000} step={5000} {...R.moneyInput} /></Form.Item>
            <Form.Item name="prepMinutes" label="Thời gian làm" rules={R.num('Thời gian làm', 1, 240)}><InputNumber min={1} max={240} style={{ width: '100%' }} suffix="phút" /></Form.Item>
          </div>
          <Form.Item name="tagIds" label="Tag"><Select mode="multiple" options={tags.map((t) => ({ value: t.id, label: t.name }))} /></Form.Item>
          <Form.Item name="description" label="Mô tả" rules={R.text(500)}><Input.TextArea rows={2} maxLength={500} showCount /></Form.Item>
          <Form.Item name="image" label="Ảnh món"><ImageInput /></Form.Item>
          <Form.Item label="Công thức (bắt buộc: gọi món là trừ kho theo đây)" required>
            <Form.List name="recipe" rules={[{ validator: (_, v) => (!v?.length ? Promise.reject(new Error('Món cần ít nhất một nguyên liệu'))
              : new Set(v.map((l) => l?.ingredientId)).size < v.length ? Promise.reject(new Error('Một nguyên liệu chỉ ghi một dòng')) : Promise.resolve()) }]}>
              {(fields, { add, remove }, { errors }) => (
                <>
                  {fields.map(({ key, name }) => (
                    <Space key={key} align="baseline" style={{ display: 'flex' }}>
                      <Form.Item name={[name, 'ingredientId']} rules={[{ required: true, message: 'Chọn nguyên liệu' }]}><Select showSearch={{ optionFilterProp: 'label' }} style={{ width: 240 }} placeholder="Nguyên liệu" options={ingredients.map((g) => ({ value: g.id, label: `${g.name} (${g.unit})` }))} /></Form.Item>
                      <Form.Item name={[name, 'qty']} rules={R.num('Lượng', 0.001, 100)}><InputNumber min={0.001} max={100} step={0.01} placeholder="Lượng mỗi suất" style={{ width: 150 }} /></Form.Item>
                      <Button type="text" danger aria-label="Bỏ dòng" icon={<Trash2 size={16} />} onClick={() => remove(name)} />
                    </Space>
                  ))}
                  <Button type="dashed" onClick={() => add()} icon={<Plus size={16} />}>Thêm nguyên liệu</Button>
                  <Form.ErrorList errors={errors} />
                </>
              )}
            </Form.List>
          </Form.Item>
          <Form.Item name="isAvailable" label="Còn món" valuePropName="checked"><Switch /></Form.Item>
        </FormModal>
      )}
    </>
  )
}

function CategoriesTab() {
  const { can } = useStaff()
  const write = can('menu:write')
  const { data: cats } = useCol('categories')
  const { data: items } = useCol('items')
  const crud = useCrud('categories', 'danh mục')
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState(null)
  return (
    <>
      <Toolbar>
        <Input allowClear prefix={<Search size={16} />} placeholder="Tìm danh mục" value={q} onChange={(e) => setQ(e.target.value)} />
        <div style={{ flex: 1 }} />
        {write && <Button type="primary" icon={<Plus size={16} />} onClick={() => setEditing({ isActive: true, sortOrder: cats.length + 1 })}>Thêm danh mục</Button>}
      </Toolbar>
      <Table rowKey="id" dataSource={cats.filter((c) => matches(q, c.name)).sort((a, b) => a.sortOrder - b.sortOrder)} pagination={false} columns={[
        { title: 'Thứ tự', dataIndex: 'sortOrder', width: 90, className: 'num' },
        { title: 'Tên', dataIndex: 'name' },
        { title: 'Số món', className: 'num', render: (_, c) => items.filter((i) => i.categoryId === c.id).length },
        { title: 'Hiện cho khách', dataIndex: 'isActive', render: (v, c) => <Switch size="small" checked={v} disabled={!write} onChange={(on) => crud.save(c, { isActive: on })} aria-label="Hiện cho khách" /> },
        write && { title: '', width: 90, render: (_, c) => <RowActions onEdit={() => setEditing(c)} onDelete={() => crud.remove(c.id)} /> },
      ].filter(Boolean)} />
      {editing && (
        <FormModal title="danh mục" value={editing} onClose={() => setEditing(null)} onSubmit={(v) => crud.save(editing, v)}>
          <Form.Item name="name" label="Tên" rules={[...R.name('Tên danh mục', 80), { validator: (_, v) => (!v || !cats.some((c) => c.id !== editing.id && c.name.trim().toLowerCase() === v.trim().toLowerCase()) ? Promise.resolve() : Promise.reject(new Error('Đã có danh mục cùng tên'))) }]}><Input maxLength={80} /></Form.Item>
          <Form.Item name="sortOrder" label="Thứ tự hiển thị" rules={R.num('Thứ tự', 0, 999)}><InputNumber min={0} max={999} /></Form.Item>
          <Form.Item name="isActive" label="Hiện cho khách" valuePropName="checked"><Switch /></Form.Item>
        </FormModal>
      )}
    </>
  )
}

function TagsTab() {
  const { can } = useStaff()
  const write = can('menu:write')
  const { data: tags } = useCol('tags')
  const { data: items } = useCol('items')
  const crud = useCrud('tags', 'tag')
  const [q, setQ] = useState('')
  const [type, setType] = useState()
  const [editing, setEditing] = useState(null)
  return (
    <>
      <Toolbar>
        <Input allowClear prefix={<Search size={16} />} placeholder="Tìm tag" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select allowClear placeholder="Loại" value={type} onChange={setType} options={toOptions(TAG_TYPE)} />
        <div style={{ flex: 1 }} />
        {write && <Button type="primary" icon={<Plus size={16} />} onClick={() => setEditing({ type: 'TASTE' })}>Thêm tag</Button>}
      </Toolbar>
      <Table rowKey="id" dataSource={tags.filter((t) => matches(q, t.name) && (!type || t.type === type))} pagination={false} scroll={{ x: 560, y: 480 }} columns={[
        { title: 'Tên', dataIndex: 'name' },
        { title: 'Loại', dataIndex: 'type', width: 150, render: (v) => TAG_TYPE[v] },
        { title: 'Số món', width: 100, className: 'num', render: (_, t) => items.filter((i) => i.tagIds.includes(t.id)).length },
        write && { title: '', width: 90, render: (_, t) => <RowActions onEdit={() => setEditing(t)} onDelete={() => crud.remove(t.id)} deleteTitle="Xóa tag và gỡ khỏi các món?" /> },
      ].filter(Boolean)} />
      {editing && (
        <FormModal title="tag" value={editing} onClose={() => setEditing(null)} onSubmit={(v) => crud.save(editing, v)}>
          <Form.Item name="name" label="Tên" rules={[...R.name('Tên tag', 60), { validator: (_, v) => (!v || !tags.some((t) => t.id !== editing.id && t.name.trim().toLowerCase() === v.trim().toLowerCase()) ? Promise.resolve() : Promise.reject(new Error('Đã có tag cùng tên'))) }]}><Input maxLength={60} /></Form.Item>
          <Form.Item name="type" label="Loại" rules={[{ required: true, message: 'Chọn loại' }]}><Select options={toOptions(TAG_TYPE)} /></Form.Item>
        </FormModal>
      )}
    </>
  )
}
