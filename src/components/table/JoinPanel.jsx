import { useQuery } from '@tanstack/react-query'
import { CircleAlert, Hourglass } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { Field, Input } from '@/components/ui/input'
import { useCol } from '@/hooks/useApi'
import { api } from '@/services/api'
import { useRealtimeState } from '@/services/realtime'
import { useCustomer } from '@/stores/authStore'
import { useCart } from '@/stores/cartStore'
import { useTable } from '@/stores/tableStore'

/**
 * Vào bàn bằng tên bàn: nhập tên bàn (in trên bàn) → chờ nhân viên đến xác nhận → nhận phiên bàn, sang trang Bàn của tôi.
 * lines: món trong giỏ gửi kèm (rỗng khi chỉ vào bàn). Trạng thái chờ lưu ở tableStore nên tải lại trang vẫn tiếp tục chờ.
 */
export function JoinPanel({ lines = [], submitLabel = 'Gửi yêu cầu vào bàn', onDone }) {
  const request = useTable((s) => s.request)
  return request ? <Waiting request={request} onDone={onDone} /> : <JoinForm lines={lines} submitLabel={submitLabel} />
}

function JoinForm({ lines, submitLabel }) {
  const me = useCustomer()
  const nav = useNavigate()
  const location = useLocation()
  const setRequest = useTable((s) => s.setRequest)
  const [tableCode, setTableCode] = useState('')
  const { data: tables } = useCol('tables')
  const { data: areas } = useCol('areas')
  const { data: floors } = useCol('floors')
  // Chỉ bàn đang trống, xếp theo tầng rồi mã bàn; nhân viên xác nhận số khách khi đến bàn
  const floorOf = (t) => floors.find((f) => f.id === areas.find((a) => a.id === t.areaId)?.floorId)
  const options = tables.filter((t) => t.isActive && t.status === 'AVAILABLE')
    .sort((a, b) => (floorOf(a)?.level ?? 0) - (floorOf(b)?.level ?? 0) || a.code.localeCompare(b.code, 'vi', { numeric: true }))
    .map((t) => ({ value: t.code, label: `${t.code} · ${floorOf(t)?.name ?? ''}` }))
  const [guestName, setGuestName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (!me) {
      toast.info('Vui lòng đăng nhập để tiếp tục')
      nav('/login', { state: { from: `${location.pathname}${location.search}` } })
      return
    }
    setBusy(true)
    setError('')
    try {
      const r = await api.requestJoin({ tableCode, guestCount: null, guestName: me ? null : guestName.trim(), lines })
      setRequest({ id: r.id, secret: r.secret, tableCode: r.tableCode, withCart: lines.length > 0 })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Bàn bạn đang ngồi" hint="Tên bàn in trên bàn, ví dụ A3. Gõ để tìm nhanh." error={error}>
        {() => <Combobox value={tableCode} onChange={(v) => { setTableCode(v); setError('') }} options={options} placeholder={options.length ? 'Chọn bàn' : 'Hiện không còn bàn trống, vui lòng báo nhân viên'} aria-label="Bàn bạn đang ngồi" className="h-12 text-s2 font-semibold" />}
      </Field>
      {!me && (
        <Field label="Tên của bạn (không bắt buộc)" hint="Để nhân viên gọi đúng khách. Đăng nhập để lưu lịch sử ăn.">
          {(f) => <Input {...f} value={guestName} onChange={(e) => setGuestName(e.target.value)} maxLength={100} autoComplete="name" />}
        </Field>
      )}
      <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!tableCode}>{submitLabel}</Button>
      <p className="text-s5 text-ink-soft">Nhân viên sẽ đến bàn để xác nhận. Sau khi xác nhận, {lines.length ? 'món trong giỏ được gửi xuống bếp và ' : ''}bạn gọi thêm món và thanh toán ngay trên web.</p>
    </form>
  )
}

function Waiting({ request, onDone }) {
  const nav = useNavigate()
  const setSession = useTable((s) => s.setSession)
  const setRequest = useTable((s) => s.setRequest)
  const clearCart = useCart((s) => s.clear)
  const [cancelling, setCancelling] = useState(false)
  const wsConnected = useRealtimeState((s) => s.connected)
  const q = useQuery({
    queryKey: ['join-status', request.id],
    queryFn: () => api.joinStatus(request.id, request.secret),
    refetchInterval: (s) => (!wsConnected && (!s.state.data || s.state.data.status === 'PENDING') ? 5000 : false),
    retry: false,
  })
  const s = q.data

  useEffect(() => {
    if (s?.status === 'APPROVED' && s.token) {
      if (request.withCart) clearCart()
      setSession({ token: s.token, tableId: s.tableId, tableCode: s.tableCode, orderId: s.orderId })
      toast.success(`Nhân viên đã xác nhận. Chào mừng bạn đến bàn ${s.tableCode}`)
      onDone?.()
      nav('/ban')
    }
    if (s?.status === 'CANCELLED' || q.error?.status === 404) setRequest(null) // yêu cầu không còn: quay lại form
  }, [s, q.error]) // eslint-disable-line react-hooks/exhaustive-deps

  const cancel = async () => {
    setCancelling(true)
    try { await api.cancelJoin(request.id, request.secret) } catch { /* đã được xử lý: bỏ qua, form hiện lại */ }
    setRequest(null)
    setCancelling(false)
  }

  if (s?.status === 'REJECTED' || (s?.status === 'APPROVED' && !s.token)) {
    return (
      <div role="alert" className="space-y-4">
        <div className="flex gap-3 rounded-panel bg-mute p-4">
          <CircleAlert size={22} className="shrink-0 text-danger" aria-hidden="true" />
          <div>
            <p className="font-semibold text-ink">{s.status === 'REJECTED' ? `Bàn ${s.tableCode}: chưa được xác nhận` : `Phiên bàn ${s.tableCode} đã kết thúc`}</p>
            <p className="mt-0.5 text-s4 text-ink-soft">{s.reason ?? 'Đơn của bàn đã thanh toán hoặc đã đóng.'}</p>
          </div>
        </div>
        <Button size="lg" variant="outline" className="w-full" onClick={() => setRequest(null)}>Chọn lại bàn</Button>
      </div>
    )
  }

  return (
    <div role="status" className="space-y-4 text-center">
      <span className="relative mx-auto flex size-16 items-center justify-center rounded-full bg-brand-100 text-brand-700">
        <span className="absolute inset-0 animate-ring-dot rounded-full bg-brand-300" aria-hidden="true" />
        <Hourglass size={28} className="relative" aria-hidden="true" />
      </span>
      <div>
        <p className="text-s1 font-extrabold text-ink">Đang chờ xác nhận bàn {request.tableCode}</p>
        <p className="mx-auto mt-1 max-w-sm text-s4 text-ink-soft">Nhân viên sẽ đến bàn trong ít phút. Giữ trang này mở, trang tự chuyển khi được xác nhận.</p>
      </div>
      {request.withCart && <p className="text-s5 text-ink-soft">Món trong giỏ đi kèm yêu cầu, xác nhận xong sẽ gửi xuống bếp.</p>}
      <Button variant="ghost" loading={cancelling} onClick={cancel}>Hủy yêu cầu</Button>
    </div>
  )
}
