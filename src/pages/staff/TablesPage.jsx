import { DatePicker } from 'antd'
import { CalendarDays, Clock, LayoutGrid, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { PageLoader } from '@/components/data/EmptyState'
import { useCol, useDayReservations } from '@/hooks/useApi'
import { useStaff } from '@/stores/authStore'
import { REQUEST_TYPE, SEAT_FILTERS, seatBucket, TABLE_STATUS } from '@/constants'
import { atSlot, busyWindow, effectiveTableState, SLOTS, tableDayReservations } from '@/utils/booking'
import { cn } from '@/utils/cn'
import { dayjs, fmtTime, matches, since } from '@/utils/format'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import FloorMap from '@/pages/staff/components/FloorMap'
import ReservationModal from '@/pages/staff/components/ReservationModal'
import TablePanel from '@/pages/staff/components/TablePanel'
import TableTimeline from '@/pages/staff/components/TableTimeline'

const SWATCH = {
  AVAILABLE: 'border border-brand-300 bg-white',
  RESERVED: 'border border-dashed border-brand-700 bg-brand-200',
  OCCUPIED: 'bg-brand-700',
  CLEANING: 'border border-brand-300 bg-[repeating-linear-gradient(45deg,var(--color-brand-100)_0_3px,white_3px_6px)]',
}
const SEAT_OPTIONS = [{ value: 'all', label: 'Mọi số chỗ' }, ...SEAT_FILTERS.map(([value, label]) => ({ value, label }))]
const SLOT_OPTIONS = [{ value: 'live', label: 'Hiện tại' }, ...SLOTS.map((s) => ({ value: s, label: s }))]

export default function TablesPage() {
  const { can } = useStaff()
  const canViewRes = can('reservation:view')
  const canManageRes = can('reservation:manage')
  const { data: floors } = useCol('floors')
  const { data: areas } = useCol('areas')
  const { data: tables, isLoading } = useCol('tables')
  const { data: orders } = useCol('activeOrders')
  const { data: reqs } = useCol('serviceRequests')
  const [bookingModal, setBookingModal] = useState(null)
  const wide = useMediaQuery('(min-width: 1280px)')
  // Bộ lọc nằm trên URL: tải lại hoặc gửi link vẫn giữ nguyên (plan mục 3.3).
  const [sp, setSp] = useSearchParams()
  const set = (patch) => setSp((p) => { Object.entries(patch).forEach(([k, v]) => { if (v === null || v === undefined || v === '') p.delete(k); else p.set(k, v) }); return p }, { replace: true })

  const view = sp.get('view') === 'timeline' ? 'timeline' : 'map'
  const rawDate = sp.get('date')
  const viewDate = rawDate && dayjs(rawDate).isValid() ? dayjs(rawDate) : dayjs()
  const isToday = viewDate.isSame(dayjs(), 'day')
  const slot = sp.get('slot') || (!isToday && view === 'map' ? '18:00' : null)
  const isLive = view === 'map' && isToday && !slot

  const dayReservations = useDayReservations(viewDate, { canViewReservations: canViewRes })
  const activeRes = dayReservations.filter((r) => ['PENDING', 'CONFIRMED', 'SEATED'].includes(r.status)).sort((a, b) => a.time.localeCompare(b.time))

  if (isLoading) return <PageLoader className="min-h-full" />

  const selected = tables.find((t) => t.id === Number(sp.get('table')))
  const activeFloors = floors.filter((f) => f.isActive).sort((a, b) => a.level - b.level)
  const areaOf = (t) => areas.find((a) => a.id === t.areaId)
  const floorId = Number(sp.get('floor')) || (selected && areaOf(selected)?.floorId) || activeFloors[0]?.id
  const floorAreas = areas.filter((a) => a.floorId === floorId && a.isActive)
  const usable = tables.filter((t) => t.isActive)
  const floorTables = usable.filter((t) => floorAreas.some((a) => a.id === t.areaId))
  const status = sp.get('status'), seats = sp.get('seats'), q = sp.get('q') ?? ''
  const openReqs = isToday ? reqs.filter((r) => r.status !== 'DONE') : []

  const viewAt = !isLive && slot ? atSlot(viewDate, slot) : dayjs()
  const stateOf = (t) => effectiveTableState(t, { reservations: activeRes, orders: isToday ? orders : [], viewAt, isLive })

  const info = (t) => {
    const st = stateOf(t)
    let line2 = `${t.seats} chỗ`
    let title = `Bàn ${t.code} · ${t.seats} chỗ`
    if (st.status === 'OCCUPIED') {
      line2 = st.order ? since(st.order.openedAt, true) : 'Có khách'
      title = `Bàn ${t.code} đang có khách`
    } else if (st.conflict) {
      line2 = fmtTime(st.conflict.time)
      title = canViewRes && !st.conflict.anonymous
        ? `Bàn ${t.code} đặt ${busyWindow(st.conflict.time)} · ${st.conflict.guestName} (${st.conflict.guestCount} khách)`
        : `Bàn ${t.code} đã đặt ${busyWindow(st.conflict.time)}`
    } else if (st.upcoming) {
      line2 = `Đặt ${fmtTime(st.upcoming.time)}`
      title = canViewRes && !st.upcoming.anonymous
        ? `Bàn ${t.code} đang trống · Sắp đặt ${busyWindow(st.upcoming.time)} (${st.upcoming.guestName})`
        : `Bàn ${t.code} đang trống · Có lịch đặt ${busyWindow(st.upcoming.time)}`
    }
    return {
      status: st.status,
      line2,
      title,
      alert: openReqs.some((r) => r.tableId === t.id),
      dim: (status && st.status !== status) || (seats && seatBucket(t.seats) !== Number(seats)) || (q && !matches(q, t.code)),
    }
  }

  const dimmedIds = new Set(floorTables.filter((t) => info(t).dim).map((t) => t.id))
  const returnLive = () => set({ view: null, date: null, slot: null })
  const changeDate = (d) => {
    if (!d) return returnLive()
    const key = d.format('YYYY-MM-DD')
    const sameToday = d.isSame(dayjs(), 'day')
    if (view === 'map' && !sameToday && !sp.get('slot')) {
      set({ date: key, slot: '18:00' })
    } else {
      set({ date: sameToday && !sp.get('slot') && view === 'map' ? null : key })
    }
  }

  const selectedDayRes = selected ? tableDayReservations(activeRes, selected.id, viewDate) : []
  const panel = selected && (
    <TablePanel
      key={selected.id}
      table={selected}
      date={viewDate}
      slot={slot}
      isLive={isLive}
      dayReservations={selectedDayRes}
      canViewRes={canViewRes}
      canManageRes={canManageRes}
      onReturnLive={returnLive}
      onBookTable={canManageRes ? (prefill) => setBookingModal(prefill) : undefined}
      onEditReservation={canManageRes ? (r) => setBookingModal(r) : undefined}
      onClose={wide ? () => set({ table: null }) : undefined}
    />
  )

  return (
    <div className="flex h-full min-w-0 font-sans">
      <h1 className="sr-only">Sơ đồ bàn</h1>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 flex-col gap-2.5 border-b border-brand-100 bg-white px-4 py-3 lg:px-6">
          {/* Hàng 1: Tầng + Kiểu hiển thị + Xếp bàn */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div role="tablist" aria-label="Tầng" className="flex flex-wrap gap-1 rounded-control bg-brand-100 p-1">
              {activeFloors.map((f) => {
                const ts = usable.filter((t) => areaOf(t)?.floorId === f.id)
                const freeCount = ts.filter((t) => stateOf(t).status === 'AVAILABLE').length
                const on = f.id === floorId
                return (
                  <button key={f.id} type="button" role="tab" aria-selected={on} onClick={() => set({ floor: f.id })} className={cn('cursor-pointer rounded-lg px-3 py-1.5 text-s5 font-semibold transition focus-visible:outline-2 focus-visible:outline-brand-700', on ? 'bg-white text-brand-700 shadow-soft' : 'text-brand-800 hover:bg-brand-200/60')}>
                    {f.name}<span className="ml-1.5 font-medium tabular-nums">{freeCount}/{ts.length}</span>
                  </button>
                )
              })}
            </div>

            <div className="flex items-center gap-2">
              <div role="group" aria-label="Kiểu hiển thị" className="flex gap-1 rounded-control bg-brand-50 p-1">
                <button type="button" onClick={() => set({ view: null })} className={cn('flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-s5 font-semibold transition', view === 'map' ? 'bg-white text-brand-800 shadow-soft' : 'text-ink-soft hover:text-ink')}>
                  <LayoutGrid size={14} aria-hidden="true" />Sơ đồ
                </button>
                <button type="button" onClick={() => set({ view: 'timeline' })} className={cn('flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-s5 font-semibold transition', view === 'timeline' ? 'bg-white text-brand-800 shadow-soft' : 'text-ink-soft hover:text-ink')}>
                  <Clock size={14} aria-hidden="true" />Lịch giờ
                </button>
              </div>
              {canManageRes && (
                <Button size="sm" onClick={() => setBookingModal({ date: viewDate, slot: slot ?? undefined, tableIds: selected ? [selected.id] : [] })}>
                  <Plus size={15} aria-hidden="true" />Xếp bàn
                </Button>
              )}
            </div>
          </div>

          {/* Hàng 2: Thời gian xem (trái) + Lọc số chỗ / mã bàn (phải) */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <DatePicker
                allowClear={false}
                value={viewDate}
                onChange={changeDate}
                format="DD/MM/YYYY"
                style={{ width: 128, height: 36 }}
                presets={[
                  { label: 'Hôm nay', value: dayjs() },
                  { label: 'Ngày mai', value: dayjs().add(1, 'day') },
                ]}
              />
              {view === 'map' && (
                <Select
                  aria-label="Khung giờ xem"
                  className="h-9 w-28 text-s5"
                  value={isLive ? 'live' : (slot ?? 'live')}
                  onValueChange={(v) => {
                    if (v === 'live') return returnLive()
                    set({ slot: v, date: viewDate.format('YYYY-MM-DD') })
                  }}
                  options={isToday ? SLOT_OPTIONS : SLOT_OPTIONS.filter((o) => o.value !== 'live')}
                />
              )}
              {!isLive && (
                <Button size="sm" variant="outline" onClick={returnLive}>Về hiện tại</Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Select aria-label="Số chỗ" className="h-9 w-32 text-s5" value={seats ? Number(seats) : 'all'} onValueChange={(v) => set({ seats: v === 'all' ? null : v })} options={SEAT_OPTIONS} />
              <div className="relative w-32">
                <Search size={15} className="absolute top-2.5 left-2.5 text-brand-700" aria-hidden="true" />
                <Input value={q} onChange={(e) => set({ q: e.target.value })} placeholder="Mã bàn" aria-label="Tìm mã bàn" className="h-9 pl-8 text-s5" />
              </div>
            </div>
          </div>

          {/* Hàng 3: Lọc nhanh trạng thái + chỉ báo khung giờ đang xem */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {Object.keys(SWATCH).map((s) => {
                const on = status === s
                const count = floorTables.filter((t) => stateOf(t).status === s).length
                return (
                  <button key={s} type="button" aria-pressed={on} onClick={() => set({ status: on ? null : s })} className={cn('flex h-8 cursor-pointer items-center gap-2 rounded-full border px-3 text-s5 font-medium transition focus-visible:outline-2 focus-visible:outline-brand-700', on ? 'border-brand-700 bg-brand-100 text-brand-900' : 'border-transparent text-ink hover:bg-brand-50')}>
                    <span aria-hidden="true" className={cn('size-3.5 rounded', SWATCH[s])} />{TABLE_STATUS[s][0]}<span className="text-ink-soft tabular-nums">{count}</span>
                  </button>
                )
              })}
            </div>
            {!isLive && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-100 px-3 py-1 text-s6 font-semibold text-brand-900">
                <CalendarDays size={13} aria-hidden="true" />
                {view === 'timeline' ? `Lịch cả ngày ${viewDate.format('DD/MM/YYYY')}` : `Dự kiến lúc ${slot} · ${viewDate.format('DD/MM/YYYY')}`}
              </span>
            )}
          </div>
        </div>

        <div className="dot-grid min-h-0 flex-1 overflow-auto bg-brand-50 p-4 lg:p-6">
          {view === 'timeline' ? (
            <TableTimeline
              floorName={activeFloors.find((f) => f.id === floorId)?.name}
              date={viewDate}
              highlightSlot={slot}
              tables={floorTables}
              reservations={activeRes}
              orders={orders}
              selectedId={selected?.id}
              dimmedIds={dimmedIds}
              canViewRes={canViewRes}
              canManageRes={canManageRes}
              onSelectTable={(id) => set({ table: id, floor: floorId })}
              onBookSlot={canManageRes ? (t, s) => setBookingModal({ date: viewDate, slot: s, tableIds: [t.id] }) : undefined}
            />
          ) : (
            <FloorMap
              floorName={activeFloors.find((f) => f.id === floorId)?.name}
              tables={floorTables}
              selectedId={selected?.id}
              onSelect={(id) => set({ table: id, floor: floorId })}
              info={info}
            />
          )}
        </div>
      </div>

      {wide && (
        <aside className="w-80 shrink-0 border-l border-brand-100 2xl:w-96">
          {panel || <TodayPanel date={viewDate} isToday={isToday} canViewRes={canViewRes} reservations={activeRes} requests={openReqs} tables={tables} onPick={(id) => set({ table: id, floor: areaOf(tables.find((t) => t.id === id))?.floorId })} />}
        </aside>
      )}
      {!wide && (
        <Sheet open={!!selected} onOpenChange={(o) => { if (!o) set({ table: null }) }}>
          <SheetContent title={selected ? `Bàn ${selected.code}` : 'Bàn'} hideHeader>{panel}</SheetContent>
        </Sheet>
      )}
      {bookingModal && canManageRes && <ReservationModal value={bookingModal} onClose={() => setBookingModal(null)} />}
    </div>
  )
}

function TodayPanel({ date, isToday, canViewRes, reservations, requests, tables, onPick }) {
  const code = (id) => tables.find((t) => t.id === id)?.code
  const row = 'flex w-full cursor-pointer items-center gap-3 rounded-control px-3 py-2.5 text-left transition hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-700'
  const dayRes = reservations.filter((r) => dayjs(r.time).isSame(date, 'day'))
  return (
    <div className="h-full space-y-6 overflow-y-auto p-5">
      {isToday && (
        <section>
          <h2 className="mb-2 flex items-baseline justify-between text-s3 font-bold text-ink">Yêu cầu của khách<span className="text-s5 font-medium text-ink-soft tabular-nums">{requests.length}</span></h2>
          {!requests.length && <p className="rounded-panel bg-brand-50 p-4 text-center text-s4 text-ink-soft">Không có yêu cầu</p>}
          <div className="-mx-3">
            {requests.map((r) => (
              <button key={r.id} type="button" className={row} onClick={() => onPick(r.tableId)}>
                <span className="flex h-9 min-w-12 items-center justify-center rounded-lg bg-brand-700 px-2 text-s5 font-bold text-white tabular-nums">{code(r.tableId)}</span>
                <span className="flex-1 text-s4 font-medium text-ink">{REQUEST_TYPE[r.type]}</span>
                <span className="text-s5 text-ink-soft tabular-nums">{since(r.createdAt, true)}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      <section>
        <h2 className="mb-2 flex items-baseline justify-between text-s3 font-bold text-ink">Lịch đặt {isToday ? 'hôm nay' : dayjs(date).format('DD/MM')}<span className="text-s5 font-medium text-ink-soft tabular-nums">{dayRes.length}</span></h2>
        {!dayRes.length && <p className="rounded-panel bg-brand-50 p-4 text-center text-s4 text-ink-soft">Chưa có lượt đặt</p>}
        <div className="-mx-3">
          {dayRes.map((r) => (
            <button key={r.id} type="button" className={row} onClick={() => r.tableIds[0] && onPick(r.tableIds[0])}>
              <span className="flex h-9 min-w-12 items-center justify-center rounded-lg bg-brand-200 px-2 text-s5 font-bold text-brand-900 tabular-nums">{fmtTime(r.time)}</span>
              {canViewRes && !r.anonymous ? (
                <span className="min-w-0 flex-1"><span className="block truncate text-s4 font-medium text-ink">{r.guestName}</span><span className="block text-s5 text-ink-soft tabular-nums">{r.guestCount} khách · {r.tableIds.map(code).join(', ')}</span></span>
              ) : (
                <span className="min-w-0 flex-1"><span className="block truncate text-s4 font-medium text-ink">Bàn {r.tableIds.map(code).join(', ')}</span><span className="block text-s5 text-ink-soft tabular-nums">Đã đặt {busyWindow(r.time)}</span></span>
              )}
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
