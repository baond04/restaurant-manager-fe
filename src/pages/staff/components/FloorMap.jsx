import { TableShape } from '@/components/brand/TableShape'
import { TABLE_STATUS } from '@/constants'

/**
 * Sơ đồ một tầng: mọi bàn của tầng trong một khung, xếp theo mã bàn. Không chia theo khu vực
 * (khu vực vẫn dùng để tính phụ thu, mức chi tối thiểu khi thanh toán). info(t) trả { line2, alert, dim }.
 */
export default function FloorMap({ floorName, tables, selectedId, onSelect, info }) {
  const list = [...tables].sort((a, b) => a.code.localeCompare(b.code, 'vi', { numeric: true }))
  const free = list.filter((t) => (info(t).status ?? t.status) === 'AVAILABLE').length
  return (
    <section aria-label={floorName} className="rounded-site border border-brand-200 bg-white p-5">
      <h2 className="mb-4 flex items-baseline gap-2 text-s3 font-bold text-ink">
        {floorName}
        <span className="text-s5 font-medium text-ink-soft tabular-nums">Trống {free}/{list.length}</span>
      </h2>
      {!list.length && <p className="py-10 text-center text-s4 text-ink-soft">Tầng này chưa có bàn</p>}
      <div className="flex flex-wrap items-center gap-5">
        {list.map((t) => {
          const x = info(t)
          const effStatus = x.status ?? t.status
          return <TableShape key={t.id} table={t} status={effStatus} className="relative" selected={t.id === selectedId} dim={x.dim} alert={x.alert} line2={x.line2} title={x.title} onClick={() => onSelect(t.id)} label={`Bàn ${t.code}, ${t.seats} chỗ, ${TABLE_STATUS[effStatus]?.[0] ?? ''}`} />
        })}
      </div>
    </section>
  )
}
