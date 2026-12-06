import { useQueryClient } from '@tanstack/react-query'
import { Button, InputNumber, Popconfirm, Select, Space, Switch, Tag } from 'antd'
import { RefreshCw } from 'lucide-react'
import { Row, Rows } from '@/components/common/Rows'
import { useState } from 'react'
import { api } from '@/services/api'
import { useLiveInterval } from '@/services/realtime'
import { byId, useApiQuery, useCol, useRun, useSchedules } from '@/hooks/useApi'
import { useStaff } from '@/stores/authStore'
import { PageHeader, StatusTag, Toolbar } from '@/components/common/ui'
import { REQUEST_STATUS, REQUEST_TYPE } from '@/constants'
import { dayjs, money, since } from '@/utils/format'

const JOIN_STATUS = {
  APPROVED: ['Đã xác nhận', 'green'],
  REJECTED: ['Từ chối', 'red'],
  CANCELLED: ['Khách hủy', 'default'],
}

export default function ServicePage() {
  const qc = useQueryClient()
  const [guests, setGuests] = useState({}) // số khách nhân viên đếm khi xác nhận vào bàn, theo id yêu cầu
  const { user, can } = useStaff()
  const run = useRun()
  const liveInterval = useLiveInterval(15_000)
  const reqsQ = useCol('serviceRequests', { refetchInterval: liveInterval, refetchOnWindowFocus: true })
  const reqs = reqsQ.data
  const schedules = useSchedules(dayjs(), dayjs())
  const { data: floors } = useCol('floors')
  const tables = byId(useCol('tables').data)
  const areas = byId(useCol('areas').data)
  const users = byId(useCol('users').data)
  const [mine, setMine] = useState(false)
  const [floorId, setFloorId] = useState()
  // Khách nhập tên bàn trên web: nhân viên đến bàn xem đúng khách rồi xác nhận (mở bàn nếu chưa mở, món chọn sẵn vào đơn)
  const canJoin = can('request:handle') || can('table:operate')
  const joinsQ = useApiQuery({
    queryKey: ['db', 'joinRequests'],
    queryFn: api.joinRequests,
    enabled: canJoin,
    refetchInterval: liveInterval,
    refetchOnWindowFocus: true,
  })
  const joinHistoryQ = useApiQuery({
    queryKey: ['db', 'joinHistory'],
    queryFn: api.joinHistory,
    enabled: canJoin,
    refetchInterval: liveInterval,
    refetchOnWindowFocus: true,
  })
  const joins = joinsQ.data ?? []
  const joinHistory = joinHistoryQ.data ?? []

  const myArea = schedules.find((s) => s.employeeId === user.id && s.date === dayjs().format('YYYY-MM-DD'))?.areaId
  const tableOk = (tid) => {
    const t = tables[tid]
    if (!t) return !mine && !floorId // mang đi
    if (mine && t.areaId !== myArea) return false
    return !floorId || areas[t.areaId]?.floorId === floorId
  }
  const tableLabel = (tid) => (tables[tid] ? `Bàn ${tables[tid].code}` : 'Mang đi')
  const history = [
    ...(canJoin ? joinHistory.filter((j) => tableOk(j.tableId)).map((j) => ({
      id: `join-${j.id}`,
      at: j.handledAt ?? j.createdAt,
      title: <>Bàn {j.tableCode} · Vào bàn ({j.guestCount} khách) · {j.customerName ?? j.guestName ?? 'Khách lẻ'} <Tag color={JOIN_STATUS[j.status]?.[1] ?? 'default'}>{JOIN_STATUS[j.status]?.[0] ?? j.status}</Tag></>,
      desc: [
        `${since(j.handledAt ?? j.createdAt)} trước`,
        j.handledBy && users[j.handledBy]?.fullName ? `${users[j.handledBy].fullName} xử lý` : null,
        j.lines.length ? `${j.lines.map((l) => `${l.qty} ${l.name}`).join(', ')} · ${money(j.total)}` : null,
        j.reason || null,
      ].filter(Boolean).join(' · '),
    })) : []),
    ...(can('request:handle') ? reqs.filter((r) => r.status === 'DONE' && tableOk(r.tableId)).map((r) => ({
      id: `req-${r.id}`,
      at: r.doneAt ?? r.createdAt,
      title: <>{tableLabel(r.tableId)} · {REQUEST_TYPE[r.type]} <StatusTag map={REQUEST_STATUS} value={r.status} /></>,
      desc: [
        `${since(r.doneAt ?? r.createdAt)} trước`,
        r.handledBy && users[r.handledBy]?.fullName ? `${users[r.handledBy].fullName} xử lý` : null,
      ].filter(Boolean).join(' · '),
    })) : []),
  ].sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''))

  return (
    <>
      <PageHeader title="Yêu cầu của khách" extra={<Button icon={<RefreshCw size={15} />} loading={reqsQ.isFetching || joinsQ.isFetching || joinHistoryQ.isFetching} onClick={() => qc.invalidateQueries({ queryKey: ['db'] })}>Làm mới</Button>} />
      <Toolbar>
        <Select allowClear placeholder="Tầng" value={floorId} onChange={setFloorId} options={floors.map((f) => ({ value: f.id, label: f.name }))} />
        {myArea && <label className="switch-label"><Switch checked={mine} onChange={setMine} /> Chỉ {areas[myArea]?.name}</label>}
      </Toolbar>
      <div className="space-y-4">
        {canJoin && (
          <section className="card">
            <h2 className="card-title">Khách chờ vào bàn ({joins.filter((j) => tableOk(j.tableId)).length})</h2>
            <Rows data={joins.filter((j) => tableOk(j.tableId))} empty="Không có khách chờ">{(j) => (
              <Row title={<>Bàn {j.tableCode} · {j.customerName ?? j.guestName ?? 'Khách lẻ'}{' '}
                {j.customerName && <Tag color="green">Có tài khoản</Tag>}{j.tableOpen && <Tag color="gold">Bàn đang có khách: món vào đơn hiện có</Tag>}</>}
                desc={`${since(j.createdAt)} trước · ${j.lines.length ? `${j.lines.map((l) => `${l.qty} ${l.name}${l.note ? ` (${l.note})` : ''}`).join(', ')} · ${money(j.total)}` : 'Chưa chọn món'}`}
                extra={(
                  <Space>
                    <Popconfirm title="Từ chối yêu cầu này?" description="Khách sẽ thấy: chưa xác nhận được khách tại bàn." okText="Từ chối" cancelText="Không" onConfirm={() => run(() => api.rejectJoin(j.id), 'Đã từ chối')}>
                      <Button>Từ chối</Button>
                    </Popconfirm>
                    {can('table:operate') && !j.tableOpen && (
                      <InputNumber min={1} max={60} value={guests[j.id] ?? 2} onChange={(v) => setGuests((g) => ({ ...g, [j.id]: v }))} style={{ width: 110 }} suffix="khách" aria-label={`Số khách bàn ${j.tableCode}`} />
                    )}
                    {can('table:operate') && <Button type="primary" disabled={!j.tableOpen && guests[j.id] === null}
                      onClick={() => run(() => api.approveJoin(j.id, j.tableOpen ? null : guests[j.id] ?? 2), `Đã xác nhận bàn ${j.tableCode}`)}>Xác nhận</Button>}
                  </Space>
                )} />
            )}</Rows>
          </section>
        )}
        <section className="card">
          <h2 className="card-title">Lịch sử đã xử lý ({history.length})</h2>
          <Rows data={history} empty="Chưa có lịch sử xử lý">{(h) => (
            <Row title={h.title} desc={h.desc} />
          )}</Rows>
        </section>
      </div>
    </>
  )
}
