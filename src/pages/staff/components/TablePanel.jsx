import { BellRing, CalendarPlus, Check, Pencil, X } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ItemProgress, Money, QtyStepper, StatusPill } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api } from '@/services/api'
import { useLiveInterval } from '@/services/realtime'
import { byId, useApiQuery, useCol, useCustomerRow, useRun } from '@/hooks/useApi'
import { useStaff } from '@/stores/authStore'
import { REQUEST_TYPE, RES_STATUS, TABLE_STATUS } from '@/constants'
import { atSlot, busyWindow, RESERVATION_MINUTES, tableConflict } from '@/utils/booking'
import { cn } from '@/utils/cn'
import { dayjs, fmtDateTime, fmtTime, since } from '@/utils/format'
import { isEmail } from '@/utils/rules'
import MoveTableDialog from '@/pages/staff/components/MoveTableDialog'

const PILL = { AVAILABLE: 'outline', RESERVED: 'soft', OCCUPIED: 'solid', CLEANING: 'soft', DISABLED: 'mute' }
const RES_TONE = { PENDING: 'soft', CONFIRMED: 'outline', SEATED: 'solid', COMPLETED: 'mute', CANCELLED: 'mute', NO_SHOW: 'mute' }
const Stat = ({ k, v }) => <div><dt className="text-s6 text-ink-soft">{k}</dt><dd className="text-s3 font-semibold text-ink tabular-nums">{v}</dd></div>

