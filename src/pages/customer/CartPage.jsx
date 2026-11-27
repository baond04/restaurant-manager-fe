import { useQueryClient } from '@tanstack/react-query'
import { ShoppingBag, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { DishPhoto, Money, QtyStepper } from '@/components/brand'
import { EmptyState } from '@/components/data/EmptyState'
import { JoinPanel } from '@/components/table/JoinPanel'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/feedback'
import { Input } from '@/components/ui/input'
import { byId, useCol } from '@/hooks/useApi'
import { api } from '@/services/api'
import { useCustomer } from '@/stores/authStore'
import { cartTotals, useCart } from '@/stores/cartStore'
import { useTable } from '@/stores/tableStore'

/** Giỏ món khi chưa vào bàn: sửa số lượng, ghi chú, rồi chọn bàn để nhân viên xác nhận. Đã vào bàn thì giỏ nằm ở trang Bàn của tôi. */
export default function CartPage() {
  const me = useCustomer()
  const lines = useCart((s) => s.lines)
  const items = byId(useCol('items').data)
  const session = useTable((s) => s.session)
  const waiting = useTable((s) => !!s.request)
  const { count, total } = cartTotals(lines, items)
  const live = lines.filter((l) => items[l.itemId])
  const soldOut = live.filter((l) => !items[l.itemId].isAvailable)

  if (!me) return <Navigate to="/login" state={{ from: '/cart' }} replace />
  if (session) return <Navigate to="/ban" replace />
  if (!lines.length && !waiting) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <h1 className="text-d2 font-extrabold tracking-tight text-ink">Giỏ món</h1>
        <EmptyState icon={ShoppingBag} title="Giỏ đang trống" className="py-20" action={<Button asChild size="lg"><Link to="/menu">Xem thực đơn</Link></Button>}>
          Chọn món ở thực đơn, đến quán chọn bàn đang ngồi để gửi xuống bếp.
        </EmptyState>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-d2 font-extrabold tracking-tight text-ink">Giỏ món</h1>
        <Link to="/menu" className="text-s3 font-semibold text-brand-700 hover:text-brand-800">Chọn thêm món</Link>
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
        <CartLines lines={live} items={items} disabled={waiting} />

        <aside className="space-y-4 lg:sticky lg:top-[92px]">
          <div className="rounded-site bg-brand-50 p-5">
            <div className="flex items-baseline justify-between"><span className="text-s3 text-ink">Tạm tính ({count} phần)</span><Money value={total} className="text-d4 text-brand-800" /></div>
            <p className="mt-1 text-s5 text-ink-soft">Thanh toán tại quán sau bữa ăn.</p>
          </div>
          <div className="rounded-site p-5 ring-1 ring-brand-100">
            <h2 className="mb-4 text-s1 font-extrabold text-ink">Gửi món tại quán</h2>
            {soldOut.length > 0
              ? <p className="text-s4 text-danger">Bỏ {soldOut.length} món tạm hết khỏi giỏ rồi gửi.</p>
              : <JoinPanel lines={live} submitLabel="Gửi món và chờ xác nhận" />}
          </div>
        </aside>
      </div>
    </div>
  )
}

/** Các dòng trong giỏ: sửa số lượng, ghi chú cho bếp, bỏ món. Dùng ở trang Giỏ món và Bàn của tôi. */
export function CartLines({ lines, items, disabled }) {
  const { patch, remove } = useCart()
  return (
    <section aria-label="Món trong giỏ" className="rounded-site ring-1 ring-brand-100">
      <ul className="list-none divide-y divide-brand-100 p-0">
        {lines.map((l) => {
          const it = items[l.itemId]
          return (
            <li key={l.key} className="flex gap-4 p-4 sm:p-5">
              <Link to={`/menu/${it.id}`} className="shrink-0"><DishPhoto src={it.image} alt="" className={`size-20 rounded-panel sm:size-24 ${it.isAvailable ? '' : 'opacity-60 grayscale'}`} /></Link>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                  <div className="min-w-0">
                    <Link to={`/menu/${it.id}`} className="text-s2 font-bold text-ink hover:text-brand-800">{it.name}</Link>
                    <p className="text-s5 text-ink-soft"><Money value={it.price} className="font-medium" /> / phần{l.source === 'CHATBOT' && ' · trợ lý gợi ý'}</p>
                  </div>
                  <Money value={it.price * l.qty} className="text-s2 text-ink" />
                </div>
                {!it.isAvailable && <Badge tone="mute" className="mt-2">Tạm hết, bỏ món này để gửi</Badge>}
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <QtyStepper value={l.qty} min={1} disabled={disabled} onChange={(qty) => patch(l.key, { qty })} label={it.name} />
                  <Input value={l.note} disabled={disabled} maxLength={100} onChange={(e) => patch(l.key, { note: e.target.value })} placeholder="Ghi chú cho bếp" aria-label={`Ghi chú ${it.name}`} className="h-9 min-w-40 flex-1 text-s5" />
                  <Button variant="ghost" size="icon-sm" disabled={disabled} aria-label={`Bỏ ${it.name}`} onClick={() => remove(l.key)}><Trash2 size={16} aria-hidden="true" /></Button>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Đã vào bàn: gửi thẳng xuống bếp (không cần nhân viên xác nhận lại), gửi xong xóa sạch giỏ. */
export function SendToKitchen({ lines, total, disabled }) {
  const me = useCustomer()
  const nav = useNavigate()
  const qc = useQueryClient()
  const clear = useCart((s) => s.clear)
  const leave = useTable((s) => s.leave)
  const [busy, setBusy] = useState(false)
  const send = async () => {
    if (!me) {
      toast.info('Vui lòng đăng nhập để đặt món')
      nav('/login', { state: { from: '/ban' } })
      return
    }
    setBusy(true)
    try {
      await api.sendToTable(lines)
      clear()
      qc.invalidateQueries({ queryKey: ['db'] }) // món vừa gọi hiện ngay ở Món đã gọi
      toast.success('Đã gọi món, bếp đang chuẩn bị')
    } catch (e) {
      if (e.status === 401 || (e.status === 409 && /đóng/.test(e.message))) {
        leave() // phiên bàn hết hạn hoặc đơn đã thanh toán (409 khác là món vừa hết: giữ phiên, báo lỗi)
        toast.error('Phiên tại bàn đã kết thúc. Chọn bàn để vào lại.')
      } else toast.error(e.message)
    } finally {
      setBusy(false)
    }
  }
  return <Button size="lg" className="w-full sm:w-auto" disabled={disabled} loading={busy} onClick={send}>Gọi món · <Money value={total} /></Button>
}
