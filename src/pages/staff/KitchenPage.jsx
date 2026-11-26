import { Button, Popconfirm, Select, Tag } from 'antd'
import { useState } from 'react'
import { PageHeader } from '@/components/common/ui'
import { EmptyState } from '@/components/data/EmptyState'
import { api } from '@/services/api'
import { useApiQuery, useCol, useRun } from '@/hooks/useApi'
import { useStaff } from '@/stores/authStore'
import { duration, minutesSince } from '@/utils/format'
import { ChefHat } from 'lucide-react'

// Nấu xong là ra món: phục vụ đứng chờ mang ra luôn, không bấm "đã mang ra" trên hệ thống
const COLUMNS = [
  ['PENDING', 'Chờ nấu', 'COOKING', 'Nhận nấu'],
  ['COOKING', 'Đang nấu', 'SERVED', 'Nấu xong, ra món'],
]

/**
 * Màn hình bếp (KDS): món của các bàn đang mở theo trạng thái, cũ nhất trước. Thẻ đỏ khi chờ quá thời gian chuẩn bị của món.
 * shortcut: hỏi lại máy chủ 5 giây/lần thay cho WebSocket; nhiều bếp, nhiều màn hình thì chuyển sang STOMP.
 */
export default function KitchenPage() {
  const { can } = useStaff()
  const run = useRun()
  const q = useApiQuery({ queryKey: ['db', 'kitchen'], queryFn: api.kitchenLines, refetchInterval: 5000 })
  const { data: items } = useCol('items')
  const [soldOut, setSoldOut] = useState()
  const lines = q.data ?? []
  const step = (l, status) => run(() => api.setLineStatus(l.id, status))

  return (
    <>
      <PageHeader title="Bếp" extra={can('kitchen:operate') && (
        <span style={{ display: 'flex', gap: 8 }}>
          <Select showSearch={{ optionFilterProp: 'label' }} placeholder="Báo hết món" style={{ width: 220 }} value={soldOut} onChange={setSoldOut}
            options={items.map((i) => ({ value: i.id, label: `${i.name}${i.isAvailable ? '' : ' (đang hết)'}` }))} />
          {soldOut && (() => {
            const it = items.find((i) => i.id === soldOut)
            return (
              <Popconfirm title={it.isAvailable ? `Báo hết ${it.name}? Khách và trợ lý AI sẽ không gọi được món này.` : `Mở bán lại ${it.name}?`}
                okText="Đồng ý" cancelText="Không" onConfirm={() => run(() => api.setItemAvailable(it.id, !it.isAvailable), it.isAvailable ? 'Đã báo hết món' : 'Đã mở bán lại').then(() => setSoldOut())}>
                <Button danger={it.isAvailable}>{it.isAvailable ? 'Báo hết' : 'Có lại'}</Button>
              </Popconfirm>
            )
          })()}
        </span>
      )} />
      {!lines.length && !q.isLoading && <EmptyState icon={ChefHat} title="Không có món nào đang chờ" />}
      <div className="kitchen-board">
        {COLUMNS.map(([status, title, next, action]) => {
          const col = lines.filter((l) => l.status === status)
          return (
            <section key={status} className="kitchen-col" aria-label={title}>
              <h2>{title} <span className="muted">({col.length})</span></h2>
              {col.map((l) => {
                const waited = minutesSince(l.createdAt)
                const late = waited > (l.prepMinutes || 10)
                const allowed = can('kitchen:operate')
                return (
                  <article key={l.id} className={`kitchen-card${late ? ' late' : ''}`}>
                    <div className="row-between"><b style={{ fontSize: 16 }}>{l.qty} × {l.itemName}</b><Tag color={late ? 'red' : 'default'}>{duration(waited)}</Tag></div>
                    <div>Bàn <b>{l.tableCode}</b> · đơn #{l.orderId}</div>
                    {l.note && <div className="kitchen-note">Ghi chú: {l.note}</div>}
                    {allowed && <Button type="primary" block style={{ marginTop: 8 }} loading={run.pending} onClick={() => step(l, next)}>{action}</Button>}
                  </article>
                )
              })}
            </section>
          )
        })}
      </div>
    </>
  )
}
