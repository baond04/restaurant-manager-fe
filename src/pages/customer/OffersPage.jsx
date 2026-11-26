import { useQuery } from '@tanstack/react-query'
import { Check, Copy, TicketPercent } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { EmptyState, PageLoader } from '@/components/data/EmptyState'
import { Button } from '@/components/ui/button'
import { api } from '@/services/api'
import { dayjs, money } from '@/utils/format'

const wrap = 'mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'

/** Ưu đãi đang chạy: khách xem mã, điều kiện, hạn dùng và đọc mã cho thu ngân khi thanh toán. */
export default function OffersPage() {
  const q = useQuery({ queryKey: ['db', 'publicVouchers'], queryFn: api.publicVouchers, staleTime: 60_000 })
  if (q.isLoading) return <PageLoader className="min-h-[60dvh]" />
  const list = q.data ?? []
  return (
    <div className={`${wrap} py-10 lg:py-14`}>
      <h1 className="text-d3 font-extrabold text-ink lg:text-d2">Ưu đãi</h1>
      <p className="mt-2 max-w-2xl text-s3 text-ink-soft">Đọc mã cho thu ngân khi thanh toán tại quầy. Mỗi hóa đơn dùng một mã; ưu đãi áp dụng trên tạm tính trước VAT.</p>
      {!list.length && <EmptyState icon={TicketPercent} title="Hiện chưa có ưu đãi" className="mt-8 rounded-site bg-brand-50">Quay lại sau nhé, nhà hàng thường có ưu đãi vào cuối tuần và dịp lễ.</EmptyState>}
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((v) => <OfferCard key={v.code} v={v} />)}
      </div>
      <div className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-site bg-brand-700 p-6 text-white lg:p-8">
        <p className="text-d4 font-bold">Đặt bàn trước để chắc chắn có chỗ</p>
        <Button asChild variant="inverse" size="lg"><Link to="/booking">Đặt bàn</Link></Button>
      </div>
    </div>
  )
}

function OfferCard({ v }) {
  const [copied, setCopied] = useState(false)
  const daysLeft = dayjs(v.endAt).diff(dayjs(), 'day')
  const copy = () => navigator.clipboard?.writeText(v.code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) }, () => {})
  return (
    <article className="flex flex-col overflow-hidden rounded-site border border-brand-200 bg-white">
      <div className="flex items-baseline gap-2 bg-brand-50 px-5 pt-5 pb-4">
        <span className="text-d3 font-extrabold text-brand-700 tabular-nums">{v.type === 'PERCENT' ? `${v.value}%` : money(v.value)}</span>
        <span className="text-s4 font-medium text-brand-900">{v.type === 'PERCENT' && v.maxDiscount ? `tối đa ${money(v.maxDiscount)}` : 'giảm trực tiếp'}</span>
      </div>
      <div className="flex flex-1 flex-col gap-2 border-t border-dashed border-brand-200 p-5">
        <h2 className="text-s2 font-bold text-ink">{v.name}</h2>
        <ul className="list-none space-y-1 p-0 text-s4 text-ink-soft">
          <li>{v.minOrderAmount > 0 ? `Hóa đơn từ ${money(v.minOrderAmount)}` : 'Không yêu cầu giá trị tối thiểu'}</li>
          <li>Hạn đến {dayjs(v.endAt).format('DD/MM/YYYY')}{daysLeft <= 3 && <b className="text-brand-700"> · còn {Math.max(daysLeft, 0) || 'dưới 1'} ngày</b>}</li>
          {v.remaining != null && <li>Còn {v.remaining} lượt</li>}
        </ul>
        <button type="button" onClick={copy} aria-label={`Sao chép mã ${v.code}`}
          className="mt-auto flex h-11 cursor-pointer items-center justify-between rounded-control border-2 border-dashed border-brand-300 px-4 font-mono text-s3 font-bold tracking-wider text-brand-800 transition hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-700">
          {v.code}{copied ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
        </button>
      </div>
    </article>
  )
}
