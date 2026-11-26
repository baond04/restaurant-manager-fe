import { Flame, Leaf, Plus, Star } from 'lucide-react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { DishPhoto, Money } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/feedback'
import { useCart } from '@/stores/cartStore'
import { cn } from '@/utils/cn'

/** Điểm đánh giá ngắn: ★ 4,6 (12). */
export function Rating({ stat, className }) {
  if (!stat?.ratingCount) return null
  return (
    <span className={cn('inline-flex items-center gap-1', className)}>
      <Star size={14} className="fill-brand-500 text-brand-500" aria-hidden="true" />
      <b className="font-semibold text-ink">{stat.ratingAvg.toFixed(1).replace('.', ',')}</b>
      <span>({stat.ratingCount})</span>
      <span className="sr-only">đánh giá</span>
    </span>
  )
}

/** Thêm một phần vào giỏ; số lượng, ghi chú sửa trong giỏ (hoặc ở Bàn của tôi khi đã vào bàn). */
export function AddToCart({ item, size = 'sm' }) {
  const add = useCart((s) => s.add)
  if (!item.isAvailable) return <Badge tone="mute">Tạm hết</Badge>
  return <Button size={size} onClick={() => { add(item.id, 1); toast.success(`Đã thêm ${item.name} vào giỏ`) }} aria-label={`Thêm ${item.name} vào giỏ`}><Plus size={16} aria-hidden="true" />Thêm</Button>
}

/**
 * Thẻ món trên thực đơn: cả thẻ là liên kết tới trang chi tiết (liên kết phủ qua tên món), nút thêm nằm trên lớp liên kết.
 * vegetarian: món có thẻ chay (tính ở trang cha từ bảng tag).
 */
export function DishCard({ item, stat, bestSeller, vegetarian }) {
  const off = !item.isAvailable
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-site bg-white ring-1 ring-brand-100 transition hover:shadow-soft hover:ring-brand-200 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-brand-700">
      <div className="relative">
        <DishPhoto src={item.image} alt="" className={cn('aspect-[4/3]', off && 'opacity-60 grayscale')} />
        {(bestSeller || off) && (
          <div className="absolute top-3 left-3 flex gap-1.5">
            {bestSeller && !off && <Badge tone="solid">Bán chạy</Badge>}
            {off && <Badge tone="mute" className="bg-white">Tạm hết hôm nay</Badge>}
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="text-s2 leading-snug font-bold text-ink">
          <Link to={`/menu/${item.id}`} className="text-ink no-underline outline-none after:absolute after:inset-0 hover:text-brand-800">{item.name}</Link>
        </h3>
        {item.description && <p className="mt-1 line-clamp-2 text-s4 text-ink-soft">{item.description}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-s5 text-ink-soft">
          <Rating stat={stat} />
          {item.spicyLevel > 0 && <span className="inline-flex items-center gap-1 text-brand-700"><Flame size={14} aria-hidden="true" />Cay{item.spicyLevel > 1 ? ` cấp ${item.spicyLevel}` : ''}</span>}
          {vegetarian && <span className="inline-flex items-center gap-1"><Leaf size={14} aria-hidden="true" />Chay</span>}
        </div>
        <div className="mt-auto flex items-center justify-between gap-3 pt-4">
          <Money value={item.price} className="text-d4 text-brand-800" />
          <div className="relative z-10"><AddToCart item={item} /></div>
        </div>
      </div>
    </article>
  )
}
