import { Button, DatePicker, Descriptions, Drawer, Input, InputNumber, Modal, Radio, Select, Table, Tabs } from 'antd'
import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Invoice } from '@/pages/InvoicePage'
import { useSearchParams } from 'react-router'
import { api } from '@/services/api'
import { useLiveInterval } from '@/services/realtime'
import { byId, useApiQuery, useCol, useCustomerRow, usePaged, useRun, useRunningVouchers } from '@/hooks/useApi'
import { useDebounced } from '@/hooks/useDebounced'
import { dayRange } from '@/utils/range'
import { useStaff } from '@/stores/authStore'
import { LoadMore, PageHeader, Stat, StatusTag, Toolbar } from '@/components/common/ui'
import { BILL_STATUS, PAY_METHOD, toOptions } from '@/constants'
import { calcBill, voucherDiscount } from '@/utils/billing'
import { dayjs, fmtDateTime, matches, money, since } from '@/utils/format'
import { isEmail, isPhone } from '@/utils/rules'
import { VnpayPayment } from '@/components/common/VnpayPayment'

export default function BillsPage() {
  const [params, setParams] = useSearchParams()
  const payId = params.get('pay') ? +params.get('pay') : null
  const [tab, setTab] = useState('open')
  const [printBill, setPrintBill] = useState(null)
  return (
    <>
      <PageHeader title="Hóa đơn" />
      <Tabs activeKey={tab} onChange={setTab} items={[
        { key: 'open', label: 'Chưa thanh toán', children: <OpenOrders onPay={(id) => setParams({ pay: id })} /> },
        { key: 'paid', label: 'Lịch sử hóa đơn', children: <BillHistory /> },
      ]} />
      {payId && <PayModal orderId={payId} initialMethod={params.get('method')} onClose={() => setParams({})} onPaid={(b) => { setParams({}); setPrintBill(b) }} />}
      <BillDrawer bill={printBill} onClose={() => setPrintBill(null)} />
    </>
  )
}

function OpenOrders({ onPay }) {
  const { can } = useStaff()
  const liveInterval = useLiveInterval(15_000)
  const { data: orders } = useCol('activeOrders', { refetchInterval: liveInterval, refetchOnWindowFocus: true })
  const { data: lines } = useCol('activeLines', { refetchInterval: liveInterval, refetchOnWindowFocus: true })
  const tables = byId(useCol('tables').data)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState()
  const filtered = orders.filter((o) => o.status === 'OPEN' && matches(q, tables[o.tableId]?.code ?? 'mang đi')).map((o) => {
    const ol = lines.filter((l) => l.orderId === o.id && l.status !== 'CANCELLED')
    return { ...o, count: ol.reduce((s, l) => s + l.qty, 0), subtotal: ol.reduce((s, l) => s + l.qty * l.unitPrice, 0) }
  })
  const data = sort
    ? [...filtered].sort((a, b) => (sort === 'sub-asc' ? a.subtotal - b.subtotal : sort === 'sub-desc' ? b.subtotal - a.subtotal : sort === 'time-asc' ? (a.openedAt ?? '').localeCompare(b.openedAt ?? '') : (b.openedAt ?? '').localeCompare(a.openedAt ?? '')))
    : filtered
  return (
    <>
      <Toolbar onReset={() => { setQ(''); setSort() }}>
        <Input allowClear prefix={<Search size={16} />} placeholder="Tìm bàn" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select allowClear placeholder="Sắp xếp" value={sort} onChange={setSort} options={[
          { value: 'sub-asc', label: 'Tạm tính tăng dần' },
          { value: 'sub-desc', label: 'Tạm tính giảm dần' },
          { value: 'time-asc', label: 'Vào sớm nhất' },
          { value: 'time-desc', label: 'Vào muộn nhất' },
        ]} />
      </Toolbar>
      <Table rowKey="id" dataSource={data} pagination={false} scroll={{ x: 680 }} columns={[
        { title: 'Bàn', render: (_, o) => <b>{tables[o.tableId]?.code ?? 'Mang đi'}</b> },
        { title: 'Vào lúc', dataIndex: 'openedAt', render: (v) => `${fmtDateTime(v)} (${since(v)})` },
        { title: 'Số món', dataIndex: 'count', className: 'num' },
        { title: 'Tạm tính', dataIndex: 'subtotal', className: 'num', render: money },
        { title: '', render: (_, o) => can('bill:pay') && <Button disabled={!o.count} title={!o.count ? 'Chưa có món' : undefined} onClick={() => onPay(o.id)}>Thanh toán</Button> },
      ]} />
    </>
  )
}

