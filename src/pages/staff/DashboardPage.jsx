import { Row, Rows } from '@/components/common/Rows'
import { Link } from 'react-router'
import { byId, useApiQuery, useCol, useTodayReservations } from '@/hooks/useApi'
import { api } from '@/services/api'
import { useLiveInterval } from '@/services/realtime'
import ChartCard from '@/components/common/ChartCard'
import { PageHeader, Stat } from '@/components/common/ui'
import { dayjs, fmtTime, money } from '@/utils/format'

export default function DashboardPage() {
  // Doanh thu và số món tính ở máy chủ; bàn, nguyên liệu là bảng nhỏ nên vẫn tải hết
  const refetchInterval = useLiveInterval(30_000)
  const d = useApiQuery({ queryKey: ['db', 'dashboard'], queryFn: api.dashboard, refetchInterval }).data
  const { data: tables } = useCol('tables')
  const res = useTodayReservations()
  const { data: ings } = useCol('ingredients')
  const tmap = byId(tables)
  const active = tables.filter((t) => t.isActive)
  const upcoming = res.filter((r) => ['PENDING', 'CONFIRMED'].includes(r.status) && dayjs(r.time).isAfter(dayjs()))
  const low = ings.filter((g) => g.stock < g.minStock)
  const byDay = Object.fromEntries((d?.week ?? []).map((p) => [p.label, p.value]))
  const week = Array.from({ length: 7 }, (_, i) => dayjs().subtract(6 - i, 'day')).map((x) => ({ label: x.format('dd DD/MM'), value: byDay[x.format('YYYY-MM-DD')] ?? 0 }))

  return (
    <>
      <PageHeader title="Tổng quan" extra={<Link to="/staff/reports">Xem báo cáo</Link>} />
      <div className="stats">
        <Stat label="Doanh thu hôm nay" value={money(d?.todayRevenue ?? 0)} sub={`Hôm qua ${money(d?.yesterdayRevenue ?? 0)}`} />
        <Stat label="Bàn có khách" value={`${active.filter((t) => t.status === 'OCCUPIED').length}/${active.length}`} />
        <Stat label="Món đã gọi hôm nay" value={d?.itemsToday ?? 0} />
        <Stat label="Đặt bàn còn lại hôm nay" value={upcoming.length} />
      </div>
      <div className="grid-2">
        <ChartCard title="Doanh thu 7 ngày" height={420} data={week} fmt={money} valueLabel="Doanh thu" />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="card">
            <h2 className="card-title">Đặt bàn sắp tới</h2>
            <Rows data={upcoming.slice(0, 5)} empty="Không có">{(r) => (
              <Row><b>{fmtTime(r.time)}</b> {r.guestName} · {r.guestCount} khách · {r.tableIds.map((id) => tmap[id]?.code).join(', ')}</Row>
            )}</Rows>
          </section>
          <section className="card">
            <h2 className="card-title">Nguyên liệu dưới mức tối thiểu</h2>
            <Rows data={low} empty="Đủ hàng">{(g) => (
              <Row title={g.name} extra={<span className="text-bad">{g.stock}/{g.minStock} {g.unit}</span>} />
            )}</Rows>
          </section>
        </div>
      </div>
    </>
  )
}
