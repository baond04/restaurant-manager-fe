import { lazy } from 'react'
import { createBrowserRouter, Navigate } from 'react-router'
import { PageLoader } from '@/components/data/EmptyState'
import SiteLayout from '@/layouts/SiteLayout'
import StaffLayout, { RequirePermission } from '@/layouts/StaffLayout'
import { STAFF_NAV } from '@/constants/permissions'
import { useAreaSession } from '@/services/httpClient'
import { useStaff } from '@/stores/authStore'

// Mỗi trang tải riêng: khách không phải tải code của trang quản lý (spec 4).
const pages = {
  dashboard: lazy(() => import('@/pages/staff/DashboardPage')),
  tables: lazy(() => import('@/pages/staff/TablesPage')),
  pos: lazy(() => import('@/pages/staff/PosPage')),
  kitchen: lazy(() => import('@/pages/staff/KitchenPage')),
  service: lazy(() => import('@/pages/staff/ServicePage')),
  reservations: lazy(() => import('@/pages/staff/ReservationsPage')),
  bills: lazy(() => import('@/pages/staff/BillsPage')),
  reports: lazy(() => import('@/pages/staff/ReportsPage')),
  menu: lazy(() => import('@/pages/staff/MenuPage')),
  inventory: lazy(() => import('@/pages/staff/InventoryPage')),
  floors: lazy(() => import('@/pages/staff/FloorsPage')),
  staff: lazy(() => import('@/pages/staff/StaffPage')),
  vouchers: lazy(() => import('@/pages/staff/VouchersPage')),
  customers: lazy(() => import('@/pages/staff/CustomersPage')),
  ai: lazy(() => import('@/pages/staff/AiPage')),
  users: lazy(() => import('@/pages/staff/UsersPage')),
  roles: lazy(() => import('@/pages/staff/RolesPage')),
  'my-schedule': lazy(() => import('@/pages/staff/MySchedulePage')),
  settings: lazy(() => import('@/pages/staff/SettingsPage')),
  audit: lazy(() => import('@/pages/staff/AuditPage')),
}
const StaffLogin = lazy(() => import('@/pages/staff/LoginPage'))
const Home = lazy(() => import('@/pages/customer/HomePage'))
const Menu = lazy(() => import('@/pages/customer/MenuPage'))
const Booking = lazy(() => import('@/pages/customer/BookingPage'))
const Account = lazy(() => import('@/pages/customer/AccountPage'))
const Login = lazy(() => import('@/pages/customer/LoginPage'))
const Credits = lazy(() => import('@/pages/customer/CreditsPage'))
const VnpayReturn = lazy(() => import('@/pages/table/VnpayReturnPage'))
const Contact = lazy(() => import('@/pages/customer/ContactPage'))
const Offers = lazy(() => import('@/pages/customer/OffersPage'))
const Item = lazy(() => import('@/pages/customer/ItemPage'))
const Cart = lazy(() => import('@/pages/customer/CartPage'))
const Table = lazy(() => import('@/pages/table/TablePage'))
const DevUi = lazy(() => import('@/pages/dev/DevUiPage'))
const Invoice = lazy(() => import('@/pages/InvoicePage'))
const Forgot = lazy(() => import('@/pages/customer/PasswordPages').then((m) => ({ default: m.ForgotPasswordPage })))
const Reset = lazy(() => import('@/pages/customer/PasswordPages').then((m) => ({ default: m.ResetPasswordPage })))

function StaffVnpayLayout() {
  const areaReady = useAreaSession('STAFF')
  const { user, loading } = useStaff()
  if (loading || !areaReady) return <PageLoader className="min-h-[60dvh]" />
  return user ? <StaffLayout /> : <SiteLayout />
}

export const router = createBrowserRouter([
  {
    path: '/', element: <SiteLayout />, children: [
      { index: true, element: <Home /> },
      { path: 'menu', element: <Menu /> },
      { path: 'menu/:id', element: <Item /> },
      { path: 'cart', element: <Cart /> },
      { path: 'ban', element: <Table /> },
      { path: 'ban/vnpay', element: <VnpayReturn /> },
      { path: 'booking', element: <Booking /> },
      { path: 'account', element: <Account /> },
      { path: 'login', element: <Login /> },
      { path: 'credits', element: <Credits /> },
      { path: 'offers', element: <Offers /> },
      { path: 'contact', element: <Contact /> },
      { path: 'forgot-password', element: <Forgot /> },
      { path: 'reset-password', element: <Reset /> },
      { path: 'staff/reset-password', element: <Reset staff /> },
    ],
  },
  { path: '/invoice/:token', element: <Invoice /> },
  { path: '/staff/login', element: <StaffLogin /> },
  {
    path: '/staff/vnpay', element: <StaffVnpayLayout />, children: [
      { index: true, element: <VnpayReturn staff /> },
    ],
  },
  {
    path: '/staff', element: <StaffLayout />, children: STAFF_NAV.map((n) => {
      const Page = pages[n.path]
      return { path: n.path, element: <RequirePermission any={n.any}><Page /></RequirePermission> }
    }),
  },
  ...(import.meta.env.DEV ? [{ path: '/dev/ui', element: <DevUi /> }] : []),
  { path: '*', element: <Navigate to="/" replace /> },
])
