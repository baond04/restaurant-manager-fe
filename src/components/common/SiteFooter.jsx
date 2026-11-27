import { Clock, MapPin, Phone } from 'lucide-react'
import { Link } from 'react-router'
import { Logo } from '@/components/brand'
import { usePublicSettings } from '@/hooks/useApi'
import { cn } from '@/utils/cn'

const YEAR = new Date().getFullYear()

/** Chân trang dùng chung cho toàn bộ ứng dụng. */
export default function SiteFooter({ className }) {
  const info = usePublicSettings()
  return (
    <footer className={cn('border-t border-brand-100 bg-brand-50/40', className)}>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-1">
            <Link to="/" aria-label="Trang chủ"><Logo /></Link>
            <p className="text-s5 text-ink-soft">Hương vị Việt ấm cúng · Đặt bàn & gọi món tại bàn.</p>
          </div>

          <nav aria-label="Liên kết chân trang" className="flex flex-wrap gap-x-6 gap-y-2 text-s4 font-medium text-ink-soft">
            <Link to="/menu" className="transition hover:text-brand-700">Thực đơn</Link>
            <Link to="/booking" className="transition hover:text-brand-700">Đặt bàn</Link>
            <Link to="/offers" className="transition hover:text-brand-700">Ưu đãi</Link>
            <Link to="/contact" className="transition hover:text-brand-700">Liên hệ</Link>
            <Link to="/credits" className="transition hover:text-brand-700">Nguồn ảnh</Link>
            <Link to="/staff/login" className="transition hover:text-brand-700">Nhân viên</Link>
          </nav>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-s5 text-ink-soft">
            <span className="inline-flex items-center gap-1.5">
              <MapPin size={15} className="shrink-0 text-brand-700" aria-hidden="true" />
              {info?.address || 'Nguyễn Trãi, Thanh Xuân, Hà Nội'}
            </span>
            <a href={`tel:${(info?.phone || '02437654321').replace(/\s+/g, '')}`} className="inline-flex items-center gap-1.5 transition hover:text-brand-700">
              <Phone size={15} className="shrink-0 text-brand-700" aria-hidden="true" />
              {info?.phone || '024 3765 4321'}
            </a>
            <span className="inline-flex items-center gap-1.5">
              <Clock size={15} className="shrink-0 text-brand-700" aria-hidden="true" />
              {info?.openHours || '10:00 – 22:00'}
            </span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-brand-100 pt-4 text-s6 text-ink-soft">
          <span>© {YEAR} {info?.name || 'Nhà Hàng Cam'}.</span>
          <span>Đặt bàn trực tuyến · Gọi món tại bàn · QR & VNPay</span>
        </div>
      </div>
    </footer>
  )
}

