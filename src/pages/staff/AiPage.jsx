import { Button, DatePicker, Descriptions, Drawer, Empty, Input, Select, Spin, Table, Tag } from 'antd'
import { Search } from 'lucide-react'
import { useState } from 'react'
import { api } from '@/services/api'
import { byId, useAiModel, useApiQuery, useCol, usePaged, useRun } from '@/hooks/useApi'
import { useDebounced } from '@/hooks/useDebounced'
import { useStaff } from '@/stores/authStore'
import { LoadMore, PageHeader, Toolbar } from '@/components/common/ui'
import { dayjs, fmtDateTime, fmtTime } from '@/utils/format'
import { dayRange } from '@/utils/range'

const FEEDBACK = { 1: ['Hữu ích', 'green'], '-1': ['Chưa hữu ích', 'red'], 0: ['Chưa đánh giá', 'default'] }

/** Trợ lý AI: trạng thái mô hình và các hội thoại (lọc ở máy chủ, mới nhất trước, phân trang theo con trỏ). */
export default function AiPage() {
  const { can } = useStaff()
  const run = useRun()
  const { data: model, refetch } = useAiModel()
  const [q, setQ] = useState('')
  const [fb, setFb] = useState()
  const [cart, setCart] = useState()
  const [range, setRange] = useState([dayjs().subtract(29, 'day'), dayjs()])
  const [open, setOpen] = useState(null)
  const page = usePaged('chatSessions', { q: useDebounced(q.trim()), feedback: fb, addedToCart: cart, ...dayRange(range) })

  return (
    <>
      <PageHeader title="Trợ lý AI" extra={can('ai:manage') && (
        <Button type="primary" loading={run.pending} onClick={() => run(api.retrain, 'Đã huấn luyện lại mô hình gợi ý').then(() => refetch(), () => {})}>Huấn luyện lại mô hình</Button>
      )} />
      {model && (
        // Chỉ mục RAG tự dựng lại khi thực đơn đổi (AI service so hash), nên không có nút "index lại"
        <Descriptions className="card" style={{ marginBottom: 16 }} column={{ xs: 1, md: 2 }} size="small" items={[
          { label: 'AI service', children: model.status === 'ok' ? <Tag color="green">Đang chạy</Tag> : <Tag color="red">{model.error ?? 'Không kết nối được'}</Tag> },
          { label: 'Mô hình gợi ý (GNN+GCL)', children: model.recommender?.trained ? `Đã huấn luyện · ${model.recommender.n_users} khách, ${model.recommender.n_items} món, ${model.recommender.n_interactions} tương tác` : (model.recommender?.reason ?? 'Chưa huấn luyện') },
          { label: 'Mô hình ngôn ngữ', children: model.llm ?? '—' },
          { label: 'Truy xuất', children: model.retriever ?? '—' },
        ]} />
      )}
      <Toolbar onReset={() => { setQ(''); setFb(); setCart(); setRange([dayjs().subtract(29, 'day'), dayjs()]) }}>
        <Input allowClear prefix={<Search size={16} />} placeholder="Câu hỏi, tên khách" value={q} onChange={(e) => setQ(e.target.value)} />
        <DatePicker.RangePicker value={range} onChange={(v) => v && setRange(v)} format="DD/MM/YYYY" allowClear={false} disabledDate={(d) => d.isAfter(dayjs(), 'day')} />
        <Select allowClear placeholder="Phản hồi" value={fb} onChange={setFb} options={[1, -1, 0].map((v) => ({ value: v, label: FEEDBACK[v][0] }))} />
        <Select allowClear placeholder="Thêm vào giỏ" value={cart} onChange={setCart} options={[{ value: true, label: 'Có' }, { value: false, label: 'Không' }]} />
      </Toolbar>
      <Table rowKey="id" loading={page.isLoading} dataSource={page.rows} scroll={{ x: 760 }} pagination={false} rowClassName="clickable-row"
        onRow={(c) => ({ onClick: () => setOpen(c) })} locale={{ emptyText: 'Không có hội thoại trong khoảng này' }} columns={[
          { title: 'Thời gian', dataIndex: 'createdAt', render: fmtDateTime, width: 150 },
          { title: 'Khách', render: (_, c) => c.customerName ?? <span className="muted">Khách tại bàn</span> },
          { title: 'Câu hỏi đầu', dataIndex: 'title', ellipsis: true },
          { title: 'Số lượt', dataIndex: 'turns', className: 'num' },
          { title: 'Phản hồi', dataIndex: 'feedback', render: (v) => <Tag color={FEEDBACK[v][1]}>{FEEDBACK[v][0]}</Tag> },
          { title: 'Thêm vào giỏ', dataIndex: 'addedToCart', render: (v) => (v ? 'Có' : 'Không') },
          { title: 'Độ trễ', dataIndex: 'latencyMs', className: 'num', render: (v) => `${(v / 1000).toFixed(1)}s` },
        ]} />
      <LoadMore page={page} unit="hội thoại" />
      <Conversation session={open} onClose={() => setOpen(null)} />
    </>
  )
}

/** Xem lại toàn bộ hội thoại để đánh giá chất lượng trả lời. */
function Conversation({ session, onClose }) {
  const items = byId(useCol('items').data)
  const q = useApiQuery({ queryKey: ['db', 'chatMessages', session?.id], queryFn: () => api.chatMessages(session.id), enabled: !!session })
  return (
    <Drawer open={!!session} onClose={onClose} title={session ? `Hội thoại ${fmtDateTime(session.createdAt)}` : ''} size={480}>
      {q.isLoading && <Spin style={{ display: 'block', margin: '32px auto' }} />}
      {q.data && !q.data.length && <Empty description="Không có tin nhắn" />}
      <div className="chat-log">
        {(q.data ?? []).map((m) => {
          const picks = (m.itemIds ?? '').split(',').filter(Boolean).map((id) => items[+id]?.name).filter(Boolean)
          return (
            <div key={m.id} className={`chat-msg ${m.role === 'USER' ? 'me' : 'ai'}`}>
              <p>{m.content}</p>
              {picks.length > 0 && <p className="muted">Gợi ý: {picks.join(', ')}</p>}
              <span className="muted">{fmtTime(m.createdAt)}{m.intent ? ` · ${m.intent}` : ''}{m.latencyMs ? ` · ${(m.latencyMs / 1000).toFixed(1)}s` : ''}</span>
            </div>
          )
        })}
      </div>
    </Drawer>
  )
}
