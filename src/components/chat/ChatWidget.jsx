import { CalendarDays, Eye, History, MessageSquarePlus, Plus, SendHorizontal, Sparkles, Star } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { DishPhoto, Money } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { byId, useCol } from '@/hooks/useApi'
import { api } from '@/services/api'
import { cn } from '@/utils/cn'
import { fmtDateTime } from '@/utils/format'
import { useCustomer } from '@/stores/authStore'
import { useTable } from '@/stores/tableStore'
import { activeChat, chatAuthEpoch, guestChats, saveGuestChat, setActiveChat } from '@/stores/chatSessionStorage'

const SUGGESTIONS = ['Gợi ý món cho 4 người, không ăn cay', 'Có món chay không?', 'Tối nay còn bàn cho 6 người không?']

/**
 * Trợ lý chỉ hỏi đáp, không tự đặt bàn hay gọi món. Việc web đã có thì đưa nút dẫn sang trang đó (bảng ý định → điều hướng, báo cáo mục 3.7).
 * Món được gợi ý: "Xem" mở trang chi tiết, "Thêm" đưa vào giỏ (onAdd); khách vẫn tự gửi giỏ, trợ lý không tự gọi món.
 */
function actionsFor(res) {
  const people = res.constraints?.party_size
  if (res.intent === 'BAN_TRONG') return [{ to: `/booking${people ? `?guests=${people}` : ''}`, label: 'Đặt bàn', icon: CalendarDays }]
  if (res.intent === 'PHAN_HOI') return [{ to: '/account?tab=orders', label: 'Viết đánh giá', icon: Star }]
  return []
}

const WELCOME = { role: 'ai', text: 'Chào bạn, bạn muốn ăn gì hôm nay?' }

function restoredMessages(messages) {
  return [WELCOME, ...messages.map((m) => ({
    role: m.role === 'USER' ? 'me' : 'ai',
    text: m.content,
    itemIds: String(m.itemIds ?? '').split(',').filter(Boolean).map(Number),
    intent: m.intent,
    feedback: 0,
  }))]
}

export default function ChatWidget(props) {
  const customer = useCustomer()
  const location = useLocation()
  const orderId = useTable((s) => s.session?.orderId)
  const scope = customer ? `customer:${customer.id}` : location.pathname.startsWith('/ban') && orderId ? `table:${orderId}` : 'guest'
  return <Conversation key={scope} {...props} scope={scope} authenticated={!!customer} />
}

