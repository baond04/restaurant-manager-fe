import { BellRing, X } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ItemProgress, Money, QtyStepper, StatusPill } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api } from '@/services/api'
import { byId, useApiQuery, useCol, useCustomerRow, useRun } from '@/hooks/useApi'
import { useStaff } from '@/stores/authStore'
import { REQUEST_TYPE, TABLE_STATUS } from '@/constants'
import { fmtDateTime, fmtTime, since } from '@/utils/format'
import MoveTableDialog from '@/pages/staff/components/MoveTableDialog'

const PILL = { AVAILABLE: 'outline', RESERVED: 'soft', OCCUPIED: 'solid', CLEANING: 'soft', DISABLED: 'mute' }
const Stat = ({ k, v }) => <div><dt className="text-s6 text-ink-soft">{k}</dt><dd className="text-s3 font-semibold text-ink tabular-nums">{v}</dd></div>

/** Chi tiết một bàn: thông tin, yêu cầu, món đã gọi và thao tác. */
export default function TablePanel({ table: t, onClose }) {
  const { user, can } = useStaff()
  const run = useRun()
  const nav = useNavigate()
  const { data: tables } = useCol('tables')
  const { data: areas } = useCol('areas')
  const { data: floors } = useCol('floors')
  const { data: orders } = useCol('activeOrders', { refetchInterval: 2000, refetchOnWindowFocus: true, refetchIntervalInBackground: true })
  const { data: lines } = useCol('activeLines', { refetchInterval: 2000, refetchOnWindowFocus: true, refetchIntervalInBackground: true })
  const { data: reqs } = useCol('serviceRequests')
  const items = byId(useCol('items').data)
  const [guests, setGuests] = useState(2)
  const [phone, setPhone] = useState('')
  const [moving, setMoving] = useState(false)

  const floor = floors.find((f) => f.id === areas.find((a) => a.id === t.areaId)?.floorId)
  const o = orders.find((x) => x.tableId === t.id && x.status === 'OPEN')
  const who = useApiQuery({ queryKey: ['db', 'orderInfo', o?.id], queryFn: () => api.orderInfo(o.id), enabled: !!o }).data
  const ol = o ? lines.filter((l) => l.orderId === o.id) : []
  const customer = useCustomerRow(o?.customerId).data
  const live = ol.filter((l) => l.status !== 'CANCELLED')
  const total = live.reduce((s, l) => s + l.qty * l.unitPrice, 0)
  const tReqs = reqs.filter((r) => r.tableId === t.id && r.status !== 'DONE')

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
          {o ? <Stat k="Ngồi từ" v={fmtDateTime(o.openedAt)} /> : <Stat k="Trạng thái" v="Chưa mở" />}
        </dl>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
        {tReqs.map((r) => (
          <div key={r.id} className="flex items-center gap-3 rounded-panel bg-brand-700 p-3 text-white">
            <BellRing size={18} aria-hidden="true" />
            <span className="flex-1 text-s4 font-semibold">{REQUEST_TYPE[r.type]}<span className="ml-2 font-normal tabular-nums">{fmtTime(r.createdAt)}</span></span>
            {r.type === 'TRANSFERRED' && o && can('bill:pay') && <Button variant="inverse" size="sm" onClick={() => nav(`/staff/bills?pay=${o.id}&method=BANK_TRANSFER`)}>Kiểm tra, thu tiền</Button>}
            {can('request:handle') && <Button variant="inverse" size="sm" onClick={() => run(() => (r.status === 'OPEN' ? api.ackRequest(r.id, user.id) : api.doneRequest(r.id, user.id)), r.status === 'OPEN' ? 'Đã nhận' : 'Đã xong')}>{r.status === 'OPEN' ? 'Nhận' : 'Xong'}</Button>}
          </div>
        ))}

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

        {o && (
          <section className="rounded-panel bg-brand-50 p-4">
            {o.customerId
              ? <p className="text-s4 text-ink">Khách: <b>{customer?.fullName ?? `#${o.customerId}`}</b> · lưu lịch sử ăn</p>
              : can('order:create') && (
                <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(() => api.attachCustomer(o.id, phone.trim()), 'Đã gắn khách vào đơn').then(() => setPhone(''), () => {}) }}>
                  <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="SĐT khách có tài khoản" inputMode="tel" aria-label="Số điện thoại khách" className="h-9 bg-white" />
                  <Button size="sm" type="submit" disabled={!/^0\d{9}$/.test(phone.trim())}>Gắn khách</Button>
                </form>
              )}
          </section>
        )}

        {t.status === 'AVAILABLE' && can('table:operate') && (
          <section className="space-y-3 rounded-panel bg-brand-50 p-4">
            <div className="flex items-center justify-between"><span className="text-s3 font-bold text-ink">Số khách</span><QtyStepper value={guests} min={1} onChange={(g) => setGuests(Math.min(g, t.seats + 4))} label="khách" /></div>
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="SĐT khách có tài khoản (không bắt buộc)" inputMode="tel" aria-label="Số điện thoại khách" className="h-9 bg-white" />
          </section>
        )}
      </div>

      <div className="shrink-0 space-y-2 border-t border-brand-100 p-4">
        {o && <div className="flex items-baseline justify-between pb-1"><span className="text-s4 text-ink-soft">Tạm tính</span><Money value={total} className="text-s1 font-extrabold text-brand-800" /></div>}
        {t.status === 'AVAILABLE' && can('table:operate') && <Button size="lg" className="w-full" loading={run.pending} disabled={!!phone.trim() && !/^0\d{9}$/.test(phone.trim())} onClick={() => run(() => api.openTable(t.id, { guestCount: guests, customerPhone: phone.trim() }), `Đã mở bàn ${t.code}`).then(() => setPhone(''), () => {})}>Mở bàn</Button>}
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
      </div>

      {moving && <MoveTableDialog open onOpenChange={setMoving} table={t} guestCount={o?.guestCount ?? 1} tables={tables} areas={areas} pending={run.pending} onMove={(to) => run(() => api.moveTable(o.id, to), 'Đã chuyển bàn').then(() => { setMoving(false); onClose?.() })} />}
    </div>
  )
}


/** Ai đang ngồi bàn: ngồi từ lúc nào, ai đặt hoặc ai vào bàn, nhân viên nào mở hoặc xác nhận. */
function WhoSits({ o, who }) {
  const guest = who?.reservationName
    ? <>{who.reservationName} · {who.reservationPhone}<span className="block text-s6 font-normal text-ink-soft">Đặt bàn trước, hẹn {fmtDateTime(who.reservationTime)}</span></>
    : who?.customerName
      ? <>{who.customerName}{who.customerPhone && ` · ${who.customerPhone}`}<span className="block text-s6 font-normal text-ink-soft">Khách có tài khoản</span></>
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
