import { useQuery } from '@tanstack/react-query'
import { Button, DatePicker, InputNumber, Result } from 'antd'
import { CalendarCheck, Info } from 'lucide-react'
import { useState } from 'react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router'
import { api } from '@/services/api'
import { byId, useCol, useRun } from '@/hooks/useApi'
import { useCustomer } from '@/stores/authStore'
import TablePicker, { TimeSelect } from '@/components/common/TablePicker'
import { atSlot, busyWindow, firstDay, LEAD_MINUTES, tableConflict } from '@/utils/booking'
import { dayjs, money } from '@/utils/format'

const MIN_GUESTS = 2
const MAX_GUESTS = 12
const VIP_MIN_GUESTS = 10
const clampGuests = (n) => Math.min(MAX_GUESTS, Math.max(MIN_GUESTS, Math.round(Number(n) || MIN_GUESTS)))

/** Một bước của trang đặt bàn: số thứ tự, tiêu đề, nội dung trong một thẻ. */
function Step({ n, title, children, hint }) {
  return (
    <section className="rounded-site border border-brand-100 bg-white p-5 sm:p-6">
      <h2 className="flex items-center gap-3 text-s2 font-bold text-ink">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-700 text-s5 font-bold text-white">{n}</span>{title}
      </h2>
      {hint && <p className="mt-1 ml-10 text-s5 text-ink-soft">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

/**
 * Đặt bàn (khách có hoặc không có tài khoản). Mở từ trang Tài khoản với state.edit là sửa lượt đặt đó
 * (máy chủ chỉ cho sửa khi còn hơn 2 giờ trước giờ hẹn).
 */
export default function BookingPage() {
  const me = useCustomer()
  const nav = useNavigate()
  const location = useLocation()
  const edit = location.state?.edit ?? null
  const [params] = useSearchParams() // ngày, giờ, số khách chọn sẵn từ thanh đặt bàn ở trang chủ
  const run = useRun()
  const { data: floors } = useCol('floors')
  const { data: areas } = useCol('areas')
  const { data: tables } = useCol('tables')
  const areaMap = byId(areas)
  const tmap = byId(tables)
  const [date, setDate] = useState(() => {
    if (edit) return dayjs(edit.time)
    const d = dayjs(params.get('date'))
    return params.get('date') && d.isValid() && !d.isBefore(firstDay(), 'day') ? d : firstDay()
  })
  const [guests, setGuests] = useState(() => clampGuests(edit?.guestCount ?? params.get('guests')))
  const [slot, setSlot] = useState(() => (edit ? dayjs(edit.time).format('HH:mm') : params.get('slot') ?? undefined))
  const [picked, setPicked] = useState(() => edit?.tableIds ?? [])
  const [done, setDone] = useState(null)

  // Khách không xem được lượt đặt của người khác: máy chủ chỉ trả bàn nào bận lúc nào trong ngày đã chọn
  const busy = useQuery({
    queryKey: ['availability', date.format('YYYY-MM-DD')],
    queryFn: () => api.availability(date.startOf('day').toISOString(), date.endOf('day').toISOString()),
    enabled: !!me,
  }).data ?? []

  if (!me) return <Navigate to="/login" state={{ from: `${location.pathname}${location.search}` }} replace />
  // Khi sửa, bỏ chính lượt đặt này ra khỏi danh sách bàn bận
  const mine = (b) => edit && edit.tableIds.includes(b.tableId) && dayjs(b.time).isSame(edit.time)
  const reservations = busy.filter((b) => !mine(b)).map((b, i) => ({ id: i, status: 'CONFIRMED', tableIds: [b.tableId], time: b.time }))

  const vip = (t) => areaMap[t.areaId]?.type === 'VIP_ROOM'
  const conflict = (t, s, d = date) => tableConflict(reservations, t.id, atSlot(d, s))
  const free = (t, s, d = date) => t.isActive && !conflict(t, s, d)
  const guestValid = typeof guests === 'number' && Number.isInteger(guests) && guests >= MIN_GUESTS && guests <= MAX_GUESTS
  const needSeats = guestValid ? guests : MIN_GUESTS
  const fullFor = (s, g) => tables.filter((t) => free(t, s) && (!vip(t) || g >= VIP_MIN_GUESTS)).reduce((n, t) => n + t.seats, 0) < g
  const seats = picked.reduce((s, id) => s + (tmap[id]?.seats || 0), 0)
  const vipArea = picked.map((id) => areaMap[tmap[id]?.areaId]).find((a) => a?.type === 'VIP_ROOM')
  const ready = slot && guestValid && seats >= needSeats

  const changeDate = (d) => { if (d) { setDate(d); setSlot(undefined); setPicked([]) } }
  const changeGuests = (g) => {
    setGuests(g)
    if (typeof g === 'number' && g >= MIN_GUESTS && g <= MAX_GUESTS) {
      if (slot && fullFor(slot, g)) setSlot(undefined)
      if (g < VIP_MIN_GUESTS && picked.some((id) => vip(tmap[id]))) setPicked([])
    }
  }

  const submit = () => {
    const body = { guestName: edit?.guestName ?? me.fullName ?? '', guestPhone: edit?.guestPhone ?? me.phone ?? '', note: edit?.note ?? '', guestCount: needSeats, time: atSlot(date, slot).toISOString(), tableIds: picked }
    run(() => (edit ? api.update('reservations', edit.id, body) : api.create('reservations', { ...body, customerId: me.id })), edit ? 'Đã đổi lượt đặt' : undefined)
      .then(setDone, () => {})
  }

  if (done) {
    return (
      <div className="wrap page">
        <Result status="success" icon={<CalendarCheck size={56} className="mx-auto text-brand-700" aria-hidden="true" />} title={edit ? 'Đã đổi lượt đặt bàn' : 'Đã đặt bàn'}
          subTitle={`${dayjs(done.time).format('HH:mm, DD/MM/YYYY')} · ${done.guestCount} khách · bàn ${done.tableIds.map((id) => tmap[id]?.code).join(', ')}. Nhà hàng giữ bàn 15 phút sau giờ hẹn.`}
          extra={[me && <Button key="a" type="primary" onClick={() => nav('/account?tab=reservations')}>Xem lượt đặt của tôi</Button>,
            !edit && <Button key="b" onClick={() => { setDone(null); setPicked([]); setSlot(undefined) }}>Đặt thêm</Button>]} />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <h1 className="text-d3 font-extrabold text-ink lg:text-d2">{edit ? 'Đổi lượt đặt bàn' : 'Đặt bàn'}</h1>
      <p className="mt-1 text-s3 text-ink-soft">{edit ? 'Đổi giờ, số khách hoặc bàn. Được tự đổi khi còn hơn 2 giờ trước giờ hẹn.' : 'Chọn giờ và bàn còn trống, nhà hàng giữ bàn 15 phút sau giờ hẹn.'}</p>
      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <Step n={1} title="Thời gian và số khách">
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="block text-s5 font-semibold text-ink-soft">Ngày
                <DatePicker className="mt-1.5" value={date} onChange={changeDate} format="DD/MM/YYYY" allowClear={false} style={{ width: '100%' }} size="large"
                  disabledDate={(d) => d.isBefore(firstDay(), 'day') || d.isAfter(dayjs().add(60, 'day'))} />
              </label>
              <label className="block text-s5 font-semibold text-ink-soft">Giờ đến
                <TimeSelect className="mt-1.5" size="large" value={slot} onChange={(s) => { setSlot(s); setPicked([]) }} aria-label="Giờ đến"
                  isPast={(s) => atSlot(date, s).isBefore(dayjs().add(LEAD_MINUTES, 'minute'))} disabledReason={(s) => (fullFor(s, needSeats) ? 'Hết chỗ' : null)} />
              </label>
              <label className="block text-s5 font-semibold text-ink-soft">Số khách ({MIN_GUESTS}–{MAX_GUESTS})
                <InputNumber className="mt-1.5" size="large" min={MIN_GUESTS} max={MAX_GUESTS} precision={0} value={guests}
                  onChange={changeGuests} onBlur={() => { const v = clampGuests(guests); if (v !== guests) changeGuests(v) }}
                  placeholder={`Nhập ${MIN_GUESTS}–${MAX_GUESTS}`} aria-label="Số khách" style={{ width: '100%' }} />
              </label>
            </div>
            {needSeats >= VIP_MIN_GUESTS && <p className="mt-3 flex items-center gap-2 text-s5 text-brand-800"><Info size={15} aria-hidden="true" />Từ {VIP_MIN_GUESTS} khách có thể chọn phòng VIP (có phụ thu và mức chi tối thiểu).</p>}
          </Step>

          <Step n={2} title="Chọn bàn" hint={slot ? `Chọn đủ ${needSeats} chỗ; có thể ghép nhiều bàn. Mỗi lượt giữ bàn 1 tiếng 15 phút (1 tiếng ăn + 15 phút dọn).` : null}>
            {slot ? (
              <TablePicker multiple needSeats={needSeats} floors={floors} areas={areas} tables={tables} value={picked} onChange={setPicked}
                disabledReason={(t) => { const c = conflict(t, slot); return c ? `Bận ${busyWindow(c.time)}` : vip(t) && needSeats < VIP_MIN_GUESTS ? `Từ ${VIP_MIN_GUESTS} khách` : null }} />
            ) : <p className="rounded-panel bg-brand-50 p-4 text-s4 text-ink-soft">Chọn giờ đến ở bước 1 để xem bàn còn trống.</p>}
          </Step>
        </div>

        <aside className="rounded-site border border-brand-200 bg-brand-50 p-5 lg:sticky lg:top-24">
          <h2 className="text-s2 font-bold text-ink">Lượt đặt của bạn</h2>
          <dl className="mt-4 space-y-2.5 text-s4">
            {[['Ngày', date.format('dddd, DD/MM/YYYY')], ['Giờ đến', slot ?? '—'], ['Số khách', guestValid ? guests : '—'], ['Bàn', picked.map((id) => tmap[id]?.code).join(', ') || '—']].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3"><dt className="text-ink-soft">{k}</dt><dd className="text-right font-semibold text-ink first-letter:uppercase">{v}</dd></div>
            ))}
            <div className="flex justify-between gap-3"><dt className="text-ink-soft">Số chỗ</dt><dd className={seats >= needSeats ? 'font-semibold text-ink' : 'font-semibold text-danger'}>{seats}/{needSeats}</dd></div>
            {vipArea && <>
              <div className="flex justify-between gap-3 border-t border-brand-200 pt-2.5"><dt className="text-ink-soft">Phụ thu phòng</dt><dd className="font-semibold">{vipArea.serviceFeePercent}%</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink-soft">Chi tối thiểu</dt><dd className="font-semibold">{money(vipArea.minSpend)}</dd></div>
            </>}
          </dl>
          <Button type="primary" size="large" block className="mt-5" disabled={!ready} loading={run.pending} onClick={submit}>{edit ? 'Lưu thay đổi' : 'Đặt bàn'}</Button>
          {!ready && <p className="mt-2 text-center text-s5 text-ink-soft">{!guestValid ? `Nhập số khách từ ${MIN_GUESTS} đến ${MAX_GUESTS}` : !slot ? 'Chọn giờ đến' : `Chọn thêm bàn cho đủ ${needSeats} chỗ`}</p>}
          {edit && <Button type="text" block className="mt-1" onClick={() => nav('/account?tab=reservations')}>Hủy, giữ lượt đặt cũ</Button>}
        </aside>
      </div>
    </div>
  )
}
