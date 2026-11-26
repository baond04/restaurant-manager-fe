import { Button, InputNumber, Popconfirm, Select, Space, Switch, Tag } from 'antd'
import { Row, Rows } from '@/components/common/Rows'
import { useState } from 'react'
import { api } from '@/services/api'
import { byId, useApiQuery, useCol, useRun, useSchedules } from '@/hooks/useApi'
import { useStaff } from '@/stores/authStore'
import { PageHeader, StatusTag, Toolbar } from '@/components/common/ui'
import { REQUEST_STATUS, REQUEST_TYPE } from '@/constants'
import { dayjs, money, since } from '@/utils/format'

export default function ServicePage() {
  const [guests, setGuests] = useState({}) // số khách nhân viên đếm khi xác nhận vào bàn, theo id yêu cầu
  const { user, can } = useStaff()
  const run = useRun()
  const { data: reqs } = useCol('serviceRequests')
  const schedules = useSchedules(dayjs(), dayjs())
  const { data: floors } = useCol('floors')
  const tables = byId(useCol('tables').data)
  const areas = byId(useCol('areas').data)
  const users = byId(useCol('users').data)
  const [mine, setMine] = useState(false)
  const [floorId, setFloorId] = useState()
  // Khách nhập tên bàn trên web: nhân viên đến bàn xem đúng khách rồi xác nhận (mở bàn nếu chưa mở, món chọn sẵn vào đơn)
  const canJoin = can('request:handle') || can('table:operate')
  const joins = useApiQuery({ queryKey: ['db', 'joinRequests'], queryFn: api.joinRequests, enabled: canJoin, refetchInterval: 5000 }).data ?? []

  const myArea = schedules.find((s) => s.employeeId === user.id && s.date === dayjs().format('YYYY-MM-DD'))?.areaId
  const tableOk = (tid) => {
    const t = tables[tid]
    if (!t) return !mine && !floorId // mang đi
    if (mine && t.areaId !== myArea) return false
    return !floorId || areas[t.areaId]?.floorId === floorId
  }
  const open = reqs.filter((r) => r.status !== 'DONE' && tableOk(r.tableId)).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const tableLabel = (tid) => (tables[tid] ? `Bàn ${tables[tid].code}` : 'Mang đi')

  return (
    <>
      <PageHeader title="Yêu cầu của khách" />
      <Toolbar>
        <Select allowClear placeholder="Tầng" value={floorId} onChange={setFloorId} options={floors.map((f) => ({ value: f.id, label: f.name }))} />
        {myArea && <label className="switch-label"><Switch checked={mine} onChange={setMine} /> Chỉ {areas[myArea]?.name}</label>}
      </Toolbar>
      <div>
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
        {can('request:handle') && (
          <section className="card">
            <h2 className="card-title">Yêu cầu của khách ({open.length})</h2>
            <Rows data={open} empty="Không có yêu cầu">{(r) => (
              <Row title={<>{tableLabel(r.tableId)} · {REQUEST_TYPE[r.type]} <StatusTag map={REQUEST_STATUS} value={r.status} /></>}
                desc={`${since(r.createdAt)} trước${r.handledBy ? ` · ${users[r.handledBy]?.fullName} đã nhận` : ''}`}
                extra={r.status === 'OPEN'
                  ? <Button onClick={() => run(() => api.ackRequest(r.id, user.id))}>Nhận</Button>
                  : <Button type="primary" onClick={() => run(() => api.doneRequest(r.id, user.id), 'Đã xong')}>Xong</Button>} />
            )}</Rows>
          </section>
        )}
      </div>
    </>
  )
}
