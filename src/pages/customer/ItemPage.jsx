import { useInfiniteQuery } from '@tanstack/react-query'
import { ChevronRight, Clock, Flame, MessageSquareText, ShoppingBag, Star, UtensilsCrossed } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Link, useNavigate, useParams } from 'react-router'
import { DishPhoto, Money, QtyStepper } from '@/components/brand'
import { DishCard, Rating } from '@/components/menu/DishCard'
import { EmptyState, PageLoader } from '@/components/data/EmptyState'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/feedback'
import { Field, Textarea } from '@/components/ui/input'
import { byId, useCol, useItemStats } from '@/hooks/useApi'
import { api } from '@/services/api'
import { useCart } from '@/stores/cartStore'
import { fmtDate } from '@/utils/format'

/** Trang chi tiết món: ảnh lớn, mô tả, thẻ, chọn số lượng và ghi chú cho bếp, đánh giá của khách, món cùng danh mục. */
export default function ItemPage() {
  const { id } = useParams()
  const { data: items, isLoading } = useCol('items')
  const cats = byId(useCol('categories').data)
  const tags = byId(useCol('tags').data)
  const stats = useItemStats()
  const item = items.find((i) => i.id === Number(id))

  if (isLoading && !item) return <PageLoader className="min-h-[60dvh]" />
  if (!item) {
    return <EmptyState icon={UtensilsCrossed} title="Không tìm thấy món" className="min-h-[60dvh]" action={<Button asChild><Link to="/menu">Về thực đơn</Link></Button>}>Món có thể đã ngừng phục vụ.</EmptyState>
  }
  const cat = cats[item.categoryId]
  const stat = stats.get(item.id)
  const veg = new Set(Object.values(tags).filter((t) => t.type === 'DIET').map((t) => t.id))
  const related = items.filter((i) => i.categoryId === item.categoryId && i.id !== item.id && i.isAvailable).slice(0, 3)

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
      <nav aria-label="Vị trí" className="flex flex-wrap items-center gap-1 text-s5 text-ink-soft">
        <Link to="/menu" className="hover:text-brand-700">Thực đơn</Link>
        {cat && <><ChevronRight size={14} aria-hidden="true" /><span>{cat.name}</span></>}
        <ChevronRight size={14} aria-hidden="true" /><span className="text-ink" aria-current="page">{item.name}</span>
      </nav>

      <div className="mt-5 grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-12">
        <DishPhoto src={item.image} alt={item.name} loading="eager" className={`aspect-[4/3] rounded-site ${item.isAvailable ? '' : 'opacity-60 grayscale'}`} />

        <div className="flex flex-col">
          {cat && <p className="text-s5 font-semibold tracking-wide text-brand-700 uppercase">{cat.name}</p>}
          <h1 className="mt-1 text-d2 font-extrabold tracking-tight text-ink">{item.name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-s4 text-ink-soft">
            {stat?.ratingCount ? <a href="#danh-gia" className="hover:text-brand-700"><Rating stat={stat} /></a> : <span>Chưa có đánh giá</span>}
            {stat?.sold > 0 && <span>Đã bán {stat.sold} phần</span>}
            {item.prepMinutes > 0 && <span className="inline-flex items-center gap-1"><Clock size={15} aria-hidden="true" />Khoảng {item.prepMinutes} phút</span>}
          </div>
          <Money value={item.price} className="mt-5 text-d3 text-brand-800" />
          {item.description && <p className="mt-4 text-body text-ink">{item.description}</p>}
          {(item.tagIds.length > 0 || item.spicyLevel > 0) && (
            <div className="mt-4 flex flex-wrap gap-2">
              {item.spicyLevel > 0 && <Badge tone="outline"><Flame size={12} aria-hidden="true" />Cay cấp {item.spicyLevel}/3</Badge>}
              {item.tagIds.map((t) => tags[t] && <Badge key={t}>{tags[t].name}</Badge>)}
            </div>
          )}
          <AddPanel item={item} />
        </div>
      </div>

      <Reviews itemId={item.id} stat={stat} />

      {related.length > 0 && (
        <section className="mt-14 border-t border-brand-100 pt-10" aria-labelledby="cung-danh-muc">
          <div className="flex items-end justify-between gap-4">
            <h2 id="cung-danh-muc" className="text-d3 font-extrabold text-ink">Món cùng danh mục</h2>
            <Link to="/menu" className="text-s3 font-semibold text-brand-700 hover:text-brand-800">Xem cả thực đơn</Link>
          </div>
          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((it) => <DishCard key={it.id} item={it} stat={stats.get(it.id)} vegetarian={it.tagIds.some((t) => veg.has(t))} />)}
          </div>
        </section>
      )}
    </div>
  )
}

