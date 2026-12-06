import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCheck, Copy } from 'lucide-react'
import { useState } from 'react'
import { Money } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { api } from '@/services/api'
import { copyText } from '@/utils/clipboard'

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