/** Chi tiết một bàn: thông tin, yêu cầu, lịch đặt trong ngày, món đã gọi và thao tác. */
export default function TablePanel({
  table: t,
  onClose,
  date,
  slot,
  isLive = true,
  dayReservations = [],
  canViewRes = false,
  canManageRes = false,
  onReturnLive,
  onBookTable,
  onEditReservation,
}) {
  const { user, can } = useStaff()
  const run = useRun()
  const nav = useNavigate()
  const liveInterval = useLiveInterval(15_000)
  const { data: tables } = useCol('tables')
  const { data: areas } = useCol('areas')
  const { data: floors } = useCol('floors')
  const { data: orders } = useCol('activeOrders', { refetchInterval: liveInterval, refetchOnWindowFocus: true })
  const { data: lines } = useCol('activeLines', { refetchInterval: liveInterval, refetchOnWindowFocus: true })
  const { data: reqs } = useCol('serviceRequests')
  const items = byId(useCol('items').data)
  const [guests, setGuests] = useState(2)
  const [email, setEmail] = useState('')
  const [linkResId, setLinkResId] = useState(null)
  const [moving, setMoving] = useState(false)
  const trimmedEmail = email.trim()
  const emailValid = !trimmedEmail || isEmail(trimmedEmail)
  const nearbyRes = isLive ? dayReservations.find((r) => r.status === 'CONFIRMED' && Math.abs(dayjs(r.time).diff(dayjs(), 'minute')) <= RESERVATION_MINUTES) : null

  const viewDate = date ? dayjs(date) : dayjs()
  const isToday = viewDate.isSame(dayjs(), 'day')
  const floor = floors.find((f) => f.id === areas.find((a) => a.id === t.areaId)?.floorId)
  const o = isToday ? orders.find((x) => x.tableId === t.id && x.status === 'OPEN') : null
  const who = useApiQuery({ queryKey: ['db', 'orderInfo', o?.id], queryFn: () => api.orderInfo(o.id), enabled: !!o }).data
  const ol = o ? lines.filter((l) => l.orderId === o.id) : []
  const customer = useCustomerRow(o?.customerId).data
  const live = ol.filter((l) => l.status !== 'CANCELLED')
  const total = live.reduce((s, l) => s + l.qty * l.unitPrice, 0)
  const tReqs = isToday ? reqs.filter((r) => r.tableId === t.id && r.status !== 'DONE') : []

  const slotAt = slot ? atSlot(viewDate, slot) : null
  const slotConflict = slotAt ? tableConflict(dayReservations, t.id, slotAt) : null
  const slotPast = slotAt ? slotAt.isBefore(dayjs().subtract(15, 'minute')) : false
  const canBookNow = canManageRes && !slotConflict && !slotPast

  return (
    <div className="flex h-full flex-col bg-white font-sans">
      <div className="shrink-0 bg-brand-50 px-5 pt-4 pb-4">
        <div className="flex items-center gap-2">
          <h2 className="text-s1 font-extrabold text-ink tabular-nums">Bàn {t.code}</h2>
          <StatusPill map={TABLE_STATUS} value={t.status} tone={PILL[t.status]} />
          {onClose && <Button variant="ghost" size="icon-sm" aria-label="Bỏ chọn bàn" className="ml-auto" onClick={onClose}><X size={18} aria-hidden="true" /></Button>}
        </div>
        <dl className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1.4fr)] gap-3">
          <Stat k="Tầng" v={floor?.name} />
          <Stat k="Số chỗ" v={t.seats} />
          {o ? <Stat k="Ngồi từ" v={fmtDateTime(o.openedAt)} /> : <Stat k="Trạng thái" v={TABLE_STATUS[t.status]?.[0] ?? 'Chưa mở'} />}
        </dl>
        {!isLive && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-control border border-brand-200 bg-white px-3 py-1.5 text-s6 text-brand-900">
            <span>Đang xem lịch <b>{viewDate.format('DD/MM/YYYY')}{slot ? ` · ${slot}` : ''}</b></span>
            {onReturnLive && <button type="button" onClick={onReturnLive} className="cursor-pointer font-semibold text-brand-700 underline hover:text-brand-900">Về hiện tại</button>}
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
        {isLive && tReqs.map((r) => (
          <div key={r.id} className="flex items-center gap-3 rounded-panel bg-brand-700 p-3 text-white">
            <BellRing size={18} aria-hidden="true" />
            <span className="flex-1 text-s4 font-semibold">{REQUEST_TYPE[r.type]}<span className="ml-2 font-normal tabular-nums">{fmtTime(r.createdAt)}</span></span>
            {r.type === 'TRANSFERRED' && o && can('bill:pay') && <Button variant="inverse" size="sm" onClick={() => nav(`/staff/bills?pay=${o.id}&method=BANK_TRANSFER`)}>Kiểm tra, thu tiền</Button>}
            {can('request:handle') && <Button variant="inverse" size="sm" onClick={() => run(() => (r.status === 'OPEN' ? api.ackRequest(r.id, user.id) : api.doneRequest(r.id, user.id)), r.status === 'OPEN' ? 'Đã nhận' : 'Đã xong')}>{r.status === 'OPEN' ? 'Nhận' : 'Xong'}</Button>}
          </div>
        ))}

        {/* Lịch đặt của bàn trong ngày đang xem (Phục vụ chỉ thấy khung giờ bận, Quản lý/Quản trị thấy đầy đủ + thao tác xếp bàn) */}
        <section>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-s3 font-bold text-ink">
              Lịch đặt {isToday ? 'hôm nay' : viewDate.format('DD/MM')}
              <span className="ml-1.5 text-s5 font-medium text-ink-soft tabular-nums">{dayReservations.length}</span>
            </h3>
            {canManageRes && onBookTable && (
              <Button size="sm" variant="outline" onClick={() => onBookTable({ date: viewDate, slot: !slotPast ? slot : undefined, tableIds: [t.id] })}>
                <CalendarPlus size={14} aria-hidden="true" />Đặt bàn
              </Button>
            )}
          </div>
          {!dayReservations.length ? (
            <p className="rounded-panel bg-brand-50 p-3.5 text-center text-s5 text-ink-soft">Chưa có lượt đặt trong ngày</p>
          ) : (
            <ul className="list-none space-y-2 p-0">
              {dayReservations.map((r) => {
                const matchSlot = slotConflict?.id === r.id
                return (
                  <li key={r.id} className={cn('rounded-panel border p-3 text-s5', matchSlot ? 'border-brand-700 bg-brand-100/60' : 'border-brand-100 bg-brand-50/70')}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-brand-900 tabular-nums">{busyWindow(r.time)}</span>
                      {canViewRes && !r.anonymous ? <StatusPill map={RES_STATUS} value={r.status} tone={RES_TONE[r.status]} /> : <span className="text-s6 font-medium text-brand-800">Đã đặt</span>}
                    </div>
                    {canViewRes && !r.anonymous ? (
                      <>
                        <p className="mt-1 font-semibold text-ink">{r.guestName} · {r.guestCount} khách</p>
                        {r.guestPhone && <p className="text-s6 text-ink-soft tabular-nums">{r.guestPhone}</p>}
                        {r.note && <p className="mt-1 text-s6 text-ink-soft">{r.note}</p>}
                        {canManageRes && ['PENDING', 'CONFIRMED'].includes(r.status) && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {r.status === 'CONFIRMED' && (
                              <Button size="sm" onClick={() => run(() => api.setReservationStatus(r.id, 'SEATED'), 'Đã nhận bàn')}>
                                <Check size={13} aria-hidden="true" />Nhận bàn
                              </Button>
                            )}
                            {onEditReservation && (
                              <Button size="sm" variant="outline" onClick={() => onEditReservation(r)}>
                                <Pencil size={13} aria-hidden="true" />Sửa
                              </Button>
                            )}
                            <Button size="sm" variant="ghost" className="text-danger" onClick={() => run(() => api.setReservationStatus(r.id, 'CANCELLED'), 'Đã hủy lượt đặt')}>
                              Hủy
                            </Button>
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="mt-1 text-s6 text-ink-soft">Bàn đã được khách giữ trong khung giờ này</p>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {o && <WhoSits o={o} who={who} />}

        {o && (
          <section>
            <div className="mb-3 flex items-baseline justify-between">
              <h3 className="text-s3 font-bold text-ink">Món đã gọi</h3>
              <span className="text-s5 text-ink-soft tabular-nums">{live.length} món</span>
            </div>
            {!ol.length && <p className="rounded-panel bg-brand-50 p-4 text-center text-s4 text-ink-soft">Chưa gọi món</p>}
            <ul className="list-none space-y-3 p-0">
              {ol.map((l) => (
                <li key={l.id}>
                  <p className="mb-1 flex justify-between gap-3 text-s4 text-ink"><span className={l.status === 'CANCELLED' ? 'text-ink-soft line-through' : 'font-medium'}>{l.qty} × {items[l.itemId]?.name}</span><Money value={l.qty * l.unitPrice} className="font-medium" /></p>
                  {l.note && <p className="mb-1 text-s5 text-ink-soft">{l.note}</p>}
                  <ItemProgress status={l.status} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {isLive && o && (
          <section className="rounded-panel bg-brand-50 p-4">
            {o.customerId
              ? (
                <p className="text-s4 text-ink">
                  Khách: <b>{customer?.fullName ?? who?.customerName ?? `#${o.customerId}`}</b>
                  {(customer?.email ?? who?.customerEmail) && <span className="text-ink-soft"> · {customer?.email ?? who?.customerEmail}</span>}
                  <span className="mt-0.5 block text-s6 text-ink-soft">Đã gắn tài khoản · lưu lịch sử đặt bàn, gọi món & hóa đơn</span>
                </p>
              )
              : can('order:create') && (
                <form className="space-y-1.5" onSubmit={(e) => { e.preventDefault(); run(() => api.attachCustomer(o.id, { email: trimmedEmail }), 'Đã gắn khách vào đơn').then(() => setEmail(''), () => {}) }}>
                  <div className="flex gap-2">
                    <Input type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email khách có tài khoản" aria-label="Email khách có tài khoản" className="h-9 bg-white" />
                    <Button size="sm" type="submit" disabled={!trimmedEmail || !emailValid}>Gắn khách</Button>
                  </div>
                  {!emailValid && <p className="text-s6 text-danger">Email chưa đúng định dạng</p>}
                </form>
              )}
          </section>
        )}

        {isLive && t.status === 'AVAILABLE' && can('table:operate') && (
          <section className="space-y-3 rounded-panel bg-brand-50 p-4">
            <div className="flex items-center justify-between"><span className="text-s3 font-bold text-ink">Số khách</span><QtyStepper value={guests} min={1} onChange={(g) => setGuests(Math.min(g, t.seats + 4))} label="khách" /></div>
            <div className="space-y-1">
              <Input type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email khách có tài khoản (không bắt buộc)" aria-label="Email khách có tài khoản" className="h-9 bg-white" />
              {!emailValid && <p className="text-s6 text-danger">Email chưa đúng định dạng</p>}
              <p className="text-s6 text-ink-soft">Nếu khách có tài khoản, nhập email để lưu lịch sử bàn, gọi món và hóa đơn.</p>
            </div>
            {nearbyRes && (
              <label className="flex cursor-pointer items-center gap-2 text-s5 text-ink">
                <input type="checkbox" checked={linkResId === nearbyRes.id} onChange={(e) => setLinkResId(e.target.checked ? nearbyRes.id : null)} className="size-4 accent-brand-700" />
                <span>Gắn lượt đặt {fmtTime(nearbyRes.time)} · {nearbyRes.guestName}</span>
              </label>
            )}
          </section>
        )}
      </div>

      <div className="shrink-0 space-y-2 border-t border-brand-100 p-4">
        {isLive ? (
          <>
            {o && <div className="flex items-baseline justify-between pb-1"><span className="text-s4 text-ink-soft">Tạm tính</span><Money value={total} className="text-s1 font-extrabold text-brand-800" /></div>}
            {t.status === 'AVAILABLE' && can('table:operate') && <Button size="lg" className="w-full" loading={run.pending} disabled={!emailValid} onClick={() => run(() => api.openTable(t.id, { guestCount: guests, reservationId: linkResId || null, customerEmail: trimmedEmail || null }), `Đã mở bàn ${t.code}`).then(() => { setEmail(''); setLinkResId(null) }, () => {})}>Mở bàn</Button>}
            {o && (
              <div className="grid grid-cols-2 gap-2">
                {can('order:create') && <Button size="lg" onClick={() => nav(`/staff/pos?table=${t.id}`)}>Gọi thêm</Button>}
                {can('bill:pay') && <Button size="lg" variant="secondary" onClick={() => nav(`/staff/bills?pay=${o.id}`)}>Thanh toán</Button>}
              </div>
            )}
            <div className="flex flex-wrap gap-2 [&>*]:flex-1">
              {o && can('table:operate') && <Button variant="outline" onClick={() => setMoving(true)}>Chuyển bàn</Button>}
              {o && can('table:operate') && ol.every((l) => l.status === 'CANCELLED') && <Button variant="outline" className="text-danger" onClick={() => run(() => api.cancelOrder(o.id), `Đã hủy mở bàn ${t.code}`)}>Hủy mở bàn</Button>}
              {t.status === 'OCCUPIED' && !o && can('table:operate') && <Button size="lg" onClick={() => run(() => api.setTableStatus(t.id, 'CLEANING'), `Bàn ${t.code} chuyển sang đang dọn`)}>Khách đã về (đã thanh toán)</Button>}
              {['CLEANING', 'RESERVED'].includes(t.status) && can('table:operate') && <Button size="lg" onClick={() => run(() => api.setTableStatus(t.id, 'AVAILABLE'), `Bàn ${t.code} đã trống`)}>{t.status === 'CLEANING' ? 'Dọn xong' : 'Bỏ giữ bàn'}</Button>}
            </div>
          </>
        ) : (
          <div className="flex flex-wrap gap-2 [&>*]:flex-1">
            {canBookNow && slot && onBookTable && (
              <Button size="lg" onClick={() => onBookTable({ date: viewDate, slot, tableIds: [t.id] })}>Xếp bàn lúc {slot}</Button>
            )}
            {onReturnLive && <Button size="lg" variant="outline" onClick={onReturnLive}>Về trạng thái hiện tại</Button>}
          </div>
        )}
      </div>

      {moving && <MoveTableDialog open onOpenChange={setMoving} table={t} guestCount={o?.guestCount ?? 1} tables={tables} areas={areas} pending={run.pending} onMove={(to) => run(() => api.moveTable(o.id, to), 'Đã chuyển bàn').then(() => { setMoving(false); onClose?.() })} />}
    </div>
  )
}


/** Ai đang ngồi bàn: ngồi từ lúc nào, ai đặt hoặc ai vào bàn, nhân viên nào mở hoặc xác nhận. */
function WhoSits({ o, who }) {
  const contact = [who?.customerEmail, who?.customerPhone].filter(Boolean).join(' · ')
  const guest = who?.reservationName
    ? <>{who.reservationName} · {who.reservationPhone}<span className="block text-s6 font-normal text-ink-soft">Đặt bàn trước, hẹn {fmtDateTime(who.reservationTime)}</span></>
    : who?.customerName
      ? <>{who.customerName}{contact && ` · ${contact}`}<span className="block text-s6 font-normal text-ink-soft">Khách có tài khoản</span></>
      : who?.webGuestName
        ? <>{who.webGuestName}<span className="block text-s6 font-normal text-ink-soft">Vào bàn trên web</span></>
        : <span className="font-normal text-ink-soft">Khách vãng lai</span>
  const rows = [['Ngồi từ', <>{fmtDateTime(o.openedAt)}<span className="ml-1 font-normal text-ink-soft">({since(o.openedAt)})</span></>], ['Khách', guest], ['Số khách', o.guestCount], ['Mở bàn', who?.openedBy ?? '…']]
  return (
    <section className="rounded-panel bg-brand-50 p-4">
      <h3 className="mb-2 text-s3 font-bold text-ink">Thông tin bàn</h3>
      <dl className="m-0 space-y-1.5">
        {rows.map(([k, v]) => <div key={k} className="grid grid-cols-[72px_minmax(0,1fr)] gap-2 text-s4"><dt className="text-ink-soft">{k}</dt><dd className="m-0 font-semibold text-ink">{v}</dd></div>)}
      </dl>
    </section>
  )
}