/** Lịch sử hóa đơn: lọc và đếm ở máy chủ, tải từng trang 20 hóa đơn (phân trang theo con trỏ). */
function BillHistory() {
  const { data: users } = useCol('users')
  const [q, setQ] = useState('')
  const [range, setRange] = useState([dayjs().subtract(6, 'day'), dayjs()])
  const [method, setMethod] = useState()
  const [status, setStatus] = useState()
  const [cashier, setCashier] = useState()
  const [detail, setDetail] = useState(null)
  const filters = { ...dayRange(range), method, status, cashierId: cashier, q: useDebounced(q.trim()) }
  const page = usePaged('bills', filters)
  const stats = useApiQuery({ queryKey: ['db', 'billStats', filters], queryFn: () => api.billStats(filters) })

  return (
    <>
      <Toolbar onReset={() => { setQ(''); setMethod(); setStatus(); setCashier(); setRange([dayjs().subtract(6, 'day'), dayjs()]) }}>
        <Input allowClear prefix={<Search size={16} />} placeholder="Mã hóa đơn, bàn" value={q} onChange={(e) => setQ(e.target.value)} />
        <DatePicker.RangePicker value={range} onChange={setRange} format="DD/MM/YYYY" allowClear={false} presets={[
          { label: 'Hôm nay', value: [dayjs(), dayjs()] }, { label: '7 ngày', value: [dayjs().subtract(6, 'day'), dayjs()] },
          { label: 'Tháng này', value: [dayjs().startOf('month'), dayjs()] }, { label: 'Tháng trước', value: [dayjs().subtract(1, 'month').startOf('month'), dayjs().subtract(1, 'month').endOf('month')] },
        ]} />
        <Select allowClear placeholder="Phương thức" value={method} onChange={setMethod} options={toOptions(PAY_METHOD).filter((o) => ['CASH', 'VNPAY'].includes(o.value))} />
        <Select allowClear placeholder="Trạng thái" value={status} onChange={setStatus} options={toOptions(BILL_STATUS).filter((o) => o.value !== 'OPEN')} />
        <Select allowClear placeholder="Thu ngân" value={cashier} onChange={setCashier} showSearch={{ optionFilterProp: 'label' }} options={users.filter((u) => u.roleId).map((u) => ({ value: u.id, label: `${u.fullName}${u.position ? ` · ${u.position}` : ''}` }))} />
      </Toolbar>
      {stats.data && (
        <div className="stats">
          <Stat label="Doanh thu" value={money(stats.data.revenue)} sub={`${stats.data.paidCount} hóa đơn đã thanh toán`} />
          <Stat label="Tiền mặt" value={money(stats.data.cash)} />
          {stats.data.transfer > 0 && <Stat label="Chuyển khoản (lịch sử)" value={money(stats.data.transfer)} /> }
          {stats.data.card > 0 && <Stat label="Thẻ (lịch sử)" value={money(stats.data.card)} />}
          <Stat label="VNPay" value={money(stats.data.vnpay)} />
          <Stat label="Đã hủy" value={stats.data.voidCount} sub={money(stats.data.voidTotal)} />
        </div>
      )}
      <Table rowKey="id" loading={page.isLoading} dataSource={page.rows} scroll={{ x: 900 }} rowClassName="clickable-row" onRow={(b) => ({ onClick: () => setDetail(b) })}
        pagination={false} columns={[
          { title: 'Số hóa đơn', dataIndex: 'billNo' },
          { title: 'Thời gian', dataIndex: 'paidAt', render: fmtDateTime },
          { title: 'Bàn', dataIndex: 'tableCode' },
          { title: 'Voucher', dataIndex: 'voucherCode' },
          { title: 'Phương thức', dataIndex: 'method', render: (v) => PAY_METHOD[v] },
          { title: 'Thu ngân', render: (_, b) => b.cashierName ?? (b.method === 'VNPAY' ? 'VNPay' : '') },
          { title: 'Tổng', dataIndex: 'total', className: 'num', render: money },
          { title: 'Trạng thái', dataIndex: 'status', render: (v) => <StatusTag map={BILL_STATUS} value={v} /> },
        ]} />
      <LoadMore page={page} unit="hóa đơn" />
      <BillDrawer bill={detail} onClose={() => setDetail(null)} />
    </>
  )
}

