import { Button, DatePicker, Form, Input, InputNumber, Progress, Select, Switch, Table } from 'antd'
import { Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { usePaged } from '@/hooks/useApi'
import { useDebounced } from '@/hooks/useDebounced'
import FormModal, { useCrud } from '@/components/common/FormModal'
import { LoadMore, PageHeader, RowActions, StatusTag, Toolbar } from '@/components/common/ui'
import { dayjs, fmtDate, money } from '@/utils/format'
import { dayRange } from '@/utils/range'
import * as R from '@/utils/rules'

const STATE = { RUNNING: ['Đang chạy', 'green'], UPCOMING: ['Sắp chạy', 'blue'], EXPIRED: ['Hết hạn', 'default'], OFF: ['Đã tắt', 'red'], USED_UP: ['Hết lượt', 'gold'] }
const TYPES = [{ value: 'PERCENT', label: 'Phần trăm' }, { value: 'FIXED', label: 'Số tiền' }]
// usageLimit = 0 là không giới hạn lượt (cùng quy ước với BE)
const stateOf = (v) => (!v.isActive ? 'OFF' : dayjs().isAfter(v.endAt) ? 'EXPIRED' : dayjs().isBefore(v.startAt) ? 'UPCOMING'
  : v.usageLimit > 0 && v.usedCount >= v.usageLimit ? 'USED_UP' : 'RUNNING')

/** Voucher: lọc ở máy chủ (trạng thái tính bằng SQL), mới tạo trước, tải từng trang theo con trỏ. */
export default function VouchersPage() {
  const crud = useCrud('vouchers', 'voucher')
  const [q, setQ] = useState('')
  const [state, setState] = useState()
  const [type, setType] = useState()
  const [range, setRange] = useState(null)
  const [editing, setEditing] = useState(null)
  const page = usePaged('vouchers', { q: useDebounced(q.trim()), state, type, ...dayRange(range) })

  return (
    <>
      <PageHeader title="Voucher" extra={<Button type="primary" icon={<Plus size={16} />} onClick={() => setEditing({ type: 'PERCENT', isActive: true, usageLimit: 100, minOrderAmount: 0, maxDiscount: 0, period: [dayjs(), dayjs().add(30, 'day')] })}>Thêm voucher</Button>} />
      <Toolbar onReset={() => { setQ(''); setState(); setType(); setRange(null) }}>
        <Input allowClear prefix={<Search size={16} />} placeholder="Mã, tên" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select allowClear placeholder="Trạng thái" value={state} onChange={setState} options={Object.entries(STATE).map(([value, [label]]) => ({ value, label }))} />
        <Select allowClear placeholder="Loại" value={type} onChange={setType} options={TYPES} />
        <DatePicker.RangePicker value={range} onChange={setRange} format="DD/MM/YYYY" placeholder={['Hiệu lực từ', 'đến']} />
      </Toolbar>
      <Table rowKey="id" loading={page.isLoading} dataSource={page.rows} scroll={{ x: 900 }} pagination={false} locale={{ emptyText: 'Không có voucher phù hợp' }} columns={[
        { title: 'Mã', dataIndex: 'code', render: (v) => <b>{v}</b> },
        { title: 'Tên', dataIndex: 'name' },
        { title: 'Giảm', render: (_, v) => (v.type === 'PERCENT' ? `${v.value}%${v.maxDiscount ? `, tối đa ${money(v.maxDiscount)}` : ''}` : money(v.value)) },
        { title: 'Đơn tối thiểu', dataIndex: 'minOrderAmount', className: 'num', render: money },
        { title: 'Hiệu lực', render: (_, v) => `${fmtDate(v.startAt)} – ${fmtDate(v.endAt)}` },
        { title: 'Đã dùng', width: 150, render: (_, v) => (v.usageLimit > 0
          ? <Progress percent={Math.round((v.usedCount / v.usageLimit) * 100)} size="small" format={() => `${v.usedCount}/${v.usageLimit}`} />
          : <span>{v.usedCount} <span className="muted">/ không giới hạn</span></span>) },
        { title: 'Trạng thái', render: (_, v) => <StatusTag map={STATE} value={stateOf(v)} /> },
        { title: 'Bật', dataIndex: 'isActive', render: (on, v) => <Switch size="small" checked={on} aria-label="Bật voucher" onChange={(x) => crud.save(v, { isActive: x })} /> },
        { title: '', width: 90, render: (_, v) => <RowActions onEdit={() => setEditing({ ...v, period: [dayjs(v.startAt), dayjs(v.endAt)] })}
          onDelete={v.usedCount === 0 ? () => crud.remove(v.id) : null} deleteTitle={`Xóa voucher ${v.code}?`} /> },
      ]} />
      <LoadMore page={page} unit="voucher" />
      {editing && <VoucherForm value={editing} onClose={() => setEditing(null)} onSave={(data) => crud.save(editing, data)} />}
    </>
  )
}

function VoucherForm({ value, onClose, onSave }) {
  const used = value.usedCount > 0
  return (
    <FormModal title="voucher" value={value} width={640} onClose={onClose}
      onSubmit={({ period, ...v }) => onSave({ ...v, code: v.code.toUpperCase(), maxDiscount: v.type === 'PERCENT' ? v.maxDiscount || 0 : 0,
        startAt: period[0].startOf('day').toISOString(), endAt: period[1].endOf('day').toISOString() })}>
      {(form) => (
        <>
          {used && <p className="muted" style={{ marginTop: 0 }}>Voucher đã dùng {value.usedCount} lượt: không đổi được loại và mức giảm.</p>}
          <div className="grid-2">
            <Form.Item name="code" label="Mã" rules={R.code('mã', /^[A-Za-z0-9]{3,20}$/, '3–20 chữ cái không dấu hoặc số')}><Input style={{ textTransform: 'uppercase' }} maxLength={20} /></Form.Item>
            <Form.Item name="name" label="Tên" rules={R.name('Tên', 120)}><Input maxLength={120} /></Form.Item>
            <Form.Item name="type" label="Loại" rules={[{ required: true }]}><Select options={TYPES} disabled={used} onChange={() => form.validateFields(['value'])} /></Form.Item>
            <Form.Item noStyle shouldUpdate={(a, b) => a.type !== b.type}>
              {({ getFieldValue }) => (getFieldValue('type') === 'PERCENT'
                ? <Form.Item name="value" label="Giảm (%)" rules={R.num('Mức giảm', 1, 100)}><InputNumber min={1} max={100} disabled={used} style={{ width: '100%' }} suffix="%" /></Form.Item>
                : <Form.Item name="value" label="Giảm (đ)" rules={R.num('Mức giảm', 1000, 100_000_000)}><InputNumber min={1000} step={10000} disabled={used} {...R.moneyInput} /></Form.Item>)}
            </Form.Item>
            <Form.Item noStyle shouldUpdate={(a, b) => a.type !== b.type}>
              {({ getFieldValue }) => getFieldValue('type') === 'PERCENT' && (
                <Form.Item name="maxDiscount" label="Giảm tối đa" extra="0 là không giới hạn" rules={R.num('Giảm tối đa', 0, 100_000_000, false)}><InputNumber min={0} step={10000} {...R.moneyInput} /></Form.Item>
              )}
            </Form.Item>
            <Form.Item name="minOrderAmount" label="Đơn tối thiểu" rules={R.num('Đơn tối thiểu', 0, 1_000_000_000, false)}><InputNumber min={0} step={50000} {...R.moneyInput} /></Form.Item>
            <Form.Item name="period" label="Hiệu lực" rules={R.period('thời gian hiệu lực')}>
              <DatePicker.RangePicker format="DD/MM/YYYY" style={{ width: '100%' }} disabledDate={(d) => !value.id && d.isBefore(dayjs(), 'day')} />
            </Form.Item>
            <Form.Item name="usageLimit" label="Số lượt" extra="0 là không giới hạn"
              rules={[...R.num('Số lượt', 0, 1_000_000), { validator: (_, v) => (!used || v === 0 || v >= value.usedCount ? Promise.resolve() : Promise.reject(new Error(`Không nhỏ hơn số lượt đã dùng (${value.usedCount})`))) }]}>
              <InputNumber min={0} style={{ width: '100%' }} />
            </Form.Item>
          </div>
          <Form.Item name="isActive" label="Bật" valuePropName="checked"><Switch /></Form.Item>
        </>
      )}
    </FormModal>
  )
}
