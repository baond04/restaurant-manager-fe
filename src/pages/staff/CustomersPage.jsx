import { Button, DatePicker, Descriptions, Drawer, Input, Modal, Rate, Select, Table, Tabs, Tag } from 'antd'
import { Search } from 'lucide-react'
import { useState } from 'react'
import { byId, useCol, usePaged, useRun } from '@/hooks/useApi'
import { useDebounced } from '@/hooks/useDebounced'
import { dayRange } from '@/utils/range'
import { api } from '@/services/api'
import { useStaff } from '@/stores/authStore'
import { useCrud } from '@/components/common/FormModal'
import { LoadMore, PageHeader, RowActions, StatusTag, Toolbar } from '@/components/common/ui'
import { ACCOUNT_STATUS, RES_STATUS, toOptions } from '@/constants'
import { fmtDate, fmtDateTime, money } from '@/utils/format'

const ORDER_STATUS = { OPEN: ['Đang phục vụ', 'blue'], COMPLETED: ['Hoàn thành', 'green'], CANCELLED: ['Đã hủy', 'red'] }

export default function CustomersPage() {
  const { can } = useStaff()
  return (
    <>
      <PageHeader title="Khách và đánh giá" />
      <Tabs destroyOnHidden items={[
        can('customer:view') && { key: 'c', label: 'Khách hàng', children: <CustomersTab /> },
        can('review:moderate') && { key: 'r', label: 'Đánh giá', children: <ReviewsTab /> },
      ].filter(Boolean)} />
    </>
  )
}

/** Khách hàng: lọc ở máy chủ, lượt ăn và tổng chi tính bằng SQL, tải từng trang (phân trang theo con trỏ). */
function CustomersTab() {
  const { can } = useStaff()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState()
  const [range, setRange] = useState(null)
  const [detail, setDetail] = useState(null)
  const page = usePaged('customers', { q: useDebounced(q.trim()), status, ...dayRange(range) })

  return (
    <>
      <Toolbar onReset={() => { setQ(''); setStatus(); setRange(null) }}>
        <Input allowClear prefix={<Search size={16} />} placeholder="Tên, điện thoại, email" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select allowClear placeholder="Tài khoản" value={status} onChange={setStatus} options={toOptions(ACCOUNT_STATUS)} />
        <DatePicker.RangePicker value={range} onChange={setRange} format="DD/MM/YYYY" placeholder={['Đăng ký từ', 'đến']} />
      </Toolbar>
      <Table rowKey="id" loading={page.isLoading} dataSource={page.rows} scroll={{ x: 900 }} rowClassName="clickable-row" onRow={(u) => ({ onClick: () => setDetail(u) })} pagination={false} columns={[
        { title: 'Họ tên', dataIndex: 'fullName', render: (v) => <b>{v}</b> },
        { title: 'Email', dataIndex: 'email' },
        { title: 'Điện thoại', dataIndex: 'phone' },
        { title: 'Lượt ăn', dataIndex: 'visits', className: 'num' },
        { title: 'Tổng chi', dataIndex: 'spend', className: 'num', render: money },
        { title: 'Đăng ký', dataIndex: 'createdAt', render: fmtDate },
        { title: 'Tài khoản', dataIndex: 'status', render: (v) => <StatusTag map={ACCOUNT_STATUS} value={v} /> },
      ]} />
      <LoadMore page={page} unit="khách" />
      <Drawer open={!!detail} onClose={() => setDetail(null)} title={detail?.fullName} size={520}>
        {detail && (
          <>
            <Descriptions column={1} size="small" items={[
              { label: 'Email', children: detail.email }, { label: 'Điện thoại', children: detail.phone },
              { label: 'Tổng chi', children: money(detail.spend) },
            ]} />
            <Tabs style={{ marginTop: 12 }} destroyOnHidden items={[
              { key: 'bills', label: 'Hóa đơn', children: <CustomerBills customerId={detail.id} /> },
              { key: 'orders', label: 'Bàn & gọi món', children: <CustomerOrders customerId={detail.id} /> },
              can('reservation:view') && { key: 'reservations', label: 'Đặt bàn', children: <CustomerReservations customerId={detail.id} /> },
            ].filter(Boolean)} />
          </>
        )}
      </Drawer>
    </>
  )
}

/** Hóa đơn đã thanh toán của một khách, mới nhất trước. */
function CustomerBills({ customerId }) {
  const page = usePaged('bills', { customerId, status: 'PAID' }, { limit: 8 })
  return (
    <>
      <Table size="small" rowKey="id" loading={page.isLoading} dataSource={page.rows} pagination={false} columns={[
        { title: 'Ngày', dataIndex: 'paidAt', render: fmtDateTime },
        { title: 'Số hóa đơn', dataIndex: 'billNo' },
        { title: 'Tổng', dataIndex: 'total', className: 'num', render: money },
      ]} />
      <LoadMore page={page} unit="hóa đơn" />
    </>
  )
}

