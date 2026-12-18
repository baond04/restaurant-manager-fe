import { CheckCheck } from 'lucide-react'
import { Money } from '@/components/brand'
import { VnpayPayment } from '@/components/common/VnpayPayment'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'

export function TablePayDialog({ open, onOpenChange, tableCode, orderId, total, vnpayOn }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={`Thanh toán · Bàn ${tableCode}`} className="font-sans">
        {vnpayOn === true
          ? <VnpayPayment orderId={orderId} amountKey={total} scope="table" />
          : <p role="status" className="py-4 text-center text-s4 text-ink-soft">{vnpayOn === false ? 'VNPay hiện chưa khả dụng.' : 'Đang tải…'}</p>}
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
      <p className="text-s3 text-brand-900">Hóa đơn {bill.billNo}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <Button asChild variant="outline"><a href={`/invoice/${bill.lookupToken}`} target="_blank" rel="noreferrer">Xem, in hoặc lưu hóa đơn</a></Button>
        <Button onClick={onLeave}>Về trang chủ</Button>
      </div>
    </div>
  )
}
