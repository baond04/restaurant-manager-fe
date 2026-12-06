import { useQueryClient } from '@tanstack/react-query'
import { useLiveInterval } from '@/services/realtime'
import { Armchair, CreditCard, Plus, QrCode, ReceiptText, UtensilsCrossed, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { DishPhoto, ItemProgress, Money } from '@/components/brand'
import { EmptyState } from '@/components/data/EmptyState'
import { JoinPanel } from '@/components/table/JoinPanel'
import { Button } from '@/components/ui/button'
import { api } from '@/services/api'
import { byId, useApiQuery, useCol, useRun } from '@/hooks/useApi'
import { cartTotals, useCart } from '@/stores/cartStore'
import { useTable } from '@/stores/tableStore'
import { since } from '@/utils/format'
import { CartLines, SendToKitchen } from '@/pages/customer/CartPage'
import { PaidNotice, PayByQr } from '@/pages/table/TableParts'

/**
 * Bàn của tôi (sau khi nhân viên xác nhận vào bàn): giỏ món chờ gọi, món đã gọi và tiến độ bếp, thanh toán.
 * Gọi nhân viên thì gọi trực tiếp tại quán. Khách không tự rời bàn: thanh toán xong hoặc nhân viên đóng bàn thì phiên tự kết thúc.
 * Mọi request ở trang này dùng token phiên bàn (httpClient chọn theo đường dẫn /ban).
 */
export default function TablePage() {
  const session = useTable((s) => s.session)
  const leave = useTable((s) => s.leave)
  if (!session) return <NotJoined />
  return <Joined session={session} onLeave={leave} />
}

function NotJoined() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-16">
      <div className="mx-auto grid max-w-4xl items-center gap-10 lg:grid-cols-2">
        <div>
          <span className="flex size-14 items-center justify-center rounded-full bg-brand-100 text-brand-700"><Armchair size={28} aria-hidden="true" /></span>
          <h1 className="mt-4 text-d2 font-extrabold tracking-tight text-ink">Vào bàn</h1>
          <p className="mt-2 text-s2 text-ink-soft">Bạn đã ngồi tại quán? Chọn bàn bạn đang ngồi. Nhân viên xác nhận xong là bạn gọi món và thanh toán ngay trên web.</p>
          <p className="mt-4 text-s4 text-ink-soft">Chọn món trước ở nhà? <Link to="/cart" className="font-semibold text-brand-700">Mở giỏ món</Link> để gửi kèm.</p>
        </div>
        <div className="rounded-site p-6 ring-1 ring-brand-100"><JoinPanel /></div>
      </div>
    </div>
  )
}

