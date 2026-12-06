import { Button, Empty, Form, Input, Modal, Popconfirm, Rate, Select, Tabs, Tag } from 'antd'
import { CalendarDays, Clock, Pencil, ReceiptText, UserRound, Users } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import PasswordInput from '@/components/common/PasswordInput'
import { confirmRule, passwordRule } from '@/utils/password'
import { api } from '@/services/api'
import { useLiveInterval } from '@/services/realtime'
import { byId, useCol, usePaged, useRun } from '@/hooks/useApi'
import { useCustomer } from '@/stores/authStore'
import { LoadMore, StatusTag } from '@/components/common/ui'
import { ITEM_STATUS, RES_STATUS } from '@/constants'
import { dayjs, fmtDateTime, money } from '@/utils/format'
import * as R from '@/utils/rules'

const card = 'rounded-site border border-brand-100 bg-white p-4 sm:p-5'

export default function AccountPage() {
  const me = useCustomer()
  const [params, setParams] = useSearchParams()
  // Hồ sơ mới nhất từ máy chủ; phiên đăng nhập chỉ là bản lúc đăng nhập
  const fresh = useCol('users', { enabled: !!me }).data[0]
  if (!me) return <Navigate to="/login" replace />
  const u = fresh ?? me
  const tabs = [
    { key: 'reservations', label: 'Đặt bàn', children: <MyReservations /> },
    { key: 'orders', label: 'Lịch sử ăn', children: <MyOrders /> },
    { key: 'profile', label: 'Thông tin', children: <div className="grid gap-6 lg:grid-cols-2"><Profile me={u} /><ChangePassword /></div> },
  ]
  const tab = tabs.some((t) => t.key === params.get('tab')) ? params.get('tab') : tabs[0].key
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:py-12">
      <Header u={u} />
      <Tabs className="mt-6" activeKey={tab} onChange={(t) => setParams({ tab: t })} items={tabs} />
    </div>
  )
}

/** Tên và thông tin liên hệ tài khoản. */
function Header({ u }) {
  return (
    <section className="flex flex-wrap items-center gap-5 rounded-site bg-brand-700 p-5 text-white sm:p-6">
      <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-white text-brand-700"><UserRound size={30} aria-hidden="true" /></span>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-d4 font-extrabold">{u.fullName}</h1>
        <p className="text-s4 text-brand-100">{[u.email, u.phone].filter(Boolean).join(' · ')}</p>
      </div>
    </section>
  )
}

/** Lượt đặt của khách, mới nhất trước (máy chủ chỉ trả lượt của chính khách). Còn hơn 2 giờ thì tự đổi được. */
function MyReservations() {
  const run = useRun()
  const nav = useNavigate()
  const page = usePaged('reservations', { sort: 'desc' }, { limit: 10 })
  const tables = byId(useCol('tables').data)
  if (!page.isLoading && !page.rows.length) {
    return <Empty description="Bạn chưa đặt bàn lần nào"><Button type="primary" onClick={() => nav('/booking')}>Đặt bàn</Button></Empty>
  }
  return (
    <div className="space-y-3">
      {page.rows.map((r) => {
        const upcoming = r.status === 'CONFIRMED' && dayjs(r.time).isAfter(dayjs())
        const editable = upcoming && dayjs(r.time).diff(dayjs(), 'minute') > 120
        return (
          <article key={r.id} className={`${card} flex flex-wrap items-center gap-4 ${upcoming ? 'border-brand-300' : ''}`}>
            <div className="flex w-16 shrink-0 flex-col items-center rounded-panel bg-brand-50 py-2 text-brand-800">
              <span className="text-s6 font-semibold uppercase">{dayjs(r.time).format('MMM')}</span>
              <span className="text-d4 leading-none font-extrabold tabular-nums">{dayjs(r.time).format('DD')}</span>
            </div>
            <div className="min-w-0 flex-1 space-y-1 text-s4">
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1 font-semibold text-ink">
                <span className="flex items-center gap-1.5"><Clock size={15} aria-hidden="true" />{dayjs(r.time).format('HH:mm, dddd')}</span>
                <span className="flex items-center gap-1.5"><Users size={15} aria-hidden="true" />{r.guestCount} khách</span>
                <span>Bàn {r.tableIds.map((id) => tables[id]?.code).join(', ')}</span>
              </p>
              {r.note && <p className="truncate text-ink-soft">{r.note}</p>}
            </div>
            <StatusTag map={RES_STATUS} value={r.status} />
            {upcoming && (
              <div className="flex gap-2">
                <Button icon={<Pencil size={15} />} disabled={!editable} title={editable ? undefined : 'Chỉ tự đổi được trước giờ hẹn hơn 2 giờ'} onClick={() => nav('/booking', { state: { edit: r } })}>Đổi</Button>
                <Popconfirm title="Hủy lượt đặt này?" okText="Hủy đặt bàn" cancelText="Không" okButtonProps={{ danger: true }} onConfirm={() => run(() => api.setReservationStatus(r.id, 'CANCELLED'), 'Đã hủy lượt đặt').catch(() => {})}>
                  <Button danger>Hủy</Button>
                </Popconfirm>
              </div>
            )}
          </article>
        )
      })}
      <LoadMore page={page} unit="lượt đặt" />
    </div>
  )
}

