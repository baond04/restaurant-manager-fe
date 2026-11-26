import { Search, SearchX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { DishCard } from '@/components/menu/DishCard'
import { EmptyState } from '@/components/data/EmptyState'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/feedback'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { useCol, useItemStats } from '@/hooks/useApi'
import { cn } from '@/utils/cn'
import { matches } from '@/utils/format'

const HEADER = 68 // chiều cao thanh đầu trang (SiteLayout)
const SORTS = [{ value: 'cat', label: 'Theo danh mục' }, { value: 'popular', label: 'Gọi nhiều nhất' }, { value: 'rating', label: 'Đánh giá cao' }, { value: 'asc', label: 'Giá thấp đến cao' }, { value: 'desc', label: 'Giá cao đến thấp' }]
const chip = (on) => cn('h-8 shrink-0 cursor-pointer rounded-full border px-3.5 text-s5 font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700',
  on ? 'border-brand-700 bg-brand-700 text-white' : 'border-brand-200 bg-white text-brand-900 hover:border-brand-300 hover:bg-brand-50')

/** Thực đơn: lọc ở trình duyệt (cả thực đơn chỉ vài chục món), xếp theo danh mục, thêm món vào giỏ ngay trên thẻ. */
export default function MenuPage() {
  const { data: items, isLoading } = useCol('items')
  const { data: cats } = useCol('categories')
  const { data: tags } = useCol('tags')
  const stats = useItemStats()
  const [params] = useSearchParams()
  const [q, setQ] = useState(() => params.get('q') ?? '') // trợ lý dẫn sang với ?q=tên món
  const [tagIds, setTagIds] = useState([])
  const [inStock, setInStock] = useState(false)
  const [sort, setSort] = useState('cat')
  const [active, setActive] = useState(null)
  const sections = useRef({})

  const activeCats = cats.filter((c) => c.isActive).sort((a, b) => a.sortOrder - b.sortOrder)
  const veg = new Set(tags.filter((t) => t.type === 'DIET').map((t) => t.id))
  const filterTags = [...tags].sort((a, b) => (a.type === 'INGREDIENT') - (b.type === 'INGREDIENT'))
  const sold = (id) => stats.get(id)?.sold ?? 0
  const best = new Set([...items].sort((a, b) => sold(b.id) - sold(a.id)).slice(0, 6).filter((i) => sold(i.id) > 0).map((i) => i.id))
  let shown = items.filter((i) => activeCats.some((c) => c.id === i.categoryId) && matches(q, i.name, i.description)
    && tagIds.every((t) => i.tagIds.includes(t)) && (!inStock || i.isAvailable))
  const by = { popular: (a, b) => sold(b.id) - sold(a.id), rating: (a, b) => (stats.get(b.id)?.ratingAvg ?? 0) - (stats.get(a.id)?.ratingAvg ?? 0), asc: (a, b) => a.price - b.price, desc: (a, b) => b.price - a.price }[sort]
  if (by) shown = [...shown].sort(by)
  const groups = activeCats.map((c) => ({ ...c, items: shown.filter((i) => i.categoryId === c.id) })).filter((c) => c.items.length)
  const filtered = q || tagIds.length || inStock
  const reset = () => { setQ(''); setTagIds([]); setInStock(false) }
  const toggleTag = (id) => setTagIds((x) => (x.includes(id) ? x.filter((t) => t !== id) : [...x, id]))

  // Đánh dấu danh mục đang xem khi cuộn (chỉ khi xếp theo danh mục)
  useEffect(() => {
    if (sort !== 'cat') return undefined
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) setActive(Number(e.target.dataset.cat)) }), { rootMargin: `-${HEADER + 60}px 0px -65% 0px` })
    Object.values(sections.current).forEach((el) => el && io.observe(el))
    return () => io.disconnect()
  }, [sort, groups.length])
  const go = (id) => window.scrollTo({ top: sections.current[id].getBoundingClientRect().top + window.scrollY - HEADER - 64, behavior: 'smooth' })
  const card = (it) => <DishCard key={it.id} item={it} stat={stats.get(it.id)} bestSeller={best.has(it.id)} vegetarian={it.tagIds.some((t) => veg.has(t))} />
  const grid = 'grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3'

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <h1 className="text-d2 font-extrabold tracking-tight text-ink">Thực đơn</h1>
          <p className="mt-1 max-w-xl text-s3 text-ink-soft">Chọn món và thêm vào giỏ. Đến quán, nhập tên bàn để gửi món xuống bếp sau khi nhân viên xác nhận.</p>
        </div>
        <div className="flex w-full gap-3 sm:w-auto">
          <div className="relative flex-1 sm:w-72 sm:flex-none">
            <Search size={17} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-brand-700" aria-hidden="true" />
            <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm món, nguyên liệu" aria-label="Tìm món" className="pl-9" />
          </div>
          <Select value={sort} onValueChange={setSort} options={SORTS} aria-label="Sắp xếp" className="w-44" />
        </div>
      </header>

      <div className="mt-8 lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10">
        <aside className="hidden lg:block">
          <div className="sticky top-[92px] space-y-8">
            {sort === 'cat' && (
              <nav aria-label="Danh mục">
                <p className="mb-2 text-s6 font-semibold tracking-wide text-ink-soft uppercase">Danh mục</p>
                <ul className="list-none space-y-0.5 p-0">
                  {groups.map((c) => (
                    <li key={c.id}>
                      <button type="button" onClick={() => go(c.id)} aria-current={active === c.id} className={cn('flex w-full cursor-pointer items-center justify-between rounded-control px-3 py-2 text-left text-s4 transition hover:bg-brand-50', active === c.id ? 'bg-brand-100 font-semibold text-brand-900' : 'text-ink')}>
                        {c.name}<span className="text-s6 text-ink-soft tabular-nums">{c.items.length}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
            <Filters tags={filterTags} tagIds={tagIds} onTag={toggleTag} inStock={inStock} onStock={setInStock} onReset={filtered ? reset : null} />
          </div>
        </aside>

        <div className="min-w-0">
          <div className="sticky top-[68px] z-20 -mx-4 border-b border-brand-100 bg-white/95 px-4 py-2.5 backdrop-blur sm:-mx-6 sm:px-6 lg:hidden">
            <div className="no-scrollbar flex gap-2 overflow-x-auto">
              {sort === 'cat' && groups.map((c) => <button key={c.id} type="button" onClick={() => go(c.id)} aria-current={active === c.id} className={chip(active === c.id)}>{c.name}</button>)}
              {sort !== 'cat' && filterTags.map((t) => <button key={t.id} type="button" aria-pressed={tagIds.includes(t.id)} onClick={() => toggleTag(t.id)} className={chip(tagIds.includes(t.id))}>{t.name}</button>)}
            </div>
          </div>

          {isLoading && <div className={cn(grid, 'mt-4 lg:mt-0')}>{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-80 rounded-site" />)}</div>}
          {!isLoading && !shown.length && (
            <EmptyState icon={SearchX} title="Không có món phù hợp" className="py-20" action={filtered && <Button variant="outline" onClick={reset}>Bỏ lọc</Button>}>
              Thử từ khóa khác hoặc bỏ bớt bộ lọc.
            </EmptyState>
          )}
          {sort === 'cat'
            ? groups.map((c) => (
              <section key={c.id} data-cat={c.id} ref={(el) => { sections.current[c.id] = el }} className="pt-6 first:pt-4 lg:first:pt-0" aria-labelledby={`cat-${c.id}`}>
                <h2 id={`cat-${c.id}`} className="mb-4 flex items-baseline gap-2 text-d3 font-extrabold text-ink">{c.name}<span className="text-s4 font-medium text-ink-soft">{c.items.length} món</span></h2>
                <div className={cn(grid, 'pb-6')}>{c.items.map(card)}</div>
              </section>
            ))
            : <div className={cn(grid, 'mt-4 lg:mt-0')}>{shown.map(card)}</div>}
        </div>
      </div>
    </div>
  )
}

function Filters({ tags, tagIds, onTag, inStock, onStock, onReset }) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-s6 font-semibold tracking-wide text-ink-soft uppercase">Lọc món</p>
        {onReset && <button type="button" onClick={onReset} className="cursor-pointer text-s5 font-semibold text-brand-700 hover:text-brand-800">Bỏ lọc</button>}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={inStock} onClick={() => onStock(!inStock)} className={chip(inStock)}>Còn món</button>
        {tags.map((t) => <button key={t.id} type="button" aria-pressed={tagIds.includes(t.id)} onClick={() => onTag(t.id)} className={chip(tagIds.includes(t.id))}>{t.name}</button>)}
      </div>
    </div>
  )
}
