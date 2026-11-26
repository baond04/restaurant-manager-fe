import { Armchair, CalendarDays, House, LogOut, MessageCircle, ShoppingBag, User, UserRound, UtensilsCrossed } from 'lucide-react'
import { Suspense, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Logo } from '@/components/brand'
import { PageLoader } from '@/components/data/EmptyState'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import ChatWidget from '@/components/chat/ChatWidget'
import JoinDialog from '@/components/table/JoinDialog'
import { usePublicSettings } from '@/hooks/useApi'
import { signOut } from '@/services/api'
import { useAreaSession } from '@/services/httpClient'
import { useCustomer } from '@/stores/authStore'
import { useCart } from '@/stores/cartStore'
import { useTable } from '@/stores/tableStore'
import { cn } from '@/utils/cn'

const LINKS = [['/', 'Trang chủ'], ['/menu', 'Thực đơn'], ['/booking', 'Đặt bàn'], ['/contact', 'Liên hệ']]
/** Tên gọi: hai chữ cuối ("Nguyễn Văn An" -> "Văn An"). */
const shortName = (name) => name.split(' ').slice(-2).join(' ')

export default function SiteLayout() {
  // Trang khách chỉ dùng phiên khách (cookie riêng); đang giữ phiên nhân viên thì đổi sang phiên khách
  const ready = useAreaSession('CUSTOMER')
  const me = useCustomer()
  const info = usePublicSettings()
  const session = useTable((s) => s.session)
  const add = useCart((s) => s.add)
  const nav = useNavigate()
  const [chat, setChat] = useState(false)
  const [join, setJoin] = useState(false)
  const toTable = () => (session ? nav('/ban') : setJoin(true))

  // Chờ khôi phục phiên (cookie refresh), nếu không trang Tài khoản sẽ tưởng chưa đăng nhập khi tải lại.
  if (!ready) return <PageLoader />

  return (
    <div className="flex min-h-dvh flex-col bg-white font-sans text-body text-ink">
      <header className="sticky top-0 z-40 border-b border-brand-100 bg-white">
        <div className="mx-auto flex h-[68px] max-w-7xl items-center gap-8 px-4 sm:px-6 lg:px-8">
          <Link to="/" aria-label="Trang chủ"><Logo /></Link>
          {/* Tab đang mở: chữ cam và gạch cam sát đáy header */}
          <nav aria-label="Chính" className="hidden self-stretch lg:flex">
            {LINKS.map(([to, label]) => (
              <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => cn('relative flex items-center px-4 text-s3 font-medium transition hover:text-brand-700',
                'after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-t-full after:bg-brand-600 after:transition-transform',
                isActive ? 'font-semibold text-brand-700 after:scale-x-100' : 'text-ink after:scale-x-0')}>{label}</NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Button onClick={toTable} variant={session ? 'secondary' : 'primary'} className="hidden lg:inline-flex"><Armchair size={17} aria-hidden="true" />{session ? `Bàn ${session.tableCode}` : 'Vào bàn'}</Button>
            <CartButton to={session ? '/ban' : '/cart'} />
            <AccountMenu me={me} />
          </div>
        </div>
      </header>

      <main className="flex-1 pb-20 lg:pb-0"><Suspense fallback={<PageLoader className="min-h-[60dvh]" />}><Outlet /></Suspense></main>

      <footer className="border-t border-brand-100 pb-20 lg:pb-0">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-s5 text-ink-soft sm:px-6 lg:px-8">
          <span>{info ? `${info.name} · ${info.address} · ${info.phone} · ${info.openHours}` : 'Nhà Hàng Cam'}</span>
          <span className="flex gap-4">
            <Link to="/contact" className="hover:text-brand-700">Liên hệ</Link>
            <Link to="/credits" className="hover:text-brand-700">Nguồn ảnh</Link>
            <Link to="/staff/login" className="hover:text-brand-700">Nhân viên</Link>
          </span>
        </div>
      </footer>

      <BottomNav session={session} onTable={toTable} />
      <button type="button" aria-label="Hỏi trợ lý" onClick={() => setChat(true)} className="fixed right-4 bottom-24 z-30 flex size-14 cursor-pointer items-center justify-center rounded-full bg-brand-700 text-white shadow-float transition hover:-translate-y-0.5 hover:bg-brand-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 lg:bottom-6">
        <MessageCircle size={24} aria-hidden="true" />
      </button>
      <ChatWidget open={chat} onClose={() => setChat(false)} onAdd={(it, source) => { add(it.id, 1, '', source); toast.success(`Đã thêm ${it.name} vào giỏ`) }} />
      <JoinDialog open={join} onOpenChange={setJoin} />
    </div>
  )
}

/** Giỏ món: số phần trong giỏ, đổi số thì nảy nhẹ. Đã vào bàn thì giỏ nằm ở trang Bàn của tôi. */
function CartButton({ to }) {
  const count = useCart((s) => s.lines.reduce((n, l) => n + l.qty, 0))
  return (
    <Link to={to} aria-label={`Giỏ món, ${count} phần`} className="relative flex size-10 items-center justify-center rounded-full text-brand-800 transition hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700">
      <ShoppingBag size={21} aria-hidden="true" />
      {count > 0 && <span key={count} className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 animate-pop items-center justify-center rounded-full bg-brand-700 px-1 text-[11px] font-bold text-white tabular-nums">{count}</span>}
    </Link>
  )
}

/** Khách đã đăng nhập: avatar hình người, tên ở dưới; bấm mở menu Xem thông tin, Đăng xuất. */
function AccountMenu({ me }) {
  const nav = useNavigate()
  if (!me) return <Button variant="outline" onClick={() => nav('/login')}>Đăng nhập</Button>
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`Tài khoản ${me.fullName}`} className="flex w-20 cursor-pointer flex-col items-center gap-0.5 rounded-control py-1 transition hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700">
        <span className="flex size-8 items-center justify-center rounded-full bg-brand-100 text-brand-700 ring-1 ring-brand-200"><UserRound size={19} aria-hidden="true" /></span>
        <span className="max-w-full truncate text-s6 font-semibold text-ink">{shortName(me.fullName)}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem onSelect={() => nav('/account?tab=profile')}><User size={16} aria-hidden="true" />Xem thông tin</DropdownMenuItem>
        <DropdownMenuItem danger onSelect={() => signOut().then(() => nav('/'))}><LogOut size={16} aria-hidden="true" />Đăng xuất</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const tab = ({ isActive }) => cn('flex flex-1 flex-col items-center justify-center gap-0.5 text-s6 font-medium', isActive ? 'text-brand-700' : 'text-ink-soft')

function BottomNav({ session, onTable }) {
  const me = useCustomer()
  return (
    <nav aria-label="Điều hướng nhanh" className="fixed inset-x-0 bottom-0 z-40 flex h-16 border-t border-brand-100 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
      <NavLink to="/" end className={tab}><House size={21} aria-hidden="true" />Trang chủ</NavLink>
      <NavLink to="/menu" className={tab}><UtensilsCrossed size={21} aria-hidden="true" />Thực đơn</NavLink>
      <button type="button" onClick={onTable} className="flex flex-1 cursor-pointer flex-col items-center text-s6 font-semibold text-brand-700">
        <span className="-mt-5 mb-0.5 flex size-13 items-center justify-center rounded-full bg-brand-700 text-white shadow-float"><Armchair size={24} aria-hidden="true" /></span>
        {session ? `Bàn ${session.tableCode}` : 'Vào bàn'}
      </button>
      <NavLink to="/booking" className={tab}><CalendarDays size={21} aria-hidden="true" />Đặt bàn</NavLink>
      <NavLink to={me ? '/account' : '/login'} className={tab}><User size={21} aria-hidden="true" />Tài khoản</NavLink>
    </nav>
  )
}
