import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api } from '@/services/api'
import { onTablePage } from '@/services/httpClient'
import { useLiveInterval } from '@/services/realtime'
import { useAuth } from '@/stores/authStore'
import { useTable } from '@/stores/tableStore'
import { dayjs } from '@/utils/format'

/**
 * Danh sách một bảng. Trả [] khi đang tải hoặc không có quyền đọc, để trang không phải kiểm tra undefined.
 * Khóa truy vấn gồm người dùng: đổi tài khoản thì không dùng lại dữ liệu của người trước.
 * Dữ liệu được đẩy làm mới tức thời qua WebSocket STOMP; chỉ polling 30s làm dự phòng khi socket mất kết nối.
 */
export function useCol(col, { enabled = true, ...queryOptions } = {}) {
  const userId = useAuth((s) => s.user?.id ?? 'guest')
  const tableToken = useTable((s) => s.session?.token)
  const who = onTablePage() && tableToken ? `table:${tableToken}` : userId
  const ready = useAuth((s) => s.ready)
  const fallbackPoll = useLiveInterval(30_000)
  const q = useQuery({
    queryKey: ['db', col, who],
    queryFn: () => api.list(col),
    refetchInterval: fallbackPoll,
    retry: false,
    ...queryOptions,
    enabled: enabled && ready,
  })
  return { ...q, data: q.data ?? [], isLoading: q.isLoading || !ready }
}

/**
 * Danh sách phân trang theo con trỏ (bảng lớn: hóa đơn, đơn, đặt bàn, đánh giá, phiếu kho, khách hàng).
 * Bộ lọc gửi lên máy chủ; mỗi lần "Xem thêm" lấy trang kế bằng nextCursor của trang trước. rows là mọi dòng đã tải.
 * Đổi bộ lọc thì khóa truy vấn đổi, danh sách tải lại từ trang đầu.
 */
/** useQuery cho API cần đăng nhập: chỉ chạy khi phiên đã khôi phục xong (tải lại trang không bắn 401 trước khi làm mới token). */
export function useApiQuery(options) {
  const ready = useAuth((s) => s.ready)
  return useQuery({ retry: false, ...options, enabled: (options.enabled ?? true) && ready })
}

export function usePaged(col, params = {}, { limit = 20, enabled = true, ...queryOptions } = {}) {
  const who = useAuth((s) => s.user?.id ?? 'guest')
  const ready = useAuth((s) => s.ready)
  const q = useInfiniteQuery({
    queryKey: ['db', col, 'page', who, { ...params, limit }],
    queryFn: ({ pageParam }) => api.page(col, { ...params, limit, cursor: pageParam }),
    initialPageParam: undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: enabled && ready,
    retry: false,
    ...queryOptions,
  })
  return {
    rows: q.data?.pages.flatMap((p) => p.items) ?? [],
    hasMore: !!q.hasNextPage,
    loadMore: () => q.fetchNextPage(),
    loadingMore: q.isFetchingNextPage,
    isLoading: q.isLoading || !ready,
  }
}

/** Lượt đặt hôm nay, sắp tới trước (một ngày không quá 100 lượt nên lấy một trang). */
export function useTodayReservations({ enabled = true } = {}) {
  const from = dayjs().startOf('day')
  const refetchInterval = useLiveInterval(30_000)
  const q = useApiQuery({
    queryKey: ['db', 'reservations', 'today', from.format('YYYY-MM-DD')], enabled, refetchInterval, retry: false,
    queryFn: () => api.page('reservations', { from, to: from.add(1, 'day'), sort: 'asc', limit: 100 }),
  })
  return q.data?.items ?? []
}

/**
 * Lượt đặt đang hiệu lực theo ngày `date`.
 * - Có quyền `reservation:view`: lấy đầy đủ thông tin khách từ `/reservations`.
 * - Không có quyền (vd: Phục vụ): chỉ lấy khung giờ bận theo bàn từ `/reservations/availability` (không kèm thông tin khách).
 */
