import { Button, Empty, Form, Input, Modal, Popconfirm, Rate, Select, Table, Tabs, Tag } from 'antd'
import { CalendarDays, Clock, Monitor, Pencil, ReceiptText, Smartphone, UserRound, Users } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import PasswordInput from '@/components/common/PasswordInput'
import { confirmRule, passwordRule } from '@/utils/password'
import { api } from '@/services/api'
import { byId, useApiQuery, useCol, usePaged, useRun } from '@/hooks/useApi'
import { useCustomer } from '@/stores/authStore'
import { LoadMore, StatusTag } from '@/components/common/ui'
import { RES_STATUS } from '@/constants'
import { dayjs, fmtDateTime, money } from '@/utils/format'
import { TIERS, tierOf } from '@/pages/staff/CustomersPage'
import * as R from '@/utils/rules'

const NEXT_TIER = { BRONZE: ['SILVER', 200], SILVER: ['GOLD', 500] }
const card = 'rounded-site border border-brand-100 bg-white p-4 sm:p-5'

export default function AccountPage() {
  const me = useCustomer()
  const [params, setParams] = useSearchParams()
  // Hồ sơ mới nhất từ máy chủ (điểm đổi sau mỗi lần thanh toán); phiên đăng nhập chỉ là bản lúc đăng nhập
  const fresh = useCol('users', { enabled: !!me }).data[0]
  if (!me) return <Navigate to="/login" replace />
  const u = fresh ?? me
  const tabs = [
    { key: 'reservations', label: 'Đặt bàn', children: <MyReservations /> },
    { key: 'orders', label: 'Lịch sử ăn', children: <MyOrders /> },
    { key: 'points', label: 'Điểm thưởng', children: <MyPoints points={u.points} /> },
    { key: 'profile', label: 'Thông tin', children: <div className="grid gap-6 lg:grid-cols-2"><Profile me={u} /><ChangePassword /></div> },
    { key: 'sessions', label: 'Thiết bị', children: <Sessions /> },
  ]
  const tab = tabs.some((t) => t.key === params.get('tab')) ? params.get('tab') : tabs[0].key
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:py-12">
      <Header u={u} />
      <Tabs className="mt-6" activeKey={tab} onChange={(t) => setParams({ tab: t })} items={tabs} />
    </div>
  )
}

