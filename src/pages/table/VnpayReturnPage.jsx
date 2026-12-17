import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCheck, CircleAlert } from 'lucide-react'
import { useEffect } from 'react'
import { Link, useLocation } from 'react-router'
import { Money } from '@/components/brand'
import { PageLoader } from '@/components/data/EmptyState'
import { Button } from '@/components/ui/button'
import { api } from '@/services/api'

/**
 * VNPay chuyển khách về đây kèm kết quả có chữ ký (?vnp_...). Gửi nguyên chuỗi lên máy chủ để kiểm chữ ký và đóng đơn;
 * máy chủ ghi một lần theo mã giao dịch nên tải lại trang không thu hai lần.
 */
import { useStaff } from '@/stores/authStore'

export default function VnpayReturnPage({ staff = false }) {
  const { user: staffUser } = useStaff()
  const qc = useQueryClient()
  const { search } = useLocation()
  const q = useQuery({ queryKey: ['vnpay-return', search], queryFn: () => api.vnpayReturn(search), retry: false, staleTime: Infinity })
  const r = q.data ?? { result: 'INVALID', message: q.error?.message ?? 'Không đọc được kết quả thanh toán' }
  const ok = r.result === 'PAID' || r.result === 'ALREADY_CLOSED'
  useEffect(() => {
    if (ok) qc.invalidateQueries({ queryKey: ['db'] })
  }, [ok, qc])
  if (q.isLoading) return <PageLoader className="min-h-[60dvh]" />
  const backTo = staff ? (staffUser ? '/staff/bills' : '/') : '/ban'
  const backLabel = staff
    ? (staffUser ? (ok ? 'Về trang Hóa đơn' : 'Quay lại Hóa đơn') : 'Về trang chủ')
    : (ok ? 'Về bàn của tôi' : 'Quay lại thanh toán')
  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center">
      <div className={`rounded-site p-8 ${ok ? 'bg-brand-100' : 'bg-mute'}`}>
        {ok ? <CheckCheck size={44} className="mx-auto text-brand-700" aria-hidden="true" /> : <CircleAlert size={44} className="mx-auto text-danger" aria-hidden="true" />}
        <h1 className="mt-3 text-d4 font-extrabold text-ink">{ok ? 'Thanh toán VNPay thành công' : 'Thanh toán chưa hoàn tất'}</h1>
        {r.amount != null && <p className="mt-1 text-s3 text-ink">Số tiền <Money value={r.amount} /></p>}
        <p className="mt-2 text-s4 text-ink-soft">{r.message}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {r.lookupToken && <Button asChild variant="outline"><a href={`/invoice/${r.lookupToken}`} target="_blank" rel="noreferrer">Xem hóa đơn</a></Button>}
          <Button asChild><Link to={backTo}>{backLabel}</Link></Button>
        </div>
      </div>
    </div>
  )
}