function Conversation({ open, onClose, onAdd, scope, authenticated }) {
  const items = byId(useCol('items').data)
  const [sessionId, setSessionId] = useState(() => activeChat(scope))
  const [msgs, setMsgs] = useState(() => authenticated ? [WELCOME] :
    guestChats(scope).find((s) => s.id === activeChat(scope))?.messages ?? [WELCOME])
  const [loadedId, setLoadedId] = useState(null)
  const [restoreError, setRestoreError] = useState('')
  const [retry, setRetry] = useState(0)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [sessions, setSessions] = useState([])
  const [cursor, setCursor] = useState(null)
  const [historyBusy, setHistoryBusy] = useState(false)
  const [historyError, setHistoryError] = useState('')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const end = useRef(null)
  const asking = useRef(false)
  const scroll = () => setTimeout(() => end.current?.scrollIntoView({ behavior: 'smooth' }), 50)
  const restoring = authenticated && !!sessionId && loadedId !== sessionId

  useEffect(() => {
    if (!open || !restoring) return
    let cancelled = false
    const epoch = chatAuthEpoch()
    api.myChatMessages(sessionId).then((data) => {
      if (cancelled || epoch !== chatAuthEpoch()) return
      setMsgs(restoredMessages(data))
      setLoadedId(sessionId)
      setRestoreError('')
      scroll()
    }, (e) => {
      if (cancelled || epoch !== chatAuthEpoch()) return
      if (e.status === 404 || e.status === 403) {
        setActiveChat(scope, null)
        setSessionId(null)
        setMsgs([WELCOME])
        setRestoreError('')
      } else setRestoreError(e.message)
    })
    return () => { cancelled = true }
  }, [open, restoring, sessionId, retry, scope])

  const loadHistory = (next = null) => {
    if (historyBusy) return
    setHistoryError('')
    if (!authenticated) {
      setSessions(guestChats(scope))
      setCursor(null)
      return
    }
    setHistoryBusy(true)
    const epoch = chatAuthEpoch()
    api.myChatSessions(next).then((page) => {
      if (epoch !== chatAuthEpoch()) return
      setSessions((old) => next ? [...old, ...page.items] : page.items)
      setCursor(page.nextCursor ?? null)
    }, (e) => { if (epoch === chatAuthEpoch()) setHistoryError(e.message) })
      .finally(() => { if (epoch === chatAuthEpoch()) setHistoryBusy(false) })
  }

  const showHistory = () => {
    setHistoryOpen(true)
    loadHistory()
  }

  const selectSession = (s) => {
    if (asking.current) return
    setActiveChat(scope, s.id)
    setSessionId(s.id)
    if (s.id !== sessionId || !authenticated) {
      setMsgs(authenticated ? [WELCOME] : s.messages)
      setLoadedId(authenticated ? null : s.id)
      setRestoreError('')
    }
    setText('')
    setHistoryOpen(false)
    scroll()
  }

  const newChat = () => {
    if (asking.current) return
    setActiveChat(scope, null)
    setSessionId(null)
    setLoadedId(null)
    setMsgs([WELCOME])
    setText('')
    setRestoreError('')
    setHistoryOpen(false)
  }

  const persistGuest = (id, messages) => {
    if (authenticated || !id) return
    const prior = guestChats(scope).find((s) => s.id === id)
    const title = messages.find((m) => m.role === 'me')?.text ?? 'Cuộc trò chuyện'
    saveGuestChat(scope, { id, title: title.slice(0, 120), createdAt: prior?.createdAt ?? new Date().toISOString(), updatedAt: new Date().toISOString(), messages })
  }

  const ask = (q) => {
    if (!q.trim() || asking.current || restoring) return
    const epoch = chatAuthEpoch()
    const oldMessages = msgs.filter((m) => !m.error)
    const pending = [...oldMessages, { role: 'me', text: q.trim() }]
    asking.current = true
    setMsgs(pending)
    setText('')
    setBusy(true)
    scroll()
    api.chat(sessionId, q.trim())
      .then((r) => {
        if (epoch !== chatAuthEpoch()) return
        const complete = [...pending, { role: 'ai', text: r.reply, itemIds: r.itemIds ?? [], intent: r.intent, constraints: r.constraints, feedback: 0 }]
        setActiveChat(scope, r.sessionId)
        persistGuest(r.sessionId, complete)
        setLoadedId(r.sessionId)
        setSessionId(r.sessionId)
        setMsgs(complete)
      }, (e) => {
        if (epoch !== chatAuthEpoch()) return
        setMsgs([...oldMessages, { role: 'ai', text: e.message, error: true }])
        setText(q)
      })
      .finally(() => {
        asking.current = false
        if (epoch === chatAuthEpoch()) { setBusy(false); scroll() }
      })
  }
  const add = (i, it) => {
    onAdd(it, 'CHATBOT')
    if (sessionId) api.chatFeedback(sessionId, msgs[i].feedback ?? 0, true).catch(() => {})
  }

  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) onClose() }}>
      <SheetContent title={<span className="flex items-center gap-2"><Sparkles size={18} className="text-brand-700" aria-hidden="true" />Trợ lý nhà hàng</span>} className="font-sans">
        <div className="flex shrink-0 gap-2 border-b border-brand-100 bg-white p-3">
          <Button size="sm" variant="outline" disabled={busy} onClick={newChat}><MessageSquarePlus size={15} aria-hidden="true" />Cuộc trò chuyện mới</Button>
          <Button size="sm" variant={historyOpen ? 'secondary' : 'ghost'} disabled={busy} aria-pressed={historyOpen} onClick={() => historyOpen ? setHistoryOpen(false) : showHistory()}><History size={15} aria-hidden="true" />Lịch sử</Button>
        </div>
        {historyOpen ? (
          <section aria-label="Lịch sử hội thoại" className="min-h-0 flex-1 overflow-y-auto bg-brand-50 p-3">
            <h3 className="mb-2 text-s4 font-semibold">Các cuộc trò chuyện</h3>
            {!authenticated && <p className="mb-3 text-s5 text-ink-soft">Khách vãng lai xem lại cuộc trò chuyện trong tab này. Đăng nhập để lưu lịch sử theo tài khoản.</p>}
            {sessions.map((s) => (
              <button key={s.id} type="button" disabled={busy} onClick={() => selectSession(s)} className={cn('mb-2 block w-full rounded-control border p-3 text-left hover:bg-brand-100', s.id === sessionId ? 'border-brand-600 bg-white' : 'border-brand-100 bg-white')} aria-current={s.id === sessionId ? 'true' : undefined}>
                <span className="block truncate text-s4 font-medium">{s.title}</span>
                <span className="block text-s5 text-ink-soft">{fmtDateTime(s.updatedAt ?? s.createdAt)}</span>
              </button>
            ))}
            {historyBusy && <p role="status" className="py-4 text-center text-s5">Đang tải lịch sử…</p>}
            {historyError && <div className="text-s5 text-danger">{historyError} <Button size="sm" variant="ghost" onClick={() => loadHistory()}>Thử lại</Button></div>}
            {!historyBusy && !historyError && sessions.length === 0 && <p className="py-4 text-center text-s5 text-ink-soft">Chưa có cuộc trò chuyện nào.</p>}
            {cursor && <Button size="sm" variant="outline" disabled={historyBusy} onClick={() => loadHistory(cursor)}>Xem thêm</Button>}
          </section>
        ) : <>
        <div aria-live="polite" className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-brand-50 p-4">
          {restoring && <div className="rounded-control bg-white p-3 text-s5">{restoreError
            ? <>{restoreError} <Button size="sm" variant="ghost" onClick={() => { setRestoreError(''); setRetry((n) => n + 1) }}>Thử lại</Button></>
            : 'Đang khôi phục cuộc trò chuyện…'}</div>}

          {!restoring && msgs.map((m, i) => (
            <div key={i} className={cn('max-w-[88%] rounded-site px-4 py-2.5 text-s4', m.role === 'me' ? 'ml-auto rounded-br-md bg-brand-700 text-white' : 'rounded-bl-md bg-white text-ink', m.error && 'text-danger')}>
              <p className="whitespace-pre-line">{m.text}</p>
              {m.intent !== 'KHAC' && m.itemIds?.map((id) => items[id]).filter(Boolean).map((it) => (
                <div key={it.id} className="mt-2 flex items-center gap-3 border-t border-brand-100 pt-2">
                  <DishPhoto src={it.image} className="size-11 shrink-0 rounded-lg" />
                  <span className="min-w-0 flex-1"><span className="line-clamp-2 font-semibold">{it.name}</span><Money value={it.price} className="text-s5 text-brand-700" /></span>
                  <Button size="icon-sm" variant="ghost" asChild><Link to={`/menu/${it.id}`} onClick={onClose} aria-label={`Xem ${it.name}`}><Eye size={16} aria-hidden="true" /></Link></Button>
                  {onAdd && <Button size="sm" variant="secondary" onClick={() => add(i, it)} aria-label={`Thêm ${it.name} vào giỏ`}><Plus size={14} aria-hidden="true" />Thêm</Button>}
                </div>
              ))}
              {actionsFor(m).length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {actionsFor(m).map(({ to, label, icon: Icon }) => (
                    <Button key={to} size="sm" asChild><Link to={to} onClick={onClose}><Icon size={14} aria-hidden="true" />{label}</Link></Button>
                  ))}
                </div>
              )}
            </div>
          ))}
          {busy && <div className="w-fit rounded-site rounded-bl-md bg-white px-4 py-2.5 text-s4 text-ink-soft">Đang trả lời…</div>}
          <div ref={end} />
        </div>
        <div className="shrink-0 space-y-2 border-t border-brand-100 p-3">
          {!restoring && msgs.length === 1 && <div className="flex flex-wrap gap-2">{SUGGESTIONS.map((s) => <Button key={s} size="sm" variant="outline" className="h-auto min-h-8 py-1.5 text-left whitespace-normal" onClick={() => ask(s)}>{s}</Button>)}</div>}
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(text) }}>
            <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Nhập câu hỏi" aria-label="Câu hỏi" maxLength={500} disabled={restoring} />
            <Button type="submit" size="icon" aria-label="Gửi" disabled={!text.trim() || busy || restoring}><SendHorizontal size={16} aria-hidden="true" /></Button>
          </form>
        </div>
        </>}
      </SheetContent>
    </Sheet>
  )
}
