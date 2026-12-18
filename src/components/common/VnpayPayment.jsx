import { QRCodeSVG } from 'qrcode.react'
import { Copy, ExternalLink } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Money } from '@/components/brand'
import { useApiQuery } from '@/hooks/useApi'
import { api } from '@/services/api'
import { copyText } from '@/utils/clipboard'

const LINK_LIFETIME = 15 * 60_000 - 5000

export function VnpayPayment({ orderId, amountKey, scope, newTab = false }) {
  const link = useApiQuery({
    queryKey: ['vnpay-link', scope, orderId, amountKey],
    queryFn: () => api.vnpayCreate(orderId, scope),
    staleTime: Infinity,
    gcTime: 0,
  })
  const [expiredUrl, setExpiredUrl] = useState(null)
  const payUrl = link.data?.payUrl

  useEffect(() => {
    if (!payUrl) return
    const timeout = setTimeout(() => setExpiredUrl(payUrl), Math.max(0, LINK_LIFETIME - (Date.now() - link.dataUpdatedAt)))
    return () => clearTimeout(timeout)
  }, [payUrl, link.dataUpdatedAt])

  if (link.isError || (payUrl && expiredUrl === payUrl)) {
    return (
      <div className="space-y-3 py-4 text-center">
        <p role="alert" className="text-s4 text-danger">{link.isError ? link.error.message : 'Mã thanh toán đã hết hạn'}</p>
        <Button variant="outline" loading={link.isFetching} onClick={() => link.refetch()}>Tạo mã mới</Button>
      </div>
    )
  }

  if (!link.data) return <p role="status" className="py-4 text-center text-s4 text-ink-soft">Đang tạo mã…</p>

  return (
    <div className="space-y-3 py-3 text-center">
      <QRCodeSVG value={payUrl} size={224} marginSize={2} title="Mã QR thanh toán VNPay" className="mx-auto h-auto max-w-full" />
      <p className="text-s4 text-ink">Số tiền <Money value={link.data.amount} className="font-bold" /> <span className="text-ink-soft">· Hiệu lực 15 phút</span></p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button asChild><a href={payUrl} target={newTab ? '_blank' : undefined} rel={newTab ? 'noreferrer' : undefined}><ExternalLink size={16} aria-hidden="true" />Mở trang VNPay</a></Button>
        <Button variant="outline" onClick={() => copyText(payUrl, 'link thanh toán VNPay')}><Copy size={16} aria-hidden="true" />Sao chép link</Button>
      </div>
    </div>
  )
}