/** Lịch sử ăn: đơn đang phục vụ tại bàn (realtime) và các lần ăn đã thanh toán kèm hóa đơn, món, đánh giá. */
function MyOrders() {
  const run = useRun()
  const nav = useNavigate()
  const refetchInterval = useLiveInterval(30_000)
  const page = usePaged('myOrders', {}, { limit: 5, refetchInterval, refetchOnMount: 'always', refetchOnWindowFocus: true })
  const { data: activeOrders } = useCol('activeOrders', { refetchInterval })
  const { data: activeLines } = useCol('activeLines', { refetchInterval })
  const tables = byId(useCol('tables').data)
  const items = byId(useCol('items').data)
  const [rating, setRating] = useState(null)
  const openOrders = activeOrders.filter((o) => o.status === 'OPEN')
  if (!page.isLoading && !page.rows.length && !openOrders.length) {
    return <Empty description="Chưa có lần ăn nào. Khi đến quán, đọc email cho nhân viên khi mở bàn hoặc bấm Vào bàn (nhập tên bàn) để đơn lưu vào đây."><Button onClick={() => nav('/menu')}>Xem thực đơn</Button></Empty>
  }
  return (
    <div className="space-y-3">
      {openOrders.map((order) => (
        <ActiveOrderCard
          key={order.id}
          order={order}
          table={tables[order.tableId]}
          lines={activeLines.filter((l) => l.orderId === order.id && l.status !== 'CANCELLED')}
          items={items}
        />
      ))}
      {page.rows.map(({ order, bill, lines, reviews }) => (
        <OrderCard key={order.id} order={order} bill={bill} table={tables[order.tableId]} items={items} onRate={setRating}
          lines={lines.filter((l) => l.status !== 'CANCELLED')} reviewOf={(l) => reviews.find((r) => r.itemId === l.itemId)} />
      ))}
      <LoadMore page={page} unit="lần ăn" />
      {rating && (
        <ReviewModal itemName={items[rating.itemId]?.name} initial={rating.initial} onClose={() => setRating(null)}
          onSubmit={(v) => run(() => api.create('reviews', { orderId: rating.orderId, itemId: rating.itemId, rating: v.rating, comment: v.comment?.trim() ?? '' }), 'Cảm ơn bạn đã đánh giá').then(() => setRating(null), () => {})} />
      )}
    </div>
  )
}

/** Phiên bàn đang mở của khách (chưa thanh toán): hiện bàn đang ngồi và món đã gọi theo thời gian thực. */
function ActiveOrderCard({ order, table, lines, items }) {
  const subtotal = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0)
  return (
    <article className={`${card} border-brand-300 bg-brand-50/40`}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-100 pb-3">
        <div>
          <p className="flex items-center gap-2 font-semibold text-ink">
            <CalendarDays size={16} aria-hidden="true" />
            {table ? `Bàn ${table.code}` : 'Mang đi'} · {order.guestCount} khách
            <Tag color="orange">Đang phục vụ</Tag>
          </p>
          <p className="text-s5 text-ink-soft">Mở bàn lúc {fmtDateTime(order.openedAt)}</p>
        </div>
        <div className="text-right">
          <span className="block text-s6 text-ink-soft">Tạm tính</span>
          <b className="text-s2 text-brand-800 tabular-nums">{money(subtotal)}</b>
        </div>
      </header>
      {lines.length ? (
        <ul className="mt-2 list-none divide-y divide-brand-100/70 p-0">
          {lines.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-3 py-2 text-s4">
              <span className="min-w-0 truncate"><span className="text-ink-soft tabular-nums">{l.qty} ×</span> {items[l.itemId]?.name}</span>
              <span className="flex shrink-0 items-center gap-2">
                <StatusTag map={ITEM_STATUS} value={l.status} />
                <span className="tabular-nums text-ink-soft">{money(l.qty * l.unitPrice)}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-s5 text-ink-soft">Bàn đã mở, chưa có món được gọi.</p>
      )}
    </article>
  )
}

