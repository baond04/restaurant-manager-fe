import { CheckCheck, CreditCard } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Money } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { api } from '@/services/api'

/** Hộp thoại thanh toán của khách tại bàn (chỉ hỗ trợ cổng VNPay trực tuyến). */
export function TablePayDialog({ open, onOpenChange, tableCode, orderId, total, vnpayOn }) {
  const [redirecting, setRedirecting] = useState(false)
  const startVnpay = () => {
    setRedirecting(true)
    api.vnpayCreate(orderId).then((r) => { window.location.href = r.payUrl }, (e) => { setRedirecting(false); toast.error(e.message) })
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={`Thanh toán · Bàn ${tableCode}`} description={`Tạm tính ${total.toLocaleString('vi-VN')} đ`} className="font-sans">
        {vnpayOn ? (
          <div className="space-y-3 rounded-panel bg-brand-50 p-4 text-center">
            <p className="text-s4 text-ink">Thanh toán qua cổng <b>VNPay</b> (<Money value={total} />). Hệ thống tự xác nhận, đóng bàn và xuất hóa đơn ngay sau khi hoàn tất.</p>
            <Button size="lg" className="w-full" disabled={redirecting} loading={redirecting} onClick={startVnpay}>
              <CreditCard size={16} aria-hidden="true" />Thanh toán qua VNPay
            </Button>
          </div>
        ) : (
          <p className="rounded-panel bg-brand-50 p-4 text-center text-s4 text-ink">
            Cổng thanh toán VNPay hiện chưa được cấu hình. Quý khách vui lòng thanh toán trực tiếp tại quầy thu ngân.
          </p>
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