export function useDayReservations(date, { canViewReservations = false, enabled = true } = {}) {
  const d = dayjs(date)
  const dayKey = d.format('YYYY-MM-DD')
  const from = d.startOf('day').subtract(3, 'hour')
  const to = d.endOf('day').add(3, 'hour')
  const refetchInterval = useLiveInterval(30_000)
  const staffQuery = useApiQuery({
    queryKey: ['db', 'reservations', 'day', dayKey],
    enabled: enabled && canViewReservations,
    refetchInterval,
    retry: false,
    queryFn: () => api.page('reservations', { from, to, sort: 'asc', limit: 100 }),
  })
  const availQuery = useApiQuery({
    queryKey: ['db', 'reservations', 'availability', dayKey],
    enabled: enabled && !canViewReservations,
    refetchInterval,
    retry: false,
    queryFn: () => api.availability(from.toISOString(), to.toISOString()),
  })
  if (canViewReservations) return staffQuery.data?.items ?? []
  return (availQuery.data ?? []).map((b) => ({
    id: `avail-${b.tableId}-${b.time}`,
    status: 'CONFIRMED',
    tableIds: [b.tableId],
    time: b.time,
    anonymous: true,
  }))
}

/** Lịch ca trong khoảng ngày [from, to] (dayjs); máy chủ chỉ trả lịch của mình nếu chỉ có quyền xem lịch riêng. */
export function useSchedules(from, to, { enabled = true } = {}) {
  const f = from.format('YYYY-MM-DD'), t = to.format('YYYY-MM-DD')
  const q = useApiQuery({ queryKey: ['db', 'schedules', f, t], queryFn: () => api.schedules(f, t), enabled })
  return q.data ?? []
}

/** Voucher đang chạy, dùng ở hộp thanh toán. */
export function useRunningVouchers({ enabled = true } = {}) {
  return useApiQuery({ queryKey: ['db', 'vouchers', 'running'], queryFn: api.runningVouchers, enabled }).data ?? []
}

/** Một khách (tên, điểm) theo id, tải riêng một dòng thay vì cả danh sách khách. */
export function useCustomerRow(id) {
  return useApiQuery({ queryKey: ['db', 'customer', id], queryFn: () => api.customer(id), enabled: !!id, retry: false })
}

/** Số phần đã bán, điểm đánh giá của mọi món (tính ở máy chủ): Map itemId -> { sold, ratingAvg, ratingCount }. */
export function useItemStats() {
  const q = useQuery({ queryKey: ['db', 'itemStats'], queryFn: api.itemStats, staleTime: 60_000 })
  return new Map((q.data ?? []).map((s) => [s.itemId, s]))
}

/** Đánh giá đang hiện của một món, mới nhất trước (trang đầu, limit dòng). */
export function useItemReviews(itemId, limit) {
  const q = useQuery({ queryKey: ['db', 'itemReviews', itemId, limit], queryFn: () => api.itemReviews(itemId, limit), enabled: !!itemId })
  return q.data?.items ?? []
}

export function useAiModel() {
  return useQuery({ queryKey: ['db', 'aiModel'], queryFn: api.aiModel })
}

/**
 * Bọc một lời gọi api: báo lỗi bằng toast, làm mới mọi danh sách khi xong.
 * const run = useRun(); await run(() => api.payBill(...), 'Đã thanh toán')
 */
export function useRun() {
  const qc = useQueryClient()
  const m = useMutation({
    mutationFn: ({ fn }) => fn(),
    // Không return ở onSuccess, onError: mutation sẽ chờ theo giá trị trả về.
    onSuccess: (_d, { ok }) => { if (ok) toast.success(ok) },
    onError: (e) => { toast.error(e.message) },
    onSettled: () => qc.invalidateQueries({ queryKey: ['db'] }),
  })
  return Object.assign((fn, ok) => m.mutateAsync({ fn, ok }), { pending: m.isPending })
}

export const byId = (rows) => Object.fromEntries(rows.map((r) => [r.id, r]))

/** Thông tin nhà hàng công khai (tên, địa chỉ, giờ mở cửa, quy định), sửa ở trang Cài đặt. */
export function usePublicSettings() {
  return useQuery({ queryKey: ['db', 'publicSettings'], queryFn: api.publicSettings, staleTime: 5 * 60_000 }).data
}