/** Một lần ăn: ngày, bàn, số hóa đơn, tổng, link hóa đơn; đánh giá từng món (sửa được trong 7 ngày). */
function OrderCard({ order, bill, table, lines, items, reviewOf, onRate }) {
  return (
    <article className={card}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-100 pb-3">
        <div>
          <p className="flex items-center gap-2 font-semibold text-ink">
            <CalendarDays size={16} aria-hidden="true" />
            {fmtDateTime(order.openedAt)}
            <span className="text-s5 font-medium text-brand-800">· {table ? `Bàn ${table.code}` : 'Mang đi'}</span>
          </p>
          <p className="text-s5 text-ink-soft">Hóa đơn {bill.billNo}{bill.status === 'VOID' && <Tag color="red" style={{ marginLeft: 8 }}>Đã hủy</Tag>}</p>
        </div>
        <div className="flex items-center gap-3">
          <b className="text-s2 text-brand-800 tabular-nums">{money(bill.total)}</b>
          <Link to={`/invoice/${bill.lookupToken}`} target="_blank" className="flex items-center gap-1 text-s5 font-semibold text-brand-700"><ReceiptText size={15} aria-hidden="true" />Hóa đơn</Link>
        </div>
      </header>
      <ul className="mt-2 list-none divide-y divide-brand-50 p-0">
        {lines.map((l) => {
          const done = reviewOf(l)
          const editable = done && dayjs(done.createdAt).add(7, 'day').isAfter(dayjs())
          return (
            <li key={l.id} className="flex items-center justify-between gap-3 py-2 text-s4">
              <span className="min-w-0 truncate"><span className="text-ink-soft tabular-nums">{l.qty} ×</span> {items[l.itemId]?.name}</span>
              {done ? (
                <span className="flex shrink-0 items-center gap-1">
                  <Rate disabled value={done.rating} style={{ fontSize: 13 }} />
                  {editable && <Button size="small" type="link" onClick={() => onRate({ orderId: order.id, itemId: l.itemId, initial: done })}>Sửa</Button>}
                </span>
              ) : bill.status === 'PAID' && <Button size="small" onClick={() => onRate({ orderId: order.id, itemId: l.itemId })}>Đánh giá</Button>}
            </li>
          )
        })}
      </ul>
    </article>
  )
}

/** Mỗi món trong mỗi đơn một đánh giá, sửa được trong 7 ngày; 1–2 sao phải ghi lý do (máy chủ kiểm lại). */
function ReviewModal({ itemName, initial, onClose, onSubmit }) {
  const [form] = Form.useForm()
  const rating = Form.useWatch('rating', form)
  return (
    <Modal open title={`Đánh giá ${itemName}`} okText="Gửi" cancelText="Hủy" onCancel={onClose} onOk={form.submit} destroyOnHidden>
      <Form form={form} layout="vertical" onFinish={onSubmit} initialValues={{ rating: initial?.rating ?? 5, comment: initial?.comment }}>
        <Form.Item name="rating" label="Số sao" rules={[{ required: true, message: 'Chọn số sao' }]}><Rate allowClear={false} /></Form.Item>
        <Form.Item name="comment" label={rating <= 2 ? 'Lý do (bắt buộc, ít nhất 10 ký tự)' : 'Nhận xét'} dependencies={['rating']}
          rules={rating <= 2 ? [{ required: true, whitespace: true, message: 'Cho nhà hàng biết lý do' }, { min: 10, message: 'Ít nhất 10 ký tự' }, ...R.text(1000)] : R.text(1000)}>
          <Input.TextArea rows={3} maxLength={1000} showCount placeholder="Món có hợp khẩu vị không, phần ăn, cách trình bày" />
        </Form.Item>
      </Form>
    </Modal>
  )
}

