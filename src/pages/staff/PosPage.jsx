import { AutoComplete, Button, Empty, Input, InputNumber, Modal, Select, Space, Tag } from 'antd'
import { Check, Search, Send, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { api } from '@/services/api'
import { useLiveInterval } from '@/services/realtime'
import { byId, useCol, useRun } from '@/hooks/useApi'
import { useStaff } from '@/stores/authStore'
import { ItemProgress } from '@/components/brand'
import { Chips, ItemThumb, PageHeader, StatusTag } from '@/components/common/ui'
import { ITEM_STATUS, TABLE_STATUS } from '@/constants'
import { matches, money } from '@/utils/format'

export default function PosPage() {
  const { user, can } = useStaff()
  const run = useRun()
  const [params, setParams] = useSearchParams()
  const liveInterval = useLiveInterval(15_000)
  const { data: items } = useCol('items')
  const { data: cats } = useCol('categories')
  const { data: tables } = useCol('tables')
  const { data: areas } = useCol('areas')
  const { data: floors } = useCol('floors')
  const { data: orders } = useCol('activeOrders', { refetchInterval: liveInterval, refetchOnWindowFocus: true })
  const { data: lines } = useCol('activeLines', { refetchInterval: liveInterval, refetchOnWindowFocus: true })
  const itemMap = byId(items)
  const [cat, setCat] = useState(0)
  const [q, setQ] = useState('')
  const [cart, setCart] = useState([])
  const [takeawayId, setTakeawayId] = useState(null)
  const [cancelling, setCancelling] = useState(null) // { line, reason }
  const tableParam = params.get('table')
  const target = tableParam === 'takeaway' ? 'takeaway' : tableParam ? +tableParam : null
  const order = typeof target === 'number'
    ? orders.find((o) => o.tableId === target && o.status === 'OPEN')
    : target === 'takeaway' && takeawayId
      ? orders.find((o) => o.id === takeawayId && o.status === 'OPEN')
      : null
  const sent = order ? lines.filter((l) => l.orderId === order.id && !l.confirmedAt) : []
  const kitchenCounts = {
    PENDING: sent.filter((l) => l.status === 'PENDING').length,
    COOKING: sent.filter((l) => l.status === 'COOKING').length,
    DONE: sent.filter((l) => l.status === 'READY' || l.status === 'SERVED').length,
  }

  const add = (it) => setCart((c) => {
    const ex = c.find((x) => x.itemId === it.id && !x.note)
    return ex ? c.map((x) => (x === ex ? { ...x, qty: x.qty + 1 } : x)) : [...c, { key: crypto.randomUUID(), itemId: it.id, qty: 1, note: '' }]
  })
  const patch = (key, p) => setCart((c) => c.map((x) => (x.key === key ? { ...x, ...p } : x)))
  const total = cart.reduce((s, l) => s + l.qty * (itemMap[l.itemId]?.price || 0), 0)
  const shown = items.filter((i) => (!cat || i.categoryId === cat) && matches(q, i.name))

  const tableOptions = floors.map((f) => ({
    label: f.name,
    options: tables.filter((t) => t.isActive && areas.find((a) => a.id === t.areaId)?.floorId === f.id).map((t) => ({ value: t.id, label: `${t.code} · ${t.seats} chỗ · ${TABLE_STATUS[t.status][0]}` })),
  }))

  const send = () => run(() => api.addOrderItems({
    orderId: order?.id, tableId: typeof target === 'number' ? target : null, type: target === 'takeaway' ? 'TAKEAWAY' : 'DINE_IN', openedBy: user.id, lines: cart,
  }), 'Đã gửi món').then((res) => { if (target === 'takeaway' && res?.id) setTakeawayId(res.id); setCart([]) })

  return (
    <>
      <PageHeader title="Gọi món" />
      <div className="pos">
        <div>
          <div className="toolbar">
            <Input allowClear prefix={<Search size={16} />} placeholder="Tìm món" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div style={{ marginBottom: 12 }}><Chips label="Danh mục" value={cat} onChange={setCat} options={[{ value: 0, label: 'Tất cả', count: items.length }, ...cats.filter((c) => c.isActive).map((c) => ({ value: c.id, label: c.name, count: items.filter((i) => i.categoryId === c.id).length }))]} /></div>
          <div className="menu-grid">
            {shown.map((it) => (
              <button type="button" key={it.id} className="menu-card" disabled={!it.isAvailable} onClick={() => add(it)}>
                <ItemThumb item={it} />
                <span className="menu-card-body"><span>{it.name}</span><span className="price">{it.isAvailable ? money(it.price) : 'Hết món'}</span></span>
              </button>
            ))}
          </div>
        </div>

        <aside className="card sticky order-panel">
          <Select showSearch={{ optionFilterProp: 'label' }} placeholder="Chọn bàn hoặc mang đi" style={{ width: '100%' }} value={target ?? undefined}
            onChange={(v) => { if (v !== 'takeaway') setTakeawayId(null); setParams({ table: String(v) }) }}
            options={[{ label: 'Khác', options: [{ value: 'takeaway', label: 'Mang đi' }] }, ...tableOptions]} />

          {sent.length > 0 && (
            <div>
              <div className="row-between" style={{ marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                <b>Đã gọi · Trạng thái bếp</b>
                <Space size={4} wrap>
                  {kitchenCounts.PENDING > 0 && <Tag color="gold">{kitchenCounts.PENDING} chờ bếp</Tag>}
                  {kitchenCounts.COOKING > 0 && <Tag color="blue">{kitchenCounts.COOKING} đang nấu</Tag>}
                  {kitchenCounts.DONE > 0 && <Tag color="green">{kitchenCounts.DONE} đã ra</Tag>}
                  {kitchenCounts.DONE > 0 && order && (
                    <Button size="small" type="primary" icon={<Check size={14} />} loading={run.pending}
                      onClick={() => run(() => api.confirmOrderServed(order.id), 'Đã xác nhận món đã ra')}>
                      Xác nhận tất cả
                    </Button>
                  )}
                </Space>
              </div>
              {sent.map((l) => (
                <div key={l.id} style={{ paddingBlock: 8, borderBottom: '1px solid #f3e8de' }}>
                  <div className="row-between" style={{ gap: 8 }}>
                    <span>
                      <b className={l.status === 'CANCELLED' ? 'muted' : ''} style={l.status === 'CANCELLED' ? { textDecoration: 'line-through' } : undefined}>{l.qty} × {itemMap[l.itemId]?.name}</b>
                      {l.note && <span className="muted" style={{ display: 'block', fontSize: 12 }}>Ghi chú: {l.note}</span>}
                    </span>
                    <Space size={4}>
                      <StatusTag map={ITEM_STATUS} value={l.status} />
                      {(l.status === 'READY' || l.status === 'SERVED') && (
                        <Button size="small" type="primary" icon={<Check size={14} />} loading={run.pending}
                          onClick={() => run(() => api.confirmOrderItem(l.id), 'Đã xác nhận ra món')}>
                          Xác nhận
                        </Button>
                      )}
                      {l.status !== 'CANCELLED' && can('order:cancel_item') && (
                        <Button type="text" size="small" danger aria-label="Hủy món" icon={<Trash2 size={16} />} onClick={() => setCancelling({ line: l, reason: '' })} />
                      )}
                    </Space>
                  </div>
                  <ItemProgress status={l.status} className="mt-1.5" />
                </div>
              ))}
            </div>
          )}

          <div>
            <b>Món mới</b>
            {!cart.length && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa chọn món" />}
            {cart.map((l) => (
              <div key={l.key} className="cart-line">
                <span>{itemMap[l.itemId]?.name}</span>
                <InputNumber size="small" min={0} value={l.qty} style={{ width: 70 }} aria-label="Số lượng"
                  onChange={(v) => (v ? patch(l.key, { qty: v }) : setCart((c) => c.filter((x) => x.key !== l.key)))} />
                <Input size="small" placeholder="Ghi chú" value={l.note} onChange={(e) => patch(l.key, { note: e.target.value })} style={{ gridColumn: '1 / -1' }} />
              </div>
            ))}
          </div>
          <div className="row-between"><span>Tạm tính</span><b>{money(total)}</b></div>
          <Button type="primary" block size="large" icon={<Send size={16} />} disabled={!cart.length || !target} loading={run.pending} onClick={send}>Gửi món</Button>
        </aside>
      </div>
      {cancelling && (
        <Modal open title={`Hủy ${cancelling.line.qty} × ${itemMap[cancelling.line.itemId]?.name}`} okText="Hủy món" cancelText="Đóng" okButtonProps={{ danger: true, disabled: !cancelling.reason.trim() }}
          confirmLoading={run.pending} onCancel={() => setCancelling(null)}
          onOk={() => run(() => api.cancelOrderItem(cancelling.line.id, cancelling.reason.trim()), 'Đã hủy món').then(() => setCancelling(null), () => {})}>
          <p className="muted">{cancelling.line.status === 'PENDING' ? 'Bếp chưa nấu: nguyên liệu được hoàn lại kho.' : 'Bếp đã nấu: nguyên liệu ghi vào hao hụt, không hoàn kho.'}</p>
          <AutoComplete style={{ width: '100%' }} value={cancelling.reason} onChange={(reason) => setCancelling((c) => ({ ...c, reason }))} placeholder="Lý do hủy (bắt buộc)"
            options={['Khách đổi món', 'Khách gọi nhầm', 'Bếp hết nguyên liệu', 'Món ra quá lâu', 'Món lỗi'].map((value) => ({ value }))} />
        </Modal>
      )}
    </>
  )
}