/** Tên, hạng thành viên và tiến độ lên hạng kế tiếp. */
function Header({ u }) {
  const tier = tierOf(u.points)
  const next = NEXT_TIER[tier]
  const pct = next ? Math.min(100, Math.round((u.points / next[1]) * 100)) : 100
  return (
    <section className="flex flex-wrap items-center gap-5 rounded-site bg-brand-700 p-5 text-white sm:p-6">
      <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-white text-brand-700"><UserRound size={30} aria-hidden="true" /></span>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-d4 font-extrabold">{u.fullName}</h1>
        <p className="text-s4 text-brand-100">{[u.email, u.phone].filter(Boolean).join(' · ')}</p>
      </div>
      <div className="w-full sm:w-72">
        <p className="flex items-baseline justify-between text-s4"><span>Hạng <b>{TIERS[tier][0]}</b></span><span className="tabular-nums"><b className="text-s2">{u.points}</b> điểm</span></p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-brand-900/40" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Tiến độ lên hạng">
          <div className="h-full rounded-full bg-white" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-1.5 text-s6 text-brand-100">{next ? `Còn ${next[1] - u.points} điểm để lên hạng ${TIERS[next[0]][0]}` : 'Bạn đang ở hạng cao nhất'}</p>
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

/** Lịch sử ăn: mỗi trang 5 lần ăn, máy chủ gói sẵn hóa đơn, món và đánh giá của khách. */
function MyOrders() {
  const run = useRun()
  const nav = useNavigate()
  const page = usePaged('myOrders', {}, { limit: 5 })
  const items = byId(useCol('items').data)
  const [rating, setRating] = useState(null)
  if (!page.isLoading && !page.rows.length) {
    return <Empty description="Chưa có lần ăn nào. Đăng nhập rồi bấm Vào bàn (nhập tên bàn) khi ăn tại quán để đơn lưu vào đây."><Button onClick={() => nav('/menu')}>Xem thực đơn</Button></Empty>
  }
  return (
    <div className="space-y-3">
      {page.rows.map(({ order, bill, lines, reviews }) => (
        <OrderCard key={order.id} order={order} bill={bill} items={items} onRate={setRating}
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

/** Một lần ăn: ngày, số hóa đơn, tổng, link hóa đơn; đánh giá từng món (sửa được trong 7 ngày). */
function OrderCard({ order, bill, lines, items, reviewOf, onRate }) {
  return (
    <article className={card}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-100 pb-3">
        <div>
          <p className="flex items-center gap-2 font-semibold text-ink"><CalendarDays size={16} aria-hidden="true" />{fmtDateTime(order.openedAt)}</p>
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

const POINT_REASON = { EARN: 'Tích điểm', REDEEM: 'Dùng điểm', VOID_EARN: 'Thu lại do hủy hóa đơn', VOID_REDEEM: 'Hoàn điểm do hủy hóa đơn' }

function MyPoints({ points }) {
  const q = useApiQuery({ queryKey: ['db', 'myPoints'], queryFn: api.myPoints })
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className={card}><p className="text-s5 text-ink-soft">Điểm hiện có</p><p className="text-d3 font-extrabold text-brand-800 tabular-nums">{points}</p></div>
        <div className={card}><p className="text-s5 text-ink-soft">Quy đổi</p><p className="text-s3 font-semibold text-ink">1 điểm = 1.000đ khi thanh toán</p></div>
        <div className={card}><p className="text-s5 text-ink-soft">Tích lũy</p><p className="text-s3 font-semibold text-ink">10.000đ thanh toán = 1 điểm</p></div>
      </div>
      <Table rowKey={(r, i) => `${r.billId}-${r.reason}-${i}`} loading={q.isLoading} dataSource={q.data ?? []} pagination={{ hideOnSinglePage: true, pageSize: 10 }} scroll={{ x: 520 }} columns={[
        { title: 'Thời gian', dataIndex: 'createdAt', render: fmtDateTime },
        { title: 'Nội dung', dataIndex: 'reason', render: (v) => POINT_REASON[v] ?? v },
        { title: 'Hóa đơn', dataIndex: 'billNo' },
        { title: 'Điểm', dataIndex: 'delta', className: 'num', render: (v) => <b style={{ color: v > 0 ? '#15803d' : '#b91c1c' }}>{v > 0 ? `+${v}` : v}</b> },
      ]} locale={{ emptyText: 'Chưa có giao dịch điểm' }} />
    </div>
  )
}

function ChangePassword() {
  const run = useRun()
  const [form] = Form.useForm()
  return (
    <section className={card}>
      <h2 className="mb-4 text-s2 font-bold text-ink">Đổi mật khẩu</h2>
      <Form form={form} layout="vertical" requiredMark={false}
        onFinish={({ oldPassword, newPassword }) => run(() => api.changePassword(oldPassword, newPassword), 'Đã đổi mật khẩu, các thiết bị khác đã bị đăng xuất').then(() => form.resetFields(), () => {})}>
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
    ['Món bạn thích', tagList(me.likeTagIds)], ['Dị ứng', tagList(me.allergyTagIds)]]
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
            onFinish={({ fullName, phone, likeTagIds, allergyTagIds }) => run(() => api.update('users', me.id, { fullName: fullName.trim(), phone: phone.trim(), likeTagIds, allergyTagIds }), 'Đã lưu thông tin').then(() => setEditing(false), () => {})}>
            <Form.Item name="fullName" label="Họ tên" rules={R.name('Họ tên', 100)}><Input maxLength={100} autoComplete="name" /></Form.Item>
            <Form.Item name="phone" label="Số điện thoại" rules={R.phone()}><Input maxLength={10} inputMode="tel" autoComplete="tel" /></Form.Item>
            <Form.Item name="email" label="Email" extra="Email dùng để đăng nhập, không đổi được"><Input disabled /></Form.Item>
            <Form.Item name="likeTagIds" label="Món bạn thích" extra="Trợ lý AI dùng để gợi ý món"><Select mode="multiple" options={opts} optionFilterProp="label" maxCount={10} /></Form.Item>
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

/** Tên ngắn gọn từ User-Agent, ví dụ "Chrome trên Windows". */
// Thứ tự quan trọng: UA của Edge, Opera có chữ "Chrome"; UA của Chrome có chữ "Safari".
const BROWSERS = [[/Edg\//, 'Edge'], [/OPR\//, 'Opera'], [/Chrome\//, 'Chrome'], [/Firefox\//, 'Firefox'], [/Safari\//, 'Safari']]
const SYSTEMS = [[/iPhone|iPad/, 'iPhone'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Mac OS/, 'macOS'], [/Linux/, 'Linux']]
const pick = (list, ua, fallback) => list.find(([re]) => re.test(ua))?.[1] ?? fallback

function deviceName(ua = '') {
  return { name: `${pick(BROWSERS, ua, 'Trình duyệt')} trên ${pick(SYSTEMS, ua, 'máy không rõ')}`, mobile: /iPhone|iPad|Android/.test(ua) }
}

/** Phiên đăng nhập thật (refresh token còn hiệu lực trong Redis); đăng xuất từ xa từng thiết bị. */
function Sessions() {
  const run = useRun()
  const q = useApiQuery({ queryKey: ['db', 'sessions'], queryFn: api.sessions })
  const list = q.data ?? []
  const others = list.filter((s) => !s.current)
  return (
    <section className={`${card} max-w-2xl`}>
      <ul className="list-none divide-y divide-brand-100 p-0">
        {list.map((s) => {
          const d = deviceName(s.device)
          const Icon = d.mobile ? Smartphone : Monitor
          return (
            <li key={s.id} className="flex items-center gap-3 py-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700"><Icon size={19} aria-hidden="true" /></span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink">{d.name}</p>
                <p className="text-s5 text-ink-soft">IP {s.ip || 'không rõ'} · đăng nhập {fmtDateTime(s.createdAt)}</p>
              </div>
              {s.current ? <Tag color="green">Thiết bị này</Tag> : <Button size="small" onClick={() => run(() => api.revokeSession(s.id), 'Đã đăng xuất thiết bị').catch(() => {})}>Đăng xuất</Button>}
            </li>
          )
        })}
      </ul>
      {others.length > 0 && <Button danger className="mt-3" onClick={() => run(() => Promise.all(others.map((s) => api.revokeSession(s.id))), 'Đã đăng xuất thiết bị khác').catch(() => {})}>Đăng xuất mọi thiết bị khác</Button>}
    </section>
  )
}