function ChangePassword() {
  const run = useRun()
  const [form] = Form.useForm()
  return (
    <section className={card}>
      <h2 className="mb-4 text-s2 font-bold text-ink">Đổi mật khẩu</h2>
      <Form form={form} layout="vertical" requiredMark={false}
        onFinish={({ oldPassword, newPassword }) => run(() => api.changePassword(oldPassword, newPassword), 'Đã đổi mật khẩu').then(() => form.resetFields(), () => {})}>
        <Form.Item name="oldPassword" label="Mật khẩu hiện tại" rules={[{ required: true, message: 'Nhập mật khẩu hiện tại' }]}><Input.Password autoComplete="current-password" /></Form.Item>
        <Form.Item name="newPassword" label="Mật khẩu mới" dependencies={['oldPassword']} rules={[{ required: true, message: 'Nhập mật khẩu mới' }, passwordRule,
          ({ getFieldValue }) => ({ validator: (_, v) => (v && v === getFieldValue('oldPassword') ? Promise.reject(new Error('Mật khẩu mới phải khác mật khẩu cũ')) : Promise.resolve()) })]}>
          <PasswordInput />
        </Form.Item>
        <Form.Item name="confirm" label="Nhập lại mật khẩu mới" dependencies={['newPassword']} rules={[{ required: true, message: 'Nhập lại mật khẩu' }, confirmRule('newPassword')]}>
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        <Button htmlType="submit" loading={run.pending}>Đổi mật khẩu</Button>
      </Form>
    </section>
  )
}

/** Hồ sơ: mặc định chỉ xem; bấm Sửa để đổi họ tên, số điện thoại, món thích, dị ứng. */
function Profile({ me }) {
  const run = useRun()
  const [editing, setEditing] = useState(false)
  const { data: tags } = useCol('tags')
  const opts = tags.map((t) => ({ value: t.id, label: t.name }))
  const names = (ids) => (ids ?? []).map((id) => tags.find((t) => t.id === id)?.name).filter(Boolean)
  const tagList = (ids) => (names(ids).length ? <span className="flex flex-wrap gap-1">{names(ids).map((n) => <Tag key={n} bordered={false}>{n}</Tag>)}</span> : <span className="text-ink-soft">Chưa chọn</span>)
  const rows = [['Họ tên', me.fullName], ['Số điện thoại', me.phone || <span className="text-ink-soft">Chưa có</span>], ['Email', me.email],
    ['Dị ứng', tagList(me.allergyTagIds)]]
  return (
    <section className={card}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-s2 font-bold text-ink">Thông tin cá nhân</h2>
        {!editing && <Button icon={<Pencil size={15} aria-hidden="true" />} onClick={() => setEditing(true)}>Sửa</Button>}
      </div>
      {!editing
        ? (
          <dl className="m-0 divide-y divide-brand-100">
            {rows.map(([k, v]) => <div key={k} className="grid grid-cols-[120px_minmax(0,1fr)] gap-3 py-2.5 text-s4"><dt className="text-ink-soft">{k}</dt><dd className="m-0 font-medium text-ink">{v}</dd></div>)}
          </dl>
        )
        : (
          <Form layout="vertical" initialValues={me} requiredMark={false}
            onFinish={({ fullName, phone, allergyTagIds }) => run(() => api.update('users', me.id, { fullName: fullName.trim(), phone: phone.trim(), allergyTagIds }), 'Đã lưu thông tin').then(() => setEditing(false), () => {})}>
            <Form.Item name="fullName" label="Họ tên" rules={R.name('Họ tên', 100)}><Input maxLength={100} autoComplete="name" /></Form.Item>
            <Form.Item name="phone" label="Số điện thoại" rules={R.phone()}><Input maxLength={10} inputMode="tel" autoComplete="tel" /></Form.Item>
            <Form.Item name="email" label="Email" extra="Email dùng để đăng nhập, không đổi được"><Input disabled /></Form.Item>
            <Form.Item name="allergyTagIds" label="Dị ứng" extra="Món có thành phần này sẽ không được gợi ý"><Select mode="multiple" optionFilterProp="label" options={opts.filter((o) => tags.find((t) => t.id === o.value)?.type === 'INGREDIENT')} /></Form.Item>
            <div className="flex gap-2">
              <Button type="primary" htmlType="submit" loading={run.pending}>Lưu</Button>
              <Button onClick={() => setEditing(false)}>Hủy</Button>
            </div>
          </Form>
        )}
    </section>
  )
}