function AddPanel({ item }) {
  const add = useCart((s) => s.add)
  const inCart = useCart((s) => s.lines.filter((l) => l.itemId === item.id).reduce((n, l) => n + l.qty, 0))
  const nav = useNavigate()
  const [qty, setQty] = useState(1)
  const [note, setNote] = useState('')
  const submit = () => {
    add(item.id, qty, note.trim())
    toast.success(`Đã thêm ${qty} ${item.name} vào giỏ`, { action: { label: 'Xem giỏ', onClick: () => nav('/cart') } })
    setQty(1); setNote('')
  }
  if (!item.isAvailable) return <p className="mt-8 rounded-panel bg-mute p-4 text-s4 text-ink-soft">Món tạm hết hôm nay. Bạn có thể chọn món khác trong thực đơn.</p>
  return (
    <div className="mt-8 rounded-site bg-brand-50 p-5">
      <Field label="Ghi chú cho bếp (không bắt buộc)">
        {(f) => <Textarea {...f} rows={2} maxLength={100} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ví dụ: ít cay, không hành" className="bg-white" />}
      </Field>
      <div className="mt-4 flex items-center gap-3">
        <QtyStepper value={qty} min={1} onChange={setQty} label={item.name} />
        <Button size="lg" className="flex-1" onClick={submit}><ShoppingBag size={18} aria-hidden="true" />Thêm vào giỏ · <Money value={item.price * qty} /></Button>
      </div>
      {inCart > 0 && <p className="mt-3 text-s5 text-ink-soft">Giỏ đang có {inCart} phần món này. <Link to="/cart" className="font-semibold text-brand-700 hover:text-brand-800">Xem giỏ</Link></p>}
    </div>
  )
}

/** Đánh giá đang hiện, mới nhất trước, tải thêm theo trang (phân trang con trỏ ở máy chủ). */
function Reviews({ itemId, stat }) {
  const q = useInfiniteQuery({
    queryKey: ['db', 'itemReviews', itemId, 'page'],
    queryFn: ({ pageParam }) => api.itemReviews(itemId, 5, pageParam),
    initialPageParam: undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })
  const rows = q.data?.pages.flatMap((p) => p.items) ?? []
  return (
    <section id="danh-gia" className="mt-14 scroll-mt-24 border-t border-brand-100 pt-10" aria-labelledby="danh-gia-title">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 id="danh-gia-title" className="text-d3 font-extrabold text-ink">Đánh giá của khách</h2>
        {stat?.ratingCount > 0 && <p className="text-s3 text-ink-soft"><b className="text-ink">{stat.ratingAvg.toFixed(1).replace('.', ',')}</b>/5 từ {stat.ratingCount} lượt</p>}
      </div>
      {!q.isLoading && !rows.length && <EmptyState icon={MessageSquareText} title="Chưa có đánh giá" className="py-10">Khách đã ăn món này có thể đánh giá trong mục Lịch sử ăn của tài khoản.</EmptyState>}
      <ul className="mt-5 grid list-none gap-4 p-0 md:grid-cols-2">
        {rows.map((r) => (
          <li key={r.id} className="rounded-panel border border-brand-100 p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="font-semibold text-ink">{r.customerName}</p>
              <span className="flex gap-0.5" role="img" aria-label={`${r.rating} trên 5 sao`}>
                {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={14} aria-hidden="true" className={n <= r.rating ? 'fill-brand-500 text-brand-500' : 'text-brand-200'} />)}
              </span>
            </div>
            {r.comment && <p className="mt-2 text-s4 text-ink">{r.comment}</p>}
            {r.reply && <p className="mt-2 rounded-lg bg-brand-50 p-2.5 text-s5 text-ink-soft"><b className="text-brand-800">Nhà hàng:</b> {r.reply}</p>}
            <p className="mt-2 text-s6 text-ink-soft">{fmtDate(r.createdAt)}</p>
          </li>
        ))}
      </ul>
      {q.hasNextPage && <div className="mt-5 text-center"><Button variant="outline" loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>Xem thêm đánh giá</Button></div>}
    </section>
  )
}
