import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCheck, Copy, CreditCard, QrCode, ReceiptText } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Money } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { api } from '@/services/api'
import { copyText } from '@/utils/clipboard'
import { cn } from '@/utils/cn'

/**
 * Mã VietQR vào tài khoản nhà hàng, đúng số tiền máy chủ tính (gồm phụ thu nếu có) và nội dung DH{mã đơn}.
 * Chuyển xong khách bấm báo; thu ngân kiểm tra app ngân hàng rồi xác nhận, đơn đóng và hóa đơn tự sinh.
 */
export function PayByQr({ orderId, amountKey, onNotify, notified, pending }) {
  const qc = useQueryClient()
  const [simulating, setSimulating] = useState(false)
  const q = useQuery({ queryKey: ['db', 'payment-qr', orderId, amountKey ?? 0], queryFn: () => api.paymentQr(orderId), retry: false })
  if (q.isLoading) return <p className="mt-3 text-center text-s5 text-ink-soft">Đang tạo mã…</p>
  if (!q.data) return <p className="mt-3 text-center text-s5 text-danger">{q.error?.message}</p>
  const p = q.data
  return (
    <div className="mt-4 rounded-panel bg-white p-4 text-center ring-1 ring-brand-100">
      <img src={p.qrUrl} alt={`Mã VietQR ${p.amount} đồng, nội dung ${p.content}`} className="mx-auto w-56 max-w-full" />
      <p className="mt-2 text-s5 text-ink">Mở app ngân hàng quét mã · Số tiền <b><Money value={p.amount} /></b></p>
      <p className="text-s6 text-ink-soft">{p.bankId} · {p.bankAccount} · {p.accountName} · Nội dung <b>{p.content}</b></p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Button size="sm" variant="outline" onClick={() => copyText(p.bankAccount, 'số tài khoản')}>
          <Copy size={14} aria-hidden="true" />Chép STK
        </Button>
        <Button size="sm" variant="outline" onClick={() => copyText(p.content, `nội dung ${p.content}`)}>
          <Copy size={14} aria-hidden="true" />Chép {p.content}
        </Button>
      </div>
      <p className="mt-3 rounded-panel bg-brand-50 p-3 text-s5 text-brand-900">Giữ nguyên số tiền và nội dung <b>{p.content}</b> để thu ngân đối chiếu, sau đó bấm xác nhận.</p>
      <Button className="mt-3 w-full" disabled={notified} loading={pending} onClick={onNotify}>
        {notified ? 'Đã báo, thu ngân đang kiểm tra' : 'Tôi đã chuyển khoản'}
      </Button>
      {p.simulate && (
        <Button variant="outline" className="mt-2 w-full" loading={simulating} onClick={() => { setSimulating(true); api.simulateTransfer(orderId).then(() => qc.invalidateQueries({ queryKey: ['db'] })).finally(() => setSimulating(false)) }}>
          Demo: giả lập ngân hàng báo đã nhận tiền
        </Button>
      )}
    </div>
  )
}

/** Hộp thoại chọn hình thức thanh toán (gộp chuyển khoản QR, VNPay và gọi thu ngân vào một nút). */
export function TablePayDialog({ open, onOpenChange, tableCode, orderId, total, vnpayOn, pending, billAsked, transferSaid, onAsk }) {
  const [method, setMethod] = useState(transferSaid ? 'QR' : vnpayOn ? 'VNPAY' : 'QR')
  const [redirecting, setRedirecting] = useState(false)
  const options = [
    { key: 'QR', label: 'Chuyển khoản QR', icon: QrCode },
    ...(vnpayOn ? [{ key: 'VNPAY', label: 'VNPay', icon: CreditCard }] : []),
    { key: 'CASHIER', label: 'Gọi thu ngân', icon: ReceiptText },
  ]
  const startVnpay = () => {
    setRedirecting(true)
    api.vnpayCreate(orderId).then((r) => { window.location.href = r.payUrl }, (e) => { setRedirecting(false); toast.error(e.message) })
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={`Thanh toán · Bàn ${tableCode}`} description={`Tạm tính ${total.toLocaleString('vi-VN')} đ`} className="font-sans">
        <div role="tablist" aria-label="Hình thức thanh toán" className={cn('grid gap-1.5 rounded-control bg-brand-50 p-1', options.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
          {options.map(({ key, label, icon: Icon }) => {
            const on = method === key
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setMethod(key)}
                className={cn(
                  'flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg px-2 py-2 text-s6 font-semibold transition focus-visible:outline-2 focus-visible:outline-brand-700 sm:flex-row sm:text-s5',
                  on ? 'bg-white text-brand-700 shadow-soft' : 'text-ink-soft hover:bg-brand-100/70 hover:text-ink',
                )}
              >
                <Icon size={15} aria-hidden="true" />
                <span>{label}</span>
              </button>
            )
          })}
        </div>

        {method === 'QR' && (
          <PayByQr orderId={orderId} amountKey={total} pending={pending} notified={transferSaid} onNotify={() => onAsk('TRANSFERRED', 'Đã báo thu ngân kiểm tra tiền chuyển khoản')} />
        )}

        {method === 'VNPAY' && vnpayOn && (
          <div className="mt-4 space-y-3 rounded-panel bg-brand-50 p-4 text-center">
            <p className="text-s4 text-ink">Thanh toán qua cổng <b>VNPay</b> (<Money value={total} />). Hệ thống tự xác nhận, đóng bàn và xuất hóa đơn ngay sau khi hoàn tất.</p>
            <Button size="lg" className="w-full" disabled={redirecting} loading={redirecting} onClick={startVnpay}>
              <CreditCard size={16} aria-hidden="true" />Thanh toán qua VNPay
            </Button>
          </div>
        )}

        {method === 'CASHIER' && (
          <div className="mt-4 space-y-3 rounded-panel bg-brand-50 p-4 text-center">
            <p className="text-s4 text-ink">Thu ngân sẽ ra bàn hỗ trợ thanh toán bằng <b>tiền mặt hoặc thẻ</b> (<Money value={total} />).</p>
            <Button size="lg" className="w-full" disabled={billAsked} loading={pending} onClick={() => onAsk('REQUEST_BILL', 'Đã báo thu ngân')}>
              <ReceiptText size={16} aria-hidden="true" />{billAsked ? 'Đã gọi thu ngân, vui lòng chờ' : 'Gọi thu ngân tại bàn'}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** Sau khi thanh toán: cảm ơn và link hóa đơn tự sinh. */
export function PaidNotice({ bill, onLeave }) {
  return (
    <div className="rounded-site bg-brand-100 p-8 text-center">
      <CheckCheck size={36} className="mx-auto text-brand-700" aria-hidden="true" />
      <p className="mt-3 text-d4 font-bold text-brand-900">Đã thanh toán <Money value={bill.total} /></p>
      <p className="text-s3 text-brand-900">Hóa đơn {bill.billNo}. Cảm ơn quý khách!</p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <Button asChild variant="outline"><a href={`/invoice/${bill.lookupToken}`} target="_blank" rel="noreferrer">Xem, in hoặc lưu hóa đơn</a></Button>
        <Button onClick={onLeave}>Về trang chủ</Button>
      </div>
    </div>
  )
}
