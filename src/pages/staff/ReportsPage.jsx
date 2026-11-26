import { Button, DatePicker, Select, Spin, Tabs } from 'antd'
import { Download } from 'lucide-react'
import { useState } from 'react'
import { useApiQuery, useCol } from '@/hooks/useApi'
import { api } from '@/services/api'
import { useStaff } from '@/stores/authStore'
import ChartCard from '@/components/common/ChartCard'
import { PageHeader, Stat, Toolbar } from '@/components/common/ui'
import { PAY_METHOD } from '@/constants'
import { dayjs, money } from '@/utils/format'
import { dayRange } from '@/utils/range'

const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '0%')
const delta = (cur, prev) => (prev ? `${cur >= prev ? '+' : ''}${Math.round(((cur - prev) / prev) * 100)}% so với kỳ trước` : null)

function downloadCsv(name, rows) {
  const csv = '﻿' + ['Mục,Giá trị', ...rows.map((r) => `"${String(r.label).replace(/"/g, '""')}",${r.value}`)].join('\n')
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), download: `${name}.csv` })
  a.click()
  URL.revokeObjectURL(a.href)
}

/** Báo cáo: mọi số liệu tính bằng SQL ở máy chủ (GET /reports/summary), trang chỉ hiển thị, không tải hóa đơn, đơn, món về để tự cộng. */
export default function ReportsPage() {
  const { can } = useStaff()
  const [range, setRange] = useState([dayjs().subtract(29, 'day'), dayjs()])
  const [floorId, setFloorId] = useState()
  const [tab, setTab] = useState('revenue')
  const { data: floors } = useCol('floors')
  const params = { ...dayRange(range), floorId }
  const q = useApiQuery({ queryKey: ['db', 'report', params], queryFn: () => api.reportSummary(params) })
  const d = q.data && view(q.data, range)
  const exportRows = d && { revenue: d.revenueByDay, items: d.topItems, tables: d.ordersByArea, staff: d.byCashier, inventory: d.consumption, customers: d.byTier, ai: d.chatByDay }[tab]

  return (
    <>
      <PageHeader title="Báo cáo" extra={can('report:export') && <Button icon={<Download size={16} />} disabled={!d} onClick={() => downloadCsv(`bao-cao-${tab}-${range[0].format('YYYYMMDD')}-${range[1].format('YYYYMMDD')}`, exportRows)}>Xuất CSV</Button>} />
      <Toolbar>
        <DatePicker.RangePicker value={range} onChange={(v) => v && setRange(v)} format="DD/MM/YYYY" allowClear={false} disabledDate={(x) => x.isAfter(dayjs(), 'day')} presets={[
          { label: 'Hôm nay', value: [dayjs(), dayjs()] }, { label: '7 ngày', value: [dayjs().subtract(6, 'day'), dayjs()] }, { label: '30 ngày', value: [dayjs().subtract(29, 'day'), dayjs()] },
          { label: 'Tháng này', value: [dayjs().startOf('month'), dayjs()] }, { label: 'Tháng trước', value: [dayjs().subtract(1, 'month').startOf('month'), dayjs().subtract(1, 'month').endOf('month')] },
        ]} />
        <Select allowClear placeholder="Tất cả tầng" value={floorId} onChange={setFloorId} options={floors.map((f) => ({ value: f.id, label: f.name }))} />
      </Toolbar>
      {!d ? <Spin style={{ display: 'block', margin: '48px auto' }} /> : (
        <Tabs activeKey={tab} onChange={setTab} items={[
          { key: 'revenue', label: 'Doanh thu', children: (
            <>
              <div className="stats">
                <Stat label="Doanh thu" value={money(d.revenue)} sub={delta(d.revenue, d.prevRevenue)} />
                <Stat label="Số hóa đơn" value={d.paidCount} sub={delta(d.paidCount, d.prevPaidCount)} />
                <Stat label="Trung bình mỗi hóa đơn" value={money(d.paidCount ? d.revenue / d.paidCount : 0)} />
                <Stat label="Giảm giá" value={money(d.discount)} />
                <Stat label="Phụ thu và bù tối thiểu" value={money(d.surcharge)} />
              </div>
              <div className="grid-2">
                <ChartCard title="Doanh thu theo ngày" kind="line" data={d.revenueByDay} fmt={money} valueLabel="Doanh thu" />
                <ChartCard title="Doanh thu theo giờ" data={d.revenueByHour} fmt={money} valueLabel="Doanh thu" />
                <ChartCard title="Theo phương thức thanh toán" kind="hbar" data={d.byMethod} fmt={money} valueLabel="Doanh thu" />
                <ChartCard title="Theo khu vực" kind="hbar" data={d.revenueByArea} fmt={money} valueLabel="Doanh thu" />
              </div>
            </>
          ) },
          { key: 'items', label: 'Món ăn', children: (
            <>
              <div className="stats">
                <Stat label="Món đã bán" value={d.soldQty} />
                <Stat label="Tỉ lệ hủy món" value={pct(d.cancelledLines, d.lineCount)} />
                <Stat label="Món gọi từ gợi ý AI" value={pct(d.aiLines, d.soldLineCount)} />
              </div>
              <div className="grid-2">
                <ChartCard title="Bán chạy nhất" kind="hbar" data={d.topItems.slice(0, 10)} valueLabel="Số phần" />
                <ChartCard title="Bán chậm nhất" kind="hbar" data={d.topItems.slice(-10).reverse()} valueLabel="Số phần" />
                <ChartCard title="Doanh thu theo danh mục" kind="hbar" data={d.byCategory} fmt={money} valueLabel="Doanh thu" />
              </div>
            </>
          ) },
          { key: 'tables', label: 'Bàn và đặt bàn', children: (
            <>
              <div className="stats">
                <Stat label="Lượt khách mỗi bàn mỗi ngày" value={d.turnover.toFixed(1)} />
                <Stat label="Thời gian ngồi trung bình" value={`${d.avgSeatMinutes} phút`} />
                <Stat label="Lượt đặt bàn" value={d.reservationCount} />
                <Stat label="Tỉ lệ không đến" value={pct(d.noShowCount, d.reservationCount)} />
              </div>
              <div className="grid-2">
                <ChartCard title="Số lượt khách theo khu vực" kind="hbar" data={d.ordersByArea} valueLabel="Lượt" />
                <ChartCard title="Số bàn có khách theo giờ" data={d.ordersByHour} valueLabel="Lượt" />
              </div>
            </>
          ) },
          { key: 'staff', label: 'Nhân viên', children: (
            <div className="grid-2">
              <ChartCard title="Doanh thu theo thu ngân" kind="hbar" data={d.byCashier} fmt={money} valueLabel="Doanh thu" />
              <ChartCard title="Số bàn phục vụ" kind="hbar" data={d.byWaiter} valueLabel="Bàn" />
            </div>
          ) },
          { key: 'inventory', label: 'Kho', children: (
            <>
              <div className="stats">
                <Stat label="Doanh thu món" value={money(d.itemRevenue)} />
                <Stat label="Giá vốn ước tính" value={money(d.cogs)} />
                <Stat label="Lãi gộp" value={money(d.itemRevenue - d.cogs)} sub={pct(d.itemRevenue - d.cogs, d.itemRevenue)} />
              </div>
              <ChartCard title="Tiêu hao nguyên liệu (theo giá nhập)" kind="hbar" data={d.consumption} fmt={money} valueLabel="Giá trị" />
            </>
          ) },
          { key: 'customers', label: 'Khách hàng', children: (
            <>
              <div className="stats">
                <Stat label="Khách mới" value={d.newCustomers} />
                <Stat label="Khách quay lại" value={d.returningCustomers} />
                <Stat label="Điểm đã cấp" value={d.pointsEarned} />
                <Stat label="Điểm đã dùng" value={d.pointsUsed} />
              </div>
              <div className="grid-2">
                <ChartCard title="Khách theo hạng" kind="hbar" data={d.byTier} valueLabel="Khách" />
                <ChartCard title="Khách đăng ký mới theo ngày" data={d.newByDay} valueLabel="Khách" />
              </div>
            </>
          ) },
          { key: 'ai', label: 'Trợ lý AI', children: (
            <>
              <div className="stats">
                <Stat label="Hội thoại" value={d.chatCount} />
                <Stat label="Phản hồi hữu ích" value={pct(d.chatHelpful, d.chatRated)} />
                <Stat label="Có thêm món vào giỏ" value={pct(d.chatAddedToCart, d.chatCount)} />
                <Stat label="Doanh thu món từ gợi ý" value={money(d.aiRevenue)} />
                <Stat label="Độ trễ trung vị / p95" value={`${(d.latencyMedianMs / 1000).toFixed(1)}s / ${(d.latencyP95Ms / 1000).toFixed(1)}s`} />
              </div>
              <ChartCard title="Hội thoại theo ngày" data={d.chatByDay} valueLabel="Hội thoại" />
            </>
          ) },
        ]} />
      )}
    </>
  )
}

/** Chuỗi theo ngày của máy chủ ("yyyy-MM-dd", bỏ ngày trống) thành đủ mọi ngày trong khoảng, nhãn "DD/MM"; phương thức thanh toán ra tiếng Việt. */
function view(r, range) {
  const days = range[1].startOf('day').diff(range[0].startOf('day'), 'day') + 1
  const fill = (points) => {
    const m = Object.fromEntries(points.map((p) => [p.label, p.value]))
    return Array.from({ length: days }, (_, i) => range[0].add(i, 'day')).map((x) => ({ label: x.format('DD/MM'), value: m[x.format('YYYY-MM-DD')] ?? 0 }))
  }
  return {
    ...r,
    revenueByDay: fill(r.revenueByDay),
    newByDay: fill(r.newByDay),
    chatByDay: fill(r.chatByDay),
    byMethod: r.byMethod.map((p) => ({ ...p, label: PAY_METHOD[p.label] ?? p.label })),
  }
}
