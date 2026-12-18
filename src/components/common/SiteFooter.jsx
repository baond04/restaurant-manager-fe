import { Clock, MapPin, Phone } from 'lucide-react'
import { Link } from 'react-router'
import { Logo } from '@/components/brand'
import { usePublicSettings } from '@/hooks/useApi'
import { cn } from '@/utils/cn'

const YEAR = new Date().getFullYear()

/** Chân trang dùng chung cho trang khách hàng (bố cục 3 cột). */
export default function SiteFooter({ className }) {
  const info = usePublicSettings()
  return (
    <footer className={cn('border-t border-brand-100 bg-brand-50/40', className)}>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-2">
            <Link to="/" aria-label="Trang chủ" className="inline-block"><Logo /></Link>
            <p className="max-w-xs text-s5 text-ink-soft">Hương vị Việt ấm cúng, phục vụ tận tâm mỗi ngày.</p>
          </div>

          <div>
            <p className="text-s5 font-semibold text-ink">Khám phá</p>
            <nav aria-label="Liên kết chân trang" className="mt-2.5 flex flex-col gap-2 text-s4 text-ink-soft">
              <Link to="/menu" className="w-fit transition hover:text-brand-700">Thực đơn</Link>
              <Link to="/booking" className="w-fit transition hover:text-brand-700">Đặt bàn</Link>
              <Link to="/contact" className="w-fit transition hover:text-brand-700">Liên hệ</Link>
            </nav>
          </div>

          <div>
            <p className="text-s5 font-semibold text-ink">Liên hệ</p>
            <div className="mt-2.5 flex flex-col gap-2 text-s5 text-ink-soft">
              <span className="inline-flex items-start gap-2">
                <MapPin size={15} className="mt-0.5 shrink-0 text-brand-700" aria-hidden="true" />
                <span>{info?.address || 'Nguyễn Trãi, Thanh Xuân, Hà Nội'}</span>
              </span>
              <a href={`tel:${(info?.phone || '02437654321').replace(/\s+/g, '')}`} className="inline-flex w-fit items-center gap-2 transition hover:text-brand-700">
                <Phone size={15} className="shrink-0 text-brand-700" aria-hidden="true" />
                <span>{info?.phone || '024 3765 4321'}</span>
              </a>
              <span className="inline-flex items-center gap-2">
                <Clock size={15} className="shrink-0 text-brand-700" aria-hidden="true" />
                <span>{info?.openHours || '10:00 – 22:00'}</span>
              </span>
            </div>
          </div>
        </div>

        <div className="mt-6 border-t border-brand-100 pt-4 text-s6 text-ink-soft">
          <span>© {YEAR} {info?.name || 'Nhà Hàng Cam'}.</span>
        </div>
      </div>
    </footer>
  )
}

