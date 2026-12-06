import { Alert, Badge, Button, DatePicker, Descriptions, Drawer, Input, InputNumber, Modal, Radio, Select, Space, Table, Tabs, Tag } from 'antd'
import { useQuery } from '@tanstack/react-query'
import { QRCodeSVG } from 'qrcode.react'
import { toast } from 'sonner'
import { Calculator, Copy, ExternalLink, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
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
import { dayjs, fmtDateTime, fmtTime, matches, money, since } from '@/utils/format'
import { isEmail, isPhone } from '@/utils/rules'
import { copyText } from '@/utils/clipboard'

export default function BillsPage() {
  const [params, setParams] = useSearchParams()
  const payId = params.get('pay') ? +params.get('pay') : null
  const [tab, setTab] = useState('open')
  const [printBill, setPrintBill] = useState(null)
  const [closing, setClosing] = useState(false)
  const { can } = useStaff()
  const liveInterval = useLiveInterval(15_000)
  const { data: orders } = useCol('activeOrders', { refetchInterval: liveInterval, refetchOnWindowFocus: true })
  const { data: reqs } = useCol('serviceRequests', { refetchInterval: liveInterval, refetchOnWindowFocus: true })
  const tables = byId(useCol('tables').data)
  const openOrderIds = new Set(orders.filter((o) => o.status === 'OPEN').map((o) => o.id))
  const payNotices = reqs.filter((r) => ['TRANSFERRED', 'REQUEST_BILL'].includes(r.type) && r.status !== 'DONE' && openOrderIds.has(r.orderId))
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))

  // Hiện toast tức thời khi có khách vừa bấm "Tôi đã chuyển khoản" hoặc "Gọi thu ngân" trong lúc mở trang Hóa đơn
  const seenRef = useRef(null)
  useEffect(() => {
    const ids = new Set(payNotices.map((r) => r.id))
    if (seenRef.current === null) {
      if (reqs.length || orders.length) seenRef.current = ids
      return
    }
    payNotices.forEach((r) => {
      if (!seenRef.current.has(r.id)) {
        const code = tables[r.tableId]?.code ?? `#${r.tableId}`
        toast.info(r.type === 'TRANSFERRED' ? `Bàn ${code} vừa báo đã chuyển khoản` : `Bàn ${code} đang gọi thu ngân thanh toán`)
      }
    })
    seenRef.current = ids
  }, [payNotices, reqs.length, orders.length, tables])

  const openTabLabel = payNotices.length > 0
    ? <Space size={6}><span>Chưa thanh toán</span><Badge count={payNotices.length} size="small" /></Space>
    : 'Chưa thanh toán'

  return (
    <>
      <PageHeader title="Hóa đơn" extra={can('bill:pay') && <Button icon={<Calculator size={16} />} onClick={() => setClosing(true)}>Chốt ca</Button>} />
      <Tabs activeKey={tab} onChange={setTab} items={[
        { key: 'open', label: openTabLabel, children: <OpenOrders payNotices={payNotices} onPay={(id, method) => setParams(method ? { pay: id, method } : { pay: id })} /> },
        { key: 'paid', label: 'Lịch sử hóa đơn', children: <BillHistory /> },
      ]} />
      {payId && <PayModal orderId={payId} initialMethod={params.get('method') ?? 'CASH'} onClose={() => setParams({})} onPaid={(b) => { setParams({}); setPrintBill(b) }} />}
      <BillDrawer bill={printBill} onClose={() => setPrintBill(null)} />
      {closing && <ShiftClose onClose={() => setClosing(false)} />}
    </>
  )
}