/** Lịch sử mở bàn và đơn của một khách, mới nhất trước. */
function CustomerOrders({ customerId }) {
  const page = usePaged('orders', { customerId }, { limit: 8 })
  const tables = byId(useCol('tables').data)
  return (
    <>
      <Table size="small" rowKey="id" loading={page.isLoading} dataSource={page.rows} pagination={false} columns={[
        { title: 'Mở lúc', dataIndex: 'openedAt', render: fmtDateTime },
        { title: 'Bàn', render: (_, o) => (o.tableId ? `Bàn ${tables[o.tableId]?.code ?? `#${o.tableId}`}` : 'Mang đi') },
        { title: 'Khách', dataIndex: 'guestCount', className: 'num' },
        { title: 'Trạng thái', dataIndex: 'status', render: (v) => <StatusTag map={ORDER_STATUS} value={v} /> },
      ]} />
      <LoadMore page={page} unit="đơn" />
    </>
  )
}

/** Lịch sử đặt bàn của một khách, mới nhất trước. */
function CustomerReservations({ customerId }) {
  const page = usePaged('reservations', { customerId, sort: 'desc' }, { limit: 8 })
  const tables = byId(useCol('tables').data)
  return (
    <>
      <Table size="small" rowKey="id" loading={page.isLoading} dataSource={page.rows} pagination={false} columns={[
        { title: 'Giờ hẹn', dataIndex: 'time', render: fmtDateTime },
        { title: 'Bàn', render: (_, r) => r.tableIds.map((id) => tables[id]?.code).filter(Boolean).join(', ') || 'Chưa gán' },
        { title: 'Khách', dataIndex: 'guestCount', className: 'num' },
        { title: 'Trạng thái', dataIndex: 'status', render: (v) => <StatusTag map={RES_STATUS} value={v} /> },
      ]} />
      <LoadMore page={page} unit="lượt đặt" />
    </>
  )
}

/** Đánh giá: lọc ở máy chủ, mới nhất trước, tải từng trang (phân trang theo con trỏ). */
function ReviewsTab() {
  const { data: itemsList } = useCol('items')
  const items = byId(itemsList)
  const crud = useCrud('reviews', 'đánh giá')
  const run = useRun()
  const [replying, setReplying] = useState(null) // { review, text }
  const [q, setQ] = useState('')
  const [rating, setRating] = useState([])
  const [item, setItem] = useState()
  const [hidden, setHidden] = useState()
  const [range, setRange] = useState(null)
  const page = usePaged('reviews', { q: useDebounced(q.trim()), rating, itemId: item, hidden, ...dayRange(range) })

  return (
    <>
      <Toolbar onReset={() => { setQ(''); setRating([]); setItem(); setHidden(); setRange(null) }}>
        <Input allowClear prefix={<Search size={16} />} placeholder="Nội dung, tên khách" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select mode="multiple" allowClear placeholder="Số sao" value={rating} onChange={setRating} options={[5, 4, 3, 2, 1].map((n) => ({ value: n, label: `${n} sao` }))} style={{ minWidth: 160 }} />
        <Select allowClear showSearch={{ optionFilterProp: 'label' }} placeholder="Món" value={item} onChange={setItem} options={itemsList.map((i) => ({ value: i.id, label: i.name }))} />
        <Select allowClear placeholder="Hiển thị" value={hidden} onChange={setHidden} options={[{ value: false, label: 'Đang hiện' }, { value: true, label: 'Đã ẩn' }]} />
        <DatePicker.RangePicker value={range} onChange={setRange} format="DD/MM/YYYY" />
      </Toolbar>
      <Table rowKey="id" loading={page.isLoading} dataSource={page.rows} scroll={{ x: 900 }} pagination={false} columns={[
        { title: 'Ngày', dataIndex: 'createdAt', render: fmtDate, width: 110 },
        { title: 'Khách', dataIndex: 'customerName' },
        { title: 'Món', render: (_, r) => items[r.itemId]?.name },
        { title: 'Sao', dataIndex: 'rating', render: (v) => <Rate disabled value={v} style={{ fontSize: 14 }} />, width: 150 },
        { title: 'Nội dung', dataIndex: 'comment', render: (v, r) => <>{v}{r.hidden && <Tag style={{ marginLeft: 6 }}>Đã ẩn</Tag>}{r.reply && <div className="muted">Nhà hàng trả lời: {r.reply}</div>}</> },
        { title: '', width: 170, render: (_, r) => <RowActions extra={<>
          <Button size="small" onClick={() => setReplying({ review: r, text: r.reply ?? '' })}>{r.reply ? 'Sửa trả lời' : 'Trả lời'}</Button>
          <Button size="small" onClick={() => crud.save(r, { hidden: !r.hidden })}>{r.hidden ? 'Hiện' : 'Ẩn'}</Button>
        </>} /> },
      ]} />
      <LoadMore page={page} unit="đánh giá" />
      {replying && (
        <Modal open title={`Trả lời ${replying.review.customerName ?? 'khách'}`} okText="Lưu" cancelText="Đóng" confirmLoading={run.pending} onCancel={() => setReplying(null)}
          onOk={() => run(() => api.replyReview(replying.review.id, replying.text.trim()), 'Đã lưu trả lời').then(() => setReplying(null), () => {})}>
          <p className="muted">"{replying.review.comment || 'Không có nhận xét'}"</p>
          <Input.TextArea rows={3} maxLength={1000} value={replying.text} onChange={(e) => setReplying((x) => ({ ...x, text: e.target.value }))} placeholder="Để trống để xóa câu trả lời" />
        </Modal>
      )}
    </>
  )
}