/** Hóa đơn tự sinh (khổ 80 mm) lấy từ máy chủ; in hoặc lưu PDF; quản lý hủy kèm lý do (hoàn điểm, trả lượt voucher). */
function BillDrawer({ bill, onClose }) {
  const { can } = useStaff()
  const run = useRun()
  const [reason, setReason] = useState('')
  const q = useApiQuery({ queryKey: ['db', 'invoice', bill?.id, bill?.status], queryFn: () => api.invoice(bill.id), enabled: !!bill })
  if (!bill) return null
  return (
    <Drawer open onClose={onClose} title={`Hóa đơn ${bill.billNo ?? ''}`} size={420} extra={<StatusTag map={BILL_STATUS} value={q.data?.status ?? bill.status} />}>
      {q.data ? <Invoice data={q.data} /> : <p className="muted">Đang tải…</p>}
      {can('bill:void') && q.data?.status === 'PAID' && (
        <div className="no-print" style={{ marginTop: 16 }}>
          <Input.TextArea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Lý do hủy hóa đơn (bắt buộc)" maxLength={255} />
          <Button block danger style={{ marginTop: 8 }} disabled={!reason.trim()} loading={run.pending}
            onClick={() => run(() => api.voidBill(bill.id, reason.trim()), 'Đã hủy hóa đơn và hoàn lượt voucher').then(() => setReason(''), () => {})}>Hủy hóa đơn</Button>
        </div>
      )}
    </Drawer>
  )
}

function Breakdown({ b }) {
  const rows = [['Tạm tính', b.subtotal], ['Phụ thu khu vực', b.serviceFee], ['Bù mức chi tối thiểu', b.minSpendTopUp], ['Voucher', -b.discount]]
  return (
    <Descriptions column={1} size="small" style={{ marginTop: 12 }} items={[
      ...rows.filter(([, v]) => v).map(([label, v]) => ({ label, children: <span className="num">{money(v)}</span> })),
      { label: <b>Tổng cộng</b>, children: <b className="num">{money(b.total)}</b> },
    ]} />
  )
}

