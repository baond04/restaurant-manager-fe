import { CalendarDays, Clock, MapPin, Phone } from 'lucide-react'
import { Link } from 'react-router'
import { DishPhoto } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { usePublicSettings } from '@/hooks/useApi'

/** Liên hệ: giới thiệu nhà hàng, địa chỉ, điện thoại, giờ mở cửa, quy định, bản đồ. Thông tin lấy từ trang Cài đặt nhà hàng. */
export default function ContactPage() {
  const info = usePublicSettings()
  const name = info?.name ?? 'Nhà Hàng Cam'
  const address = info?.address ?? ''
  const rules = (info?.policies ?? '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean)
  const mapQuery = encodeURIComponent(`${name}, ${address}`)
  const contacts = [
    [MapPin, 'Địa chỉ', address, `https://www.google.com/maps/search/?api=1&query=${mapQuery}`],
    [Phone, 'Điện thoại', info?.phone, info?.phone && `tel:${info.phone.replace(/\s/g, '')}`],
    [Clock, 'Giờ mở cửa', info?.openHours],
  ]

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <section className="grid items-center gap-10 lg:grid-cols-2">
        <div>
          <p className="text-s3 font-semibold text-brand-700">Giới thiệu</p>
          <h1 className="mt-1 text-d2 font-extrabold tracking-tight text-ink">{name}</h1>
          <p className="mt-4 text-s2 text-ink-soft">
            Quán cơm và lẩu Việt giữa lòng Hà Nội: món ba miền nấu mỗi ngày từ nguyên liệu tươi, không gian ấm cho bữa cơm gia đình,
            tiệc bạn bè và tiếp khách. Đặt bàn trước trên web, đến quán chọn bàn để gọi món và thanh toán ngay trên điện thoại.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild size="lg"><Link to="/booking"><CalendarDays size={18} aria-hidden="true" />Đặt bàn</Link></Button>
            {info?.phone && <Button asChild size="lg" variant="outline"><a href={`tel:${info.phone.replace(/\s/g, '')}`}><Phone size={18} aria-hidden="true" />Gọi {info.phone}</a></Button>}
          </div>
        </div>
        <div className="grid grid-cols-5 gap-3">
          <DishPhoto src="/img/interior.jpg" alt="Không gian nhà hàng" className="col-span-3 h-64 rounded-site sm:h-80" />
          <DishPhoto src="/img/khonggian.jpg" alt="Bàn ăn trong nhà hàng" className="col-span-2 h-64 rounded-site sm:h-80" />
        </div>
      </section>

      <section aria-labelledby="lien-he" className="mt-14 grid gap-8 lg:grid-cols-[380px_minmax(0,1fr)]">
        <div className="space-y-4">
          <h2 id="lien-he" className="text-d3 font-extrabold text-ink">Liên hệ</h2>
          <ul className="list-none space-y-3 p-0">
            {contacts.map(([Icon, label, value, href]) => (
              <li key={label} className="flex gap-4 rounded-site bg-brand-50 p-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-brand-700"><Icon size={20} aria-hidden="true" /></span>
                <div className="min-w-0">
                  <p className="text-s5 text-ink-soft">{label}</p>
                  {href
                    ? <a href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className="text-s2 font-semibold text-ink hover:text-brand-800">{value}</a>
                    : <p className="text-s2 font-semibold text-ink">{value ?? '…'}</p>}
                </div>
              </li>
            ))}
          </ul>
          {rules.length > 0 && (
            <div className="rounded-site p-5 ring-1 ring-brand-100">
              <h3 className="text-s2 font-bold text-ink">Quy định của quán</h3>
              <ul className="mt-2 list-none space-y-1.5 p-0 text-s4 text-ink-soft">{rules.map((r) => <li key={r} className="flex gap-2"><span aria-hidden="true" className="text-brand-700">•</span>{r}</li>)}</ul>
            </div>
          )}
        </div>
        {address && (
          <iframe title={`Bản đồ ${name}`} src={`https://www.google.com/maps?q=${mapQuery}&output=embed`} loading="lazy" referrerPolicy="no-referrer-when-downgrade"
            className="h-80 w-full rounded-site border-0 ring-1 ring-brand-100 lg:h-full lg:min-h-[420px]" />
        )}
      </section>
    </div>
  )
}
