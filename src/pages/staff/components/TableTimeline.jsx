import { Clock } from 'lucide-react'
import { atSlot, busyWindow, RESERVATION_MINUTES, SLOTS, tableConflict, tableDayReservations } from '@/utils/booking'
import { cn } from '@/utils/cn'
import { dayjs, fmtTime } from '@/utils/format'

const START_HOUR = 10
const HALF_HOUR_COUNT = 25 // 10:00 -> 22:00 (trải dài tới 22:30 cho lượt cuối 21:00 + 75p)
const TOTAL_MINUTES = HALF_HOUR_COUNT * 30
const TICKS = Array.from({ length: HALF_HOUR_COUNT }, (_, i) => {
  const m = i * 30
  const hh = String(START_HOUR + Math.floor(m / 60)).padStart(2, '0')
  const mm = m % 60 === 0 ? '00' : '30'
  return `${hh}:${mm}`
})

/**
 * Lịch bàn theo khung giờ (10:00–22:30) của một tầng trong ngày `date`.
 * Ai có `table:view` (bao gồm Phục vụ) đều xem được giờ nào bàn nào trống/đã đặt;
 * chỉ vai trò có `canManageRes` (Quản lý, Quản trị, ...) mới bấm ô trống để xếp bàn.
 */
export default function TableTimeline({
  floorName,
  date,
  highlightSlot,
  tables,
  reservations,
  orders,
  selectedId,
  dimmedIds,
  canViewRes = false,
  canManageRes = false,
  onSelectTable,
  onBookSlot,
}) {
  const list = [...tables].sort((a, b) => a.code.localeCompare(b.code, 'vi', { numeric: true }))
  const day = dayjs(date)
  const isToday = day.isSame(dayjs(), 'day')
  const startOfGrid = day.hour(START_HOUR).minute(0).second(0).millisecond(0)
  const nowMin = dayjs().diff(startOfGrid, 'minute')
  const showNowLine = isToday && nowMin >= 0 && nowMin <= TOTAL_MINUTES

  return (
    <section aria-label={`Lịch theo giờ ${floorName ?? ''}`} className="rounded-site border border-brand-200 bg-white p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h2 className="text-s3 font-bold text-ink">{floorName} · Lịch ngày {day.format('DD/MM/YYYY')}</h2>
          <span className="text-s5 text-ink-soft">Mỗi lượt giữ 75 phút (60p ăn + 15p dọn)</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-s6 text-ink-soft">
          <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded border border-brand-300 bg-white" />Trống</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded border border-dashed border-brand-700 bg-brand-200" />Đã đặt</span>
          {isToday && <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded bg-brand-700" />Đang có khách</span>}
          {canManageRes && <span className="inline-flex items-center gap-1 text-brand-800"><Clock size={12} aria-hidden="true" />Bấm ô trống để xếp bàn</span>}
        </div>
      </div>

      {!list.length ? (
        <p className="py-10 text-center text-s4 text-ink-soft">Tầng này chưa có bàn</p>
      ) : (
        <div className="overflow-x-auto rounded-panel border border-brand-100">
          <div className="min-w-[1160px]">
            {/* Hàng tiêu đề mốc giờ */}
            <div className="flex border-b border-brand-100 bg-brand-50">
              <div className="sticky left-0 z-20 flex w-28 shrink-0 items-center border-r border-brand-100 bg-brand-50 px-3 py-2 text-s5 font-bold text-ink">
                Bàn
              </div>
              <div className="relative grid flex-1 grid-cols-25">
                {TICKS.map((tick, idx) => {
                  const isHour = idx % 2 === 0
                  const on = highlightSlot === tick
                  return (
                    <div
                      key={tick}
                      className={cn(
                        'border-r border-brand-100/70 py-2 text-center text-s6 tabular-nums',
                        on ? 'bg-brand-200/70 font-bold text-brand-900' : isHour ? 'font-semibold text-ink' : 'text-ink-soft',
                      )}
                    >
                      {isHour || on ? tick : ':30'}
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Từng hàng bàn */}
            {list.map((t) => {
              const rowRes = tableDayReservations(reservations, t.id, day)
              const openOrder = isToday ? orders.find((o) => o.tableId === t.id && o.status === 'OPEN') : null
              const hasSeatedRes = rowRes.some((r) => r.status === 'SEATED')
              const showLiveBar = isToday && t.status === 'OCCUPIED' && !hasSeatedRes
              const dim = dimmedIds?.has(t.id)
              const selected = t.id === selectedId

              return (
                <div
                  key={t.id}
                  className={cn(
                    'flex border-b border-brand-100 last:border-b-0',
                    selected && 'bg-brand-50/70',
                    dim && 'opacity-35',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelectTable(t.id)}
                    className={cn(
                      'sticky left-0 z-20 flex w-28 shrink-0 cursor-pointer items-center justify-between border-r border-brand-100 bg-white px-3 py-2.5 text-left transition hover:bg-brand-50',
                      selected && 'bg-brand-100/80 font-semibold',
                    )}
                  >
                    <div>
                      <div className="text-s5 font-bold text-ink tabular-nums">{t.code}</div>
                      <div className="text-s6 text-ink-soft tabular-nums">{t.seats} chỗ</div>
                    </div>
                    {isToday && t.status === 'OCCUPIED' && <span className="size-2.5 rounded-full bg-brand-700" title="Đang có khách" />}
                  </button>

                  <div className="relative grid h-12 flex-1 grid-cols-25">
                    {TICKS.map((tick) => {
                      const canBookTick = SLOTS.includes(tick)
                      const tickAt = atSlot(day, tick)
                      const isPast = isToday && tickAt.isBefore(dayjs().subtract(15, 'minute'))
                      const conflict = canBookTick ? tableConflict(rowRes, t.id, tickAt) : null
                      const canBookHere = canManageRes && canBookTick && !isPast && !conflict
                      const onHighlight = highlightSlot === tick
                      return (
                        <button
                          key={tick}
                          type="button"
                          onClick={() => (canBookHere ? onBookSlot?.(t, tick) : onSelectTable(t.id))}
                          title={
                            canBookHere
                              ? `Bàn ${t.code} trống lúc ${tick} — Bấm để xếp bàn`
                              : conflict
                                ? `Bàn ${t.code} bận ${busyWindow(conflict.time)}`
                                : `Bàn ${t.code} · ${tick}`
                          }
                          className={cn(
                            'h-full border-r border-brand-100/60 transition',
                            onHighlight && 'bg-brand-100/50',
                            canBookHere ? 'cursor-pointer hover:bg-brand-100/70' : 'cursor-pointer hover:bg-brand-50/60',
                          )}
                        />
                      )
                    })}

                    {/* Thanh hiển thị bàn đang có khách walk-in (chỉ hôm nay) */}
                    {showLiveBar && (() => {
                      const rawStart = openOrder ? dayjs(openOrder.openedAt).diff(startOfGrid, 'minute') : nowMin - 30
                      const start = Math.max(0, rawStart)
                      const end = Math.min(TOTAL_MINUTES, Math.max(start + RESERVATION_MINUTES, nowMin + 30))
                      if (end <= 0 || start >= TOTAL_MINUTES) return null
                      const left = (start / TOTAL_MINUTES) * 100
                      const width = ((end - start) / TOTAL_MINUTES) * 100
                      return (
                        <button
                          type="button"
                          onClick={() => onSelectTable(t.id)}
                          style={{ left: `${left}%`, width: `${width}%` }}
                          title={`Bàn ${t.code} đang có khách${openOrder ? ` từ ${fmtTime(openOrder.openedAt)}` : ''}`}
                          className="absolute top-1.5 bottom-1.5 z-10 flex cursor-pointer items-center truncate rounded-md bg-brand-700 px-2 text-s6 font-semibold text-white shadow-sm"
                        >
                          Đang ngồi{openOrder ? ` · ${fmtTime(openOrder.openedAt)}` : ''}
                        </button>
                      )
                    })()}

                    {/* Các block lịch đặt bàn trong ngày */}
                    {rowRes.map((r) => {
                      const rawStart = dayjs(r.time).diff(startOfGrid, 'minute')
                      const start = Math.max(0, rawStart)
                      const end = Math.min(TOTAL_MINUTES, rawStart + RESERVATION_MINUTES)
                      if (end <= 0 || start >= TOTAL_MINUTES) return null
                      const left = (start / TOTAL_MINUTES) * 100
                      const width = ((end - start) / TOTAL_MINUTES) * 100
                      const seated = r.status === 'SEATED'
                      const label = canViewRes && !r.anonymous
                        ? `${busyWindow(r.time)} · ${r.guestName} (${r.guestCount})`
                        : `Đã đặt · ${busyWindow(r.time)}`
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => onSelectTable(t.id)}
                          style={{ left: `${left}%`, width: `${width}%` }}
                          title={label}
                          className={cn(
                            'absolute top-1.5 bottom-1.5 z-10 flex cursor-pointer items-center truncate rounded-md border px-2 text-s6 font-semibold shadow-sm transition hover:brightness-95',
                            seated
                              ? 'border-brand-800 bg-brand-700 text-white'
                              : 'border-dashed border-brand-700 bg-brand-200 text-brand-900',
                          )}
                        >
                          <span className="truncate">{label}</span>
                        </button>
                      )
                    })}

                    {/* Đường chỉ thời gian hiện tại */}
                    {showNowLine && (
                      <div
                        aria-hidden="true"
                        style={{ left: `${(nowMin / TOTAL_MINUTES) * 100}%` }}
                        className="pointer-events-none absolute top-0 bottom-0 z-20 w-0.5 bg-danger/80"
                      />
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}