function Joined({ session, onLeave }) {
  const run = useRun()
  const ordersQ = useCol('activeOrders')
  const { data: lines } = useCol('activeLines')
  const { data: reqs } = useCol('serviceRequests')
  const billsInterval = useLiveInterval(15_000)
  const bills = useApiQuery({ queryKey: ['db', 'bills', 'table', session.token], queryFn: () => api.page('bills'), refetchInterval: billsInterval }).data?.items ?? []
  const items = byId(useCol('items').data)
  const table = useCol('tables').data.find((t) => t.id === session.tableId)
  const area = useCol('areas').data.find((a) => a.id === table?.areaId)
  const floor = useCol('floors').data.find((f) => f.id === area?.floorId)
  const cart = useCart((s) => s.lines)
  const [paying, setPaying] = useState(false)
  const [redirecting, setRedirecting] = useState(false)
  const qc = useQueryClient()
  // Nút VNPay chỉ hiện khi máy chủ đã có mã VNPay (VNPAY_TMN_CODE, VNPAY_HASH_SECRET)
  const vnpayOn = useApiQuery({ queryKey: ['vnpay-status'], queryFn: api.vnpayStatus, staleTime: 5 * 60_000 }).data?.enabled
  const order = ordersQ.data.find((o) => o.id === session.orderId && o.status === 'OPEN')
  const paid = !order && bills.find((b) => b.orderId === session.orderId && b.status === 'PAID')
  const paidId = paid ? paid.id : null
  useEffect(() => {
    if (paidId) qc.invalidateQueries({ queryKey: ['db'] })
  }, [paidId, qc])

  if (ordersQ.error?.status === 401) {
    return <EmptyState icon={Armchair} title="Phiên tại bàn đã hết hạn" className="min-h-[60dvh]" action={<Button onClick={onLeave}>Vào bàn lại</Button>}>Phiên tại bàn có hiệu lực 4 giờ.</EmptyState>
  }
  const mine = lines.filter((l) => l.orderId === session.orderId)
  const live = mine.filter((l) => l.status !== 'CANCELLED')
  const total = live.reduce((s, l) => s + l.qty * l.unitPrice, 0)
  const billAsked = reqs.some((r) => r.type === 'REQUEST_BILL' && r.status !== 'DONE')
  const transferSaid = reqs.some((r) => r.type === 'TRANSFERRED' && r.status !== 'DONE')
  const ask = (type, ok = 'Đã báo nhân viên') => run(() => api.createServiceRequest(type), ok).catch(() => {})
  const cartLive = cart.filter((l) => items[l.itemId])
  const cartSum = cartTotals(cart, items)
  const soldOut = cartLive.filter((l) => !items[l.itemId].isAvailable).length

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <header className="flex flex-wrap items-center justify-between gap-6 rounded-site bg-brand-700 p-6 text-white lg:p-8">
        <div>
          <p className="text-s4 font-medium text-brand-100">Bàn của tôi</p>
          <h1 className="text-d2 font-extrabold tracking-tight tabular-nums">Bàn {session.tableCode}</h1>
          <p className="mt-1 text-s3 text-brand-50">{[floor?.name, area?.name, order && `${order.guestCount} khách`, order && `đã ngồi ${since(order.openedAt)}`].filter(Boolean).join(' · ')}</p>
        </div>
        {order && <Button asChild variant="inverse" size="lg"><Link to="/menu"><Plus size={18} aria-hidden="true" />Gọi thêm món</Link></Button>}
      </header>

      {paid && <div className="mt-8"><PaidNotice bill={paid} onLeave={onLeave} /></div>}
      {!order && !paid && !ordersQ.isLoading && (
        <EmptyState icon={Armchair} title="Bàn đã đóng" className="py-16" action={<Button onClick={onLeave}>Về trang chủ</Button>}>Nhân viên đã đóng bàn. Cảm ơn quý khách!</EmptyState>
      )}

      {order && (
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
          <section aria-labelledby="mon-da-goi">
            {cartLive.length > 0 && (
              <div className="mb-10">
                <h2 className="text-d3 font-extrabold text-ink">Món chờ gọi <span className="text-s3 font-medium text-ink-soft">{cartSum.count} phần</span></h2>
                <p className="mt-1 text-s4 text-ink-soft">Kiểm tra số lượng, ghi chú cho bếp rồi bấm Gọi món.</p>
                <div className="mt-4"><CartLines lines={cartLive} items={items} /></div>
                <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
                  {soldOut > 0 && <p className="text-s4 text-danger">Bỏ {soldOut} món tạm hết rồi gọi.</p>}
                  <SendToKitchen lines={cartLive} total={cartSum.total} disabled={soldOut > 0} />
                </div>
              </div>
            )}
            {(mine.length > 0 || !cartLive.length) && <h2 id="mon-da-goi" className="text-d3 font-extrabold text-ink">Món đã gọi <span className="text-s3 font-medium text-ink-soft">{live.length} món</span></h2>}
            {!mine.length
              ? !cartLive.length && <EmptyState icon={UtensilsCrossed} title="Bàn chưa gọi món" className="py-14" action={<Button asChild><Link to="/menu">Xem thực đơn</Link></Button>}>Chọn món ở thực đơn, món sẽ hiện ở đây để bạn gọi.</EmptyState>
              : (
                <ul className="mt-4 list-none divide-y divide-brand-100 rounded-site p-0 ring-1 ring-brand-100">
                  {mine.map((l) => (
                    <li key={l.id} className="grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 p-4 sm:grid-cols-[64px_minmax(0,1fr)_180px_auto]">
                      <DishPhoto src={items[l.itemId]?.image} alt="" className="size-14 rounded-panel sm:size-16" />
                      <div className="min-w-0">
                        <p className={l.status === 'CANCELLED' ? 'text-ink-soft line-through' : 'font-semibold text-ink'}>{l.qty} × {items[l.itemId]?.name}</p>
                        {l.note && <p className="truncate text-s5 text-ink-soft">Ghi chú: {l.note}</p>}
                        {l.status === 'PENDING' && (
                          <button type="button" disabled={run.pending} onClick={() => run(() => api.cancelOrderItem(l.id, 'Khách tự hủy'), 'Đã hủy món').catch(() => {})} className="mt-1 inline-flex cursor-pointer items-center gap-1 text-s6 font-semibold text-danger hover:underline">
                            <X size={13} aria-hidden="true" />Hủy món
                          </button>
                        )}
                      </div>
                      <ItemProgress status={l.status} className="col-span-3 col-start-2 sm:col-span-1 sm:col-start-auto" />
                      <Money value={l.qty * l.unitPrice} className="row-start-1 col-start-3 text-right text-ink sm:col-start-4" />
                    </li>
                  ))}
                </ul>
              )}
          </section>

          <aside className="space-y-5 lg:sticky lg:top-[92px]">
            <div className="rounded-site bg-brand-50 p-5">
              <h2 className="text-s2 font-bold text-ink">Thanh toán</h2>
              <div className="mt-2 flex items-baseline justify-between"><span className="text-s4 text-ink-soft">Tạm tính</span><Money value={total} className="text-d4 font-extrabold text-brand-800" /></div>
              <div className={vnpayOn ? 'mt-4 grid grid-cols-2 gap-2' : 'mt-4'}>
                <Button variant={paying ? 'primary' : 'outline'} className={vnpayOn ? 'w-full px-3' : 'w-full'} disabled={!live.length} onClick={() => setPaying((p) => !p)} aria-expanded={paying}>
                  <QrCode size={16} aria-hidden="true" />{transferSaid ? 'Đã báo CK' : 'Chuyển khoản QR'}
                </Button>
                {vnpayOn && (
                  <Button variant={paying ? 'outline' : 'primary'} className="w-full px-3" disabled={!live.length || redirecting} loading={redirecting}
                    onClick={() => { setRedirecting(true); api.vnpayCreate(order.id).then((r) => { window.location.href = r.payUrl }, (e) => { setRedirecting(false); toast.error(e.message) }) }}>
                    <CreditCard size={16} aria-hidden="true" />VNPay (tự động)
                  </Button>
                )}
              </div>
              {vnpayOn && (
                <p className="mt-2 text-s6 text-ink-soft">VNPay tự xác nhận và đóng bàn; Chuyển khoản QR cần thu ngân kiểm tra giao dịch.</p>
              )}
              <Button variant={billAsked ? 'secondary' : 'outline'} className="mt-2 w-full" disabled={billAsked} loading={run.pending} onClick={() => ask('REQUEST_BILL', 'Đã báo thu ngân')}>
                <ReceiptText size={16} aria-hidden="true" />{billAsked ? 'Đã gọi thu ngân, vui lòng chờ' : 'Gọi thu ngân (tiền mặt / thẻ)'}
              </Button>
              {paying && <PayByQr orderId={order.id} amountKey={total} pending={run.pending} notified={transferSaid} onNotify={() => ask('TRANSFERRED', 'Đã báo thu ngân kiểm tra tiền chuyển khoản')} />}
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