/** Chốt ca: tiền mình thu hôm nay theo phương thức (tính ở máy chủ), nhập tiền mặt đếm được để thấy chênh lệch với két. */
function ShiftClose({ onClose }) {
  const { user } = useStaff()
  const [counted, setCounted] = useState(null)
  const [opening, setOpening] = useState(0)
  const filters = { ...dayRange([dayjs(), dayjs()]), cashierId: user.id }
  const s = useApiQuery({ queryKey: ['db', 'billStats', 'shift', filters], queryFn: () => api.billStats(filters) }).data
  const expected = (s?.cash ?? 0) + (opening || 0)
  const diff = counted == null ? null : counted - expected
  return (
    <Modal open title={`Chốt ca ${dayjs().format('DD/MM/YYYY')} · ${user.fullName}`} onCancel={onClose} footer={<Button type="primary" onClick={onClose}>Xong</Button>} width={520}>
      {!s ? <p className="muted">Đang tính…</p> : (
        <>
          <Descriptions column={1} size="small" bordered items={[
            { label: 'Số hóa đơn đã thu', children: s.paidCount },
            { label: 'Tiền mặt', children: <b>{money(s.cash)}</b> },
            { label: 'Chuyển khoản', children: money(s.transfer) },
            { label: 'Thẻ', children: money(s.card) },
            { label: 'VNPay', children: money(s.vnpay) },
            { label: 'Tổng doanh thu', children: <b>{money(s.revenue)}</b> },
            ...(s.voidCount ? [{ label: 'Hóa đơn đã hủy', children: <span className="text-bad">{s.voidCount} hóa đơn · {money(s.voidTotal)}</span> }] : []),
          ]} />
          <div className="grid-2" style={{ marginTop: 16 }}>
            <label>Tiền đầu ca trong két<InputNumber min={0} step={50000} value={opening} onChange={setOpening} style={{ width: '100%', marginTop: 4 }} formatter={(v) => `${v ?? ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')} parser={(v) => v.replace(/\D/g, '')} suffix="đ" /></label>
            <label>Tiền mặt đếm được<InputNumber min={0} step={10000} value={counted} onChange={setCounted} style={{ width: '100%', marginTop: 4 }} formatter={(v) => `${v ?? ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')} parser={(v) => v.replace(/\D/g, '')} suffix="đ" /></label>
          </div>
          <p style={{ marginTop: 12 }}>Két phải có: <b>{money(expected)}</b>
            {diff != null && <> · {diff === 0 ? <b style={{ color: '#15803d' }}>Khớp</b> : <b className="text-bad">{diff > 0 ? 'Thừa' : 'Thiếu'} {money(Math.abs(diff))}</b>}</>}
          </p>
        </>
      )}
    </Modal>
  )
}

function OpenOrders({ payNotices, onPay }) {
  const { can } = useStaff()
  const liveInterval = useLiveInterval(15_000)
  const { data: orders } = useCol('activeOrders', { refetchInterval: liveInterval, refetchOnWindowFocus: true })
  const { data: lines } = useCol('activeLines', { refetchInterval: liveInterval, refetchOnWindowFocus: true })
  const tables = byId(useCol('tables').data)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState()
  const noticeOf = (orderId) => payNotices.find((r) => r.orderId === orderId && r.type === 'TRANSFERRED') ?? payNotices.find((r) => r.orderId === orderId)
  const filtered = orders.filter((o) => o.status === 'OPEN' && matches(q, tables[o.tableId]?.code ?? 'mang đi')).map((o) => {
    const ol = lines.filter((l) => l.orderId === o.id && l.status !== 'CANCELLED')
    return { ...o, notice: noticeOf(o.id), count: ol.reduce((s, l) => s + l.qty, 0), subtotal: ol.reduce((s, l) => s + l.qty * l.unitPrice, 0), waiting: ol.some((l) => ['PENDING', 'COOKING'].includes(l.status)) }
  })
  const data = sort
    ? [...filtered].sort((a, b) => (sort === 'sub-asc' ? a.subtotal - b.subtotal : sort === 'sub-desc' ? b.subtotal - a.subtotal : sort === 'time-asc' ? (a.openedAt ?? '').localeCompare(b.openedAt ?? '') : (b.openedAt ?? '').localeCompare(a.openedAt ?? '')))
    : filtered
  return (
    <>
      {payNotices.length > 0 && (
        <Alert type="warning" showIcon style={{ marginBottom: 12 }}
          message={`Có ${payNotices.length} yêu cầu thanh toán từ khách hàng`}
          description={
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
              {payNotices.map((r) => {
                const code = tables[r.tableId]?.code ?? `#${r.tableId}`
                const isTransfer = r.type === 'TRANSFERRED'
                return (
                  <div key={r.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                    <span><b>Bàn {code}</b> · {isTransfer ? 'Khách báo đã chuyển khoản' : 'Khách gọi thu ngân tính tiền'} ({fmtTime(r.createdAt)})</span>
                    {can('bill:pay') && (
                      <Button size="small" type="primary" onClick={() => onPay(r.orderId, isTransfer ? 'BANK_TRANSFER' : 'CASH')}>
                        {isTransfer ? 'Kiểm tra, thu tiền' : 'Thanh toán'}
                      </Button>
                    )}
                  </div>
                )
              })}
            </div>
          } />
      )}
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
        { title: 'Thông báo', render: (_, o) => o.notice ? <Tag color={o.notice.type === 'TRANSFERRED' ? 'orange' : 'blue'}>{o.notice.type === 'TRANSFERRED' ? 'Khách báo đã chuyển khoản' : 'Gọi thu ngân'} · {fmtTime(o.notice.createdAt)}</Tag> : null },
        { title: 'Vào lúc', dataIndex: 'openedAt', render: (v) => `${fmtDateTime(v)} (${since(v)})` },
        { title: 'Số món', dataIndex: 'count', className: 'num' },
        { title: 'Tạm tính', dataIndex: 'subtotal', className: 'num', render: money },
        { title: '', render: (_, o) => can('bill:pay') && <Button type={o.notice?.type === 'TRANSFERRED' ? 'primary' : 'default'} disabled={o.waiting || !o.count} title={o.waiting ? 'Còn món chưa nấu xong' : !o.count ? 'Chưa có món' : undefined} onClick={() => onPay(o.id, o.notice?.type === 'TRANSFERRED' ? 'BANK_TRANSFER' : 'CASH')}>{o.notice?.type === 'TRANSFERRED' ? 'Kiểm tra CK' : 'Thanh toán'}</Button> },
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
        <Select allowClear placeholder="Phương thức" value={method} onChange={setMethod} options={toOptions(PAY_METHOD)} />
        <Select allowClear placeholder="Trạng thái" value={status} onChange={setStatus} options={toOptions(BILL_STATUS).filter((o) => o.value !== 'OPEN')} />
        <Select allowClear placeholder="Thu ngân" value={cashier} onChange={setCashier} showSearch={{ optionFilterProp: 'label' }} options={users.filter((u) => u.roleId).map((u) => ({ value: u.id, label: `${u.fullName}${u.position ? ` · ${u.position}` : ''}` }))} />
      </Toolbar>
      {stats.data && (
        <div className="stats">
          <Stat label="Doanh thu" value={money(stats.data.revenue)} sub={`${stats.data.paidCount} hóa đơn đã thanh toán`} />
          <Stat label="Tiền mặt" value={money(stats.data.cash)} />
          <Stat label="Chuyển khoản" value={money(stats.data.transfer)} />
          <Stat label="Thẻ" value={money(stats.data.card)} />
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
          { title: 'Thu ngân', render: (_, b) => b.cashierName ?? (b.method === 'VNPAY' ? 'VNPay (tự động)' : b.method === 'BANK_TRANSFER' ? 'Chuyển khoản tự động' : '') },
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
  const [method, setMethod] = useState(initialMethod || 'CASH')
  const [contact, setContact] = useState('')
  const vnpayOn = useApiQuery({ queryKey: ['vnpay-status'], queryFn: api.vnpayStatus, staleTime: 5 * 60_000 }).data?.enabled
  const o = orders.find((x) => x.id === orderId)
  const { data: customer } = useCustomerRow(o?.customerId)
  if (!o) return null
  const ol = lines.filter((l) => l.orderId === orderId && l.status !== 'CANCELLED')
  const area = areas[tables[o.tableId]?.areaId]
  const voucher = vouchers.find((v) => v.id === voucherId)
  const b = calcBill({ lines: ol, area, voucher })
  const subtotal = b.subtotal
  const trimmedContact = contact.trim()
  const contactIsEmail = trimmedContact.includes('@')
  const contactOk = !trimmedContact || (contactIsEmail ? isEmail(trimmedContact) : isPhone(trimmedContact))
  // Chuyển khoản, VNPay không dùng voucher: số tiền trên mã QR phải khớp số tiền máy chủ tính
  const vnpay = method === 'VNPAY'
  const transfer = method === 'BANK_TRANSFER' || vnpay

  return (
    <Modal open title={`Thanh toán ${tables[o.tableId] ? `bàn ${tables[o.tableId].code}` : 'đơn mang đi'}`} okText={transfer ? 'Đã nhận tiền, đóng bàn' : `Đã thu ${money(b.total)}, đóng bàn`} cancelText="Đóng" width={560}
      onCancel={onClose} confirmLoading={run.pending} okButtonProps={{ disabled: o.status !== 'OPEN' || !contactOk, style: vnpay ? { display: 'none' } : undefined }}
      onOk={() => run(() => api.payBill(orderId, { voucherId: transfer ? null : voucherId, method, customerEmail: customer || !contactIsEmail ? null : trimmedContact, customerPhone: customer || contactIsEmail ? null : trimmedContact }), 'Đã thanh toán, hóa đơn đã tạo').then(onPaid, () => {})}>
      <Table size="small" rowKey="id" pagination={false} dataSource={ol} columns={[
        { title: 'Món', render: (_, l) => items[l.itemId]?.name },
        { title: 'SL', dataIndex: 'qty', className: 'num' },
        { title: 'Thành tiền', className: 'num', render: (_, l) => money(l.qty * l.unitPrice) },
      ]} />
      {customer
        ? <p style={{ marginTop: 12 }}>Khách: <b>{customer.fullName}</b>{customer.email ? ` · ${customer.email}` : ''}</p>
        : <Input style={{ marginTop: 12 }} value={contact} onChange={(e) => setContact(e.target.value)} status={contactOk ? undefined : 'error'}
          placeholder="Email hoặc SĐT khách có tài khoản để lưu lịch sử ăn (không bắt buộc)" />}
      {can('bill:discount') && !transfer && (
        <div style={{ marginTop: 12 }}>
          <Select allowClear placeholder="Voucher" style={{ width: '100%' }} value={voucherId} onChange={setVoucherId} options={vouchers.filter((v) => v.isActive).map((v) => {
            const d = voucherDiscount(v, subtotal)
            return { value: v.id, label: `${v.code} · ${d ? `-${money(d)}` : 'không áp dụng'}`, disabled: !d }
          })} />
        </div>
      )}
      <Breakdown b={b} />
      <Radio.Group
        block
        value={method}
        onChange={(e) => setMethod(e.target.value)}
        optionType="button"
        buttonStyle="solid"
        options={[
          { value: 'CASH', label: 'Tiền mặt' },
          { value: 'BANK_TRANSFER', label: 'Chuyển khoản QR' },
          { value: 'CARD', label: 'Thẻ' },
          ...(vnpayOn ? [{ value: 'VNPAY', label: 'VNPay (tự động)' }] : []),
        ]}
        style={{ marginTop: 12 }}
      />
      {method === 'CASH' && <CashChange total={b.total} />}
      {method === 'BANK_TRANSFER' && <TransferQr orderId={orderId} amountKey={b.total} onDone={onClose} />}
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
  const link = useQuery({ queryKey: ['vnpay-link', orderId, amountKey], queryFn: () => api.vnpayCreate(orderId), retry: false, staleTime: 10 * 60_000 })
  const open = useQuery({ queryKey: ['db', 'vnpay-wait', orderId], queryFn: () => api.list('activeOrders'), refetchInterval }).data
  const paid = open && !open.some((x) => x.id === orderId && x.status === 'OPEN')
  useEffect(() => { if (paid) { toast.success('Khách đã thanh toán VNPay, đơn đã đóng và bàn đã trống'); onPaid() } }, [paid]) // eslint-disable-line react-hooks/exhaustive-deps
  if (link.isError) return <Alert type="error" message={link.error.message} style={{ marginTop: 12 }} />
  if (!link.data) return <p className="muted" style={{ marginTop: 12 }}>Đang tạo mã…</p>
  return (
    <div style={{ marginTop: 12, textAlign: 'center' }}>
      <QRCodeSVG value={link.data.payUrl} size={200} marginSize={2} title={`Mã QR thanh toán VNPay ${money(link.data.amount)}`} style={{ margin: '0 auto' }} />
      <p style={{ marginTop: 8 }}>Số tiền <b>{money(link.data.amount)}</b> · mã có hiệu lực 15 phút</p>
      <Space wrap style={{ justifyContent: 'center' }}>
        <Button type="primary" icon={<ExternalLink size={15} />} href={link.data.payUrl} target="_blank" rel="noreferrer">Mở trang VNPay</Button>
        <Button icon={<Copy size={15} />} onClick={() => copyText(link.data.payUrl, 'link thanh toán VNPay')}>Sao chép link</Button>
      </Space>
      <Alert style={{ marginTop: 12 }} type="info" showIcon message="Đang chờ khách thanh toán qua VNPay… Xong là đơn tự đóng và bàn tự trống qua WebSocket, không cần bấm xác nhận." />
    </div>
  )
}

/** Tiền mặt: nhập số khách đưa, hiện tiền thừa hoặc số còn thiếu. */
function CashChange({ total }) {
  const [given, setGiven] = useState(null)
  let note = null
  if (given >= total) note = <>Tiền thừa: <b>{money(given - total)}</b></>
  else if (given) note = <span style={{ color: '#cf1322' }}>Còn thiếu {money(total - given)}</span>
  return (
    <div className="grid-2" style={{ marginTop: 12, alignItems: 'center' }}>
      <InputNumber min={0} step={10000} value={given} onChange={setGiven} style={{ width: '100%' }} placeholder="Khách đưa" suffix="đ" />
      <span>{note}</span>
    </div>
  )
}

/** Chuyển khoản: mã VietQR vào tài khoản nhà hàng theo số tiền máy chủ tính; thu ngân thấy tiền vào thì bấm "Đã nhận tiền". */
function TransferQr({ orderId, amountKey, onDone }) {
  const run = useRun()
  const qr = useQuery({ queryKey: ['db', 'payment-qr', orderId, amountKey], queryFn: () => api.paymentQr(orderId), retry: false })
  if (qr.isError) return <Alert type="error" message={qr.error.message} style={{ marginTop: 12 }} />
  if (!qr.data) return <p className="muted" style={{ marginTop: 12 }}>Đang tạo mã…</p>
  const p = qr.data
  return (
    <div style={{ marginTop: 12, textAlign: 'center' }}>
      <img src={p.qrUrl} alt={`Mã VietQR ${money(p.amount)}, nội dung ${p.content}`} style={{ width: 220, maxWidth: '100%' }} />
      <p style={{ marginTop: 8 }}>{p.bankId} · {p.bankAccount} · {p.accountName}<br />Số tiền <b>{money(p.amount)}</b> · nội dung <b>{p.content}</b></p>
      <Space wrap style={{ justifyContent: 'center', marginBottom: 10 }}>
        <Button size="small" icon={<Copy size={14} />} onClick={() => copyText(p.bankAccount, 'số tài khoản')}>Chép STK</Button>
        <Button size="small" icon={<Copy size={14} />} onClick={() => copyText(p.content, `nội dung ${p.content}`)}>Chép {p.content}</Button>
      </Space>
      <Alert type="warning" showIcon message={<>Kiểm tra app ngân hàng thấy khoản <b>{money(p.amount)}</b> nội dung <b>{p.content}</b> rồi bấm <b>Đã nhận tiền, đóng bàn</b> ở dưới.</>} />
      {p.simulate && (
        <Button style={{ marginTop: 8 }} loading={run.pending} onClick={() => run(() => api.simulateTransfer(orderId), 'Ngân hàng (giả lập) đã báo nhận tiền').then(onDone, () => {})}>
          Demo: giả lập ngân hàng báo đã nhận tiền
        </Button>
      )}
    </div>
  )
}