function PayModal({ orderId, initialMethod, onClose, onPaid }) {
  const { can } = useStaff()
  const run = useRun()
  const { data: orders } = useCol('activeOrders')
  const { data: lines } = useCol('activeLines')
  const vouchers = useRunningVouchers({ enabled: can('bill:discount') })
  const tables = byId(useCol('tables').data)
  const areas = byId(useCol('areas').data)
  const items = byId(useCol('items').data)
  const [voucherId, setVoucherId] = useState()
  const [method, setMethod] = useState(['CASH', 'VNPAY'].includes(initialMethod) ? initialMethod : 'CASH')
  const [given, setGiven] = useState(null)
  const [contact, setContact] = useState('')
  const vnpayOn = useApiQuery({ queryKey: ['vnpay-status'], queryFn: api.vnpayStatus, staleTime: 5 * 60_000 }).data?.enabled
  const o = orders.find((x) => x.id === orderId)
  const { data: customer } = useCustomerRow(o?.customerId)
  if (!o) return null
  const ol = lines.filter((l) => l.orderId === orderId && l.status !== 'CANCELLED')
  const area = areas[tables[o.tableId]?.areaId]
  const voucher = method === 'VNPAY' ? undefined : vouchers.find((v) => v.id === voucherId)
  const b = calcBill({ lines: ol, area, voucher })
  const subtotal = b.subtotal
  const trimmedContact = contact.trim()
  const contactIsEmail = trimmedContact.includes('@')
  const contactOk = !trimmedContact || (contactIsEmail ? isEmail(trimmedContact) : isPhone(trimmedContact))
  // VNPay tính số tiền ở máy chủ, không dùng voucher.
  const vnpay = method === 'VNPAY'
  const cashShort = method === 'CASH' && given != null && given < b.total

  return (
    <Modal open title={`Thanh toán ${tables[o.tableId] ? `bàn ${tables[o.tableId].code}` : 'đơn mang đi'}`} okText={`Đã thu ${money(b.total)}, đóng bàn`} cancelText="Đóng" width={560}
      onCancel={onClose} confirmLoading={run.pending} okButtonProps={{ disabled: o.status !== 'OPEN' || !contactOk || vnpay || cashShort, style: vnpay ? { display: 'none' } : undefined }}
      onOk={() => run(() => api.payBill(orderId, { voucherId, method, customerEmail: customer || !contactIsEmail ? null : trimmedContact, customerPhone: customer || contactIsEmail ? null : trimmedContact }), 'Đã thanh toán').then(onPaid, () => {})}>
      <Table size="small" rowKey="id" pagination={false} dataSource={ol} columns={[
        { title: 'Món', render: (_, l) => items[l.itemId]?.name },
        { title: 'SL', dataIndex: 'qty', className: 'num' },
        { title: 'Thành tiền', className: 'num', render: (_, l) => money(l.qty * l.unitPrice) },
      ]} />
      {customer
        ? <p style={{ marginTop: 12 }}>Khách: <b>{customer.fullName}</b>{customer.email ? ` · ${customer.email}` : ''}</p>
        : <Input style={{ marginTop: 12 }} value={contact} onChange={(e) => setContact(e.target.value)} status={contactOk ? undefined : 'error'}
          placeholder="Email hoặc số điện thoại khách (không bắt buộc)" />}
      {can('bill:discount') && !vnpay && (
        <div style={{ marginTop: 12 }}>
          <Select allowClear placeholder="Voucher" style={{ width: '100%' }} value={voucherId} onChange={setVoucherId} options={vouchers.filter((v) => v.isActive).map((v) => {
            const d = voucherDiscount(v, subtotal)
            return { value: v.id, label: `${v.code} · ${d ? `-${money(d)}` : 'không áp dụng'}`, disabled: !d }
          })} />
        </div>
      )}
      <Breakdown b={b} />
      <Radio.Group
        className="pay-method-group"
        value={method}
        onChange={(e) => { setMethod(e.target.value); setGiven(null) }}
        optionType="button"
        buttonStyle="solid"
        options={[
          { value: 'CASH', label: 'Tiền mặt' },
          ...(vnpayOn ? [{ value: 'VNPAY', label: 'VNPay' }] : []),
        ]}
        style={{ marginTop: 12 }}
      />
      {method === 'CASH' && <CashChange total={b.total} given={given} onChange={setGiven} />}
      {vnpay && <VnpayQr orderId={orderId} amountKey={b.total} onPaid={onClose} />}
    </Modal>
  )
}

/**
 * QR VNPay: khách quét bằng điện thoại (hoặc thu ngân mở trang VNPay trên máy này) và trả trên VNPay.
 * VNPay báo thành công thì máy chủ đóng đơn, bàn trống ngay; trang này hỏi lại mỗi 3 giây để tự đóng hộp thoại.
 */
function VnpayQr({ orderId, amountKey, onPaid }) {
  const refetchInterval = useLiveInterval(5_000)
  const open = useQuery({ queryKey: ['db', 'vnpay-wait', orderId], queryFn: () => api.list('activeOrders'), refetchInterval }).data
  const closed = open && !open.some((x) => x.id === orderId && x.status === 'OPEN')
  useEffect(() => { if (closed) onPaid() }, [closed, onPaid])
  return <VnpayPayment orderId={orderId} amountKey={amountKey} scope="staff" newTab />
}

/** Tiền mặt: nhập số khách đưa, hiện tiền thừa hoặc số còn thiếu. */
function CashChange({ total, given, onChange }) {
  let note = null
  if (given != null && given >= total) note = <>Tiền thừa: <b>{money(given - total)}</b></>
  else if (given != null) note = <span style={{ color: '#cf1322' }}>Còn thiếu {money(total - given)}</span>
  return (
    <div className="grid-2" style={{ marginTop: 12, alignItems: 'center' }}>
      <InputNumber min={0} step={10000} value={given} onChange={onChange} status={given != null && given < total ? 'error' : undefined} style={{ width: '100%' }} placeholder="Khách đưa" suffix="đ" />
      <span>{note}</span>
    </div>
  )
}
