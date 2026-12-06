import { Badge, Button, DatePicker, Form, Input, Modal, Popconfirm, Select, Space, Table, Tabs, Tag, TimePicker } from 'antd'
import { Check, ChevronLeft, ChevronRight, ClipboardCheck, Copy, Download, Plus, Search, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { byId, useApiQuery, useCol, useRun, useSchedules } from '@/hooks/useApi'
import { api } from '@/services/api'
import { useLiveInterval } from '@/services/realtime'
import { useStaff } from '@/stores/authStore'
import FormModal, { useCrud } from '@/components/common/FormModal'
import { PageHeader, RowActions, StatusTag, Toolbar } from '@/components/common/ui'
import { SCHEDULE_REQ_STATUS, SCHEDULE_REQ_TYPE, SCHEDULE_STATUS, toOptions, WORK_STATUS } from '@/constants'
import { dayjs, fmtDate, matches } from '@/utils/format'
import StaffForm from '@/pages/staff/components/StaffForm'
import * as R from '@/utils/rules'

const fmtHours = (mins) => {
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m ? `${h}g ${m}p` : `${h}g`
}

export default function StaffPage() {
  const { can } = useStaff()
  const refetchInterval = useLiveInterval(30_000)
  const { data: reqs = [] } = useApiQuery({
    queryKey: ['db', 'scheduleRequests', 'all'],
    queryFn: () => api.scheduleRequests(),
    refetchInterval,
  })
  const pendingCount = reqs.filter((r) => r.status === 'PENDING').length

  return (
    <>
      <PageHeader title="Nhân viên và ca" />
      <Tabs destroyOnHidden items={[
        can('staff:view') && { key: 'emp', label: 'Nhân viên', children: <EmployeesTab /> },
        { key: 'week', label: 'Lịch ca', children: <ScheduleTab /> },
        { key: 'requests', label: <Space size={6}><span>Yêu cầu ca</span>{pendingCount > 0 && <Badge count={pendingCount} size="small" />}</Space>, children: <ScheduleRequestsTab requests={reqs} /> },
        { key: 'summary', label: 'Bảng công', children: <AttendanceSummaryTab /> },
        can('schedule:manage') && { key: 'shifts', label: 'Ca làm', children: <ShiftsTab /> },
      ].filter(Boolean)} />
    </>
  )
}

function EmployeesTab() {
  const { user: me, can } = useStaff()
  const write = can('staff:manage')
  const { data: users, isLoading } = useCol('users')
  const { data: roles } = useCol('roles')
  const roleMap = byId(roles)
  // Quản lý (không có user:manage) không gán và không sửa người có vai trò Quản trị, không xóa nhân viên (chỉ Quản trị xóa)
  const assignable = roles.filter((r) => r.code !== 'CUSTOMER' && (can('user:manage') || !r.locked))
  const editable = (u) => can('user:manage') || !roleMap[u.roleId]?.locked
  const crud = useCrud('users', 'nhân viên')
  const [f, setF] = useState({ q: '', role: [], work: undefined, position: undefined, sort: undefined })
  const set = (p) => setF((x) => ({ ...x, ...p }))
  const [editing, setEditing] = useState(null)
  const staff = users.filter((u) => u.kind === 'STAFF')
  const positions = [...new Set(staff.map((u) => u.position).filter(Boolean))]
  const filtered = staff.filter((u) => matches(f.q, u.fullName, u.email, u.phone) && (!f.role.length || f.role.includes(u.roleId ?? 0)) && (!f.work || u.workStatus === f.work) && (!f.position || u.position === f.position))
  const rows = f.sort
    ? [...filtered].sort((a, b) => (f.sort === 'name-asc' ? a.fullName.localeCompare(b.fullName) : f.sort === 'name-desc' ? b.fullName.localeCompare(a.fullName) : f.sort === 'hire-asc' ? (a.hireDate ?? '').localeCompare(b.hireDate ?? '') : (b.hireDate ?? '').localeCompare(a.hireDate ?? '')))
    : filtered

  return (
    <>
      <Toolbar onReset={() => setF({ q: '', role: [], work: undefined, position: undefined, sort: undefined })}>
        <Input allowClear prefix={<Search size={16} />} placeholder="Tên, email, điện thoại" value={f.q} onChange={(e) => set({ q: e.target.value })} />
        <Select mode="multiple" allowClear placeholder="Vai trò" value={f.role} onChange={(v) => set({ role: v })} style={{ minWidth: 180 }}
          options={[{ value: 0, label: 'Không đăng nhập' }, ...roles.filter((r) => r.code !== 'CUSTOMER').map((r) => ({ value: r.id, label: r.name }))]} />
        <Select allowClear placeholder="Chức vụ" value={f.position} onChange={(v) => set({ position: v })} options={positions.map((p) => ({ value: p, label: p }))} />
        <Select allowClear placeholder="Tình trạng" value={f.work} onChange={(v) => set({ work: v })} options={toOptions(WORK_STATUS)} />
        <Select allowClear placeholder="Sắp xếp" value={f.sort} onChange={(v) => set({ sort: v })} options={[
          { value: 'name-asc', label: 'Tên A → Z' },
          { value: 'name-desc', label: 'Tên Z → A' },
          { value: 'hire-asc', label: 'Vào làm cũ → mới' },
          { value: 'hire-desc', label: 'Vào làm mới → cũ' },
        ]} />
        <div style={{ flex: 1 }} />
        {write && <Button type="primary" icon={<Plus size={16} />} onClick={() => setEditing({ workStatus: 'WORKING' })}>Thêm nhân viên</Button>}
      </Toolbar>
      <Table rowKey="id" loading={isLoading} dataSource={rows} scroll={{ x: 900, y: 480 }} pagination={false} columns={[
        { title: 'Họ tên', dataIndex: 'fullName', render: (v) => <b>{v}</b> },
        { title: 'Chức vụ', dataIndex: 'position', width: 120 },
        { title: 'Vai trò', width: 140, render: (_, u) => roleMap[u.roleId]?.name ?? <span className="muted">Không đăng nhập</span> },
        { title: 'Email', dataIndex: 'email', width: 210 },
        { title: 'Điện thoại', dataIndex: 'phone', width: 120 },
        { title: 'Ngày vào làm', dataIndex: 'hireDate', width: 120, render: fmtDate },
        { title: 'Tình trạng', dataIndex: 'workStatus', width: 130, render: (v) => <StatusTag map={WORK_STATUS} value={v} /> },
        write && { title: '', width: 90, render: (_, u) => editable(u) && u.id !== me.id && (
          <RowActions onEdit={() => setEditing(u)} onDelete={can('user:manage') ? () => crud.remove(u.id) : null} deleteTitle={`Xóa ${u.fullName}? Người đã có dữ liệu thì chuyển sang "Đã nghỉ việc".`} />
        ) },
      ].filter(Boolean)} />
      {editing && <StaffForm value={editing} roles={assignable} onClose={() => setEditing(null)} onSave={(data) => crud.save(editing, data)} />}
    </>
  )
}

function ScheduleTab() {
  const { can } = useStaff()
  const write = can('schedule:manage')
  const { data: users } = useCol('users')
  const { data: roles } = useCol('roles')
  const { data: areas } = useCol('areas')
  const shiftList = useCol('shifts').data
  const shifts = byId(shiftList)
  const areaMap = byId(areas)
  const crud = useCrud('schedules', 'lịch')
  const run = useRun()
  const [week, setWeek] = useState(dayjs().startOf('week'))
  const [role, setRole] = useState()
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState(null)
  const [attendanceOpen, setAttendanceOpen] = useState(false)
  const days = Array.from({ length: 7 }, (_, i) => week.add(i, 'day'))
  const schedules = useSchedules(week, week.add(6, 'day'))
  const todayStr = dayjs().format('YYYY-MM-DD')
  const todaySchedules = useSchedules(dayjs(), dayjs(), { enabled: attendanceOpen })
  const staff = users.filter((u) => u.kind === 'STAFF' && u.workStatus !== 'QUIT' && roles.find((r) => r.id === u.roleId)?.code !== 'ADMIN' && (!role || u.roleId === role) && matches(q, u.fullName))
  const defaultShiftId = shiftList[0]?.id

  const copyFromPrevWeek = () => run(() => api.copyScheduleWeek(week.format('YYYY-MM-DD'))).then((res) => {
    if (res) {
      toast.success(`Đã chép ${res.created} ca (bỏ qua ${res.skipped} ca trùng/nghỉ)`)
    }
  })

  return (
    <>
      <Toolbar>
        <Space.Compact>
          <Button aria-label="Tuần trước" icon={<ChevronLeft size={16} />} onClick={() => setWeek(week.subtract(1, 'week'))} />
          <DatePicker picker="week" value={week} onChange={(d) => d && setWeek(d.startOf('week'))} format={(d) => `${d.startOf('week').format('DD/MM')} – ${d.endOf('week').format('DD/MM/YYYY')}`} allowClear={false} />
          <Button aria-label="Tuần sau" icon={<ChevronRight size={16} />} onClick={() => setWeek(week.add(1, 'week'))} />
        </Space.Compact>
        <Input allowClear prefix={<Search size={16} />} placeholder="Tìm nhân viên" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select allowClear placeholder="Vai trò" value={role} onChange={setRole} options={roles.filter((r) => !['CUSTOMER', 'ADMIN'].includes(r.code)).map((r) => ({ value: r.id, label: r.name }))} />
        <div style={{ flex: 1 }} />
        {write && (
          <Space wrap>
            <Button icon={<ClipboardCheck size={16} />} onClick={() => setAttendanceOpen(true)}>Điểm danh hôm nay</Button>
            <Popconfirm title={`Sao chép lịch từ tuần trước sang tuần ${week.format('DD/MM')}?`} okText="Sao chép" cancelText="Hủy" onConfirm={copyFromPrevWeek}>
              <Button icon={<Copy size={16} />} loading={run.pending}>Chép tuần trước</Button>
            </Popconfirm>
          </Space>
        )}
      </Toolbar>
      <div style={{ overflowX: 'auto' }}>
        <table className="week">
          <thead><tr><th style={{ minWidth: 160 }}>Nhân viên</th>{days.map((d) => <th key={d} className={d.isSame(dayjs(), 'day') ? 'today' : ''}>{d.format('dd DD/MM')}</th>)}</tr></thead>
          <tbody>
            {staff.map((u) => (
              <tr key={u.id}>
                <th scope="row">{u.fullName}<div className="muted" style={{ fontWeight: 400, fontSize: 12 }}>{roles.find((r) => r.id === u.roleId)?.name ?? u.position}</div></th>
                {days.map((d) => {
                  const ds = d.format('YYYY-MM-DD')
                  const list = schedules.filter((s) => s.employeeId === u.id && s.date === ds)
                  return (
                    <td key={ds} className={d.isSame(dayjs(), 'day') ? 'today' : ''}>
                      {list.map((s) => (
                        <button type="button" key={s.id} className={`shift-chip${s.status === 'ABSENT' ? ' absent' : ''}`} disabled={!write} onClick={() => setEditing(s)}>
                          {shifts[s.shiftId]?.name.replace('Ca ', '')}{s.areaId && ` · ${areaMap[s.areaId]?.name}`}{s.status === 'PRESENT' && ' ✓'}{s.status === 'ABSENT' && ' · vắng'}
                        </button>
                      ))}
                      {write && defaultShiftId && <Button className="add-shift" type="text" size="small" aria-label={`Thêm ca ${u.fullName} ${d.format('DD/MM')}`} icon={<Plus size={14} />} onClick={() => setEditing({ employeeId: u.id, date: ds, shiftId: defaultShiftId, status: 'SCHEDULED' })} />}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && (
        <FormModal title="ca làm" value={editing} onClose={() => setEditing(null)} onSubmit={(v) => {
          const dup = schedules.some((s) => s.id !== editing.id && s.employeeId === editing.employeeId && s.date === editing.date && s.shiftId === v.shiftId)
          return dup ? crud.run(() => Promise.reject(new Error('Nhân viên đã có ca này trong ngày')))
            : crud.save(editing, { ...editing, ...v, areaId: v.areaId ?? null, clearArea: v.areaId == null })
        }}>
          <p className="muted">{users.find((u) => u.id === editing.employeeId)?.fullName} · {fmtDate(editing.date)}</p>
          <Form.Item name="shiftId" label="Ca" rules={[{ required: true, message: 'Chọn ca' }]}><Select options={shiftList.map((s) => ({ value: s.id, label: `${s.name} ${s.start}–${s.end}` }))} /></Form.Item>
          <Form.Item name="areaId" label="Khu vực phụ trách"><Select allowClear options={areas.map((a) => ({ value: a.id, label: a.name }))} /></Form.Item>
          <Form.Item name="status" label="Chấm công"><Select options={toOptions(SCHEDULE_STATUS)} /></Form.Item>
          {editing.id && (
            <Popconfirm title="Xóa ca này?" okText="Xóa" cancelText="Không" okButtonProps={{ danger: true }} onConfirm={() => crud.remove(editing.id).then(() => setEditing(null))}>
              <Button danger>Xóa ca</Button>
            </Popconfirm>
          )}
        </FormModal>
      )}
      {attendanceOpen && (
        <TodayAttendanceModal
          todayStr={todayStr}
          rows={todaySchedules}
          users={byId(users)}
          shifts={shifts}
          areas={areaMap}
          onClose={() => setAttendanceOpen(false)}
        />
      )}
    </>
  )
}

function TodayAttendanceModal({ todayStr, rows, users, shifts, areas, onClose }) {
  const run = useRun()
  const mark = (id, status) => run(() => api.setScheduleAttendance(id, status), status === 'PRESENT' ? 'Đã chấm có mặt' : 'Đã đánh dấu vắng')
  return (
    <Modal open title={`Điểm danh hôm nay (${fmtDate(todayStr)})`} footer={null} width={720} onCancel={onClose}>
      <Table rowKey="id" dataSource={rows} pagination={false} locale={{ emptyText: 'Hôm nay chưa có lịch ca nào' }} columns={[
        { title: 'Nhân viên', render: (_, s) => <b>{users[s.employeeId]?.fullName ?? `#${s.employeeId}`}</b> },
        { title: 'Ca', render: (_, s) => `${shifts[s.shiftId]?.name ?? ''} (${shifts[s.shiftId]?.start}–${shifts[s.shiftId]?.end})` },
        { title: 'Khu vực', render: (_, s) => areas[s.areaId]?.name ?? 'Không gán' },
        { title: 'Trạng thái', dataIndex: 'status', render: (v) => <StatusTag map={SCHEDULE_STATUS} value={v} /> },
        {
          title: 'Điểm danh',
          width: 190,
          render: (_, s) => (
            <Space size={6}>
              <Button size="small" type={s.status === 'PRESENT' ? 'primary' : 'default'} icon={<Check size={14} />} disabled={s.status === 'PRESENT'} onClick={() => mark(s.id, 'PRESENT')}>Có mặt</Button>
              <Button size="small" danger={s.status === 'ABSENT'} icon={<X size={14} />} disabled={s.status === 'ABSENT'} onClick={() => mark(s.id, 'ABSENT')}>Vắng</Button>
            </Space>
          ),
        },
      ]} />
    </Modal>
  )
}

function ScheduleRequestsTab({ requests }) {
  const { can } = useStaff()
  const manage = can('schedule:manage')
  const { data: areas } = useCol('areas')
  const run = useRun()
  const [statusFilter, setStatusFilter] = useState('PENDING')
  const [approving, setApproving] = useState(null)
  const [rejecting, setRejecting] = useState(null)

  const filtered = statusFilter ? requests.filter((r) => r.status === statusFilter) : requests

  return (
    <>
      <Toolbar onReset={() => setStatusFilter('PENDING')}>
        <Select allowClear placeholder="Trạng thái" value={statusFilter} onChange={setStatusFilter} options={toOptions(SCHEDULE_REQ_STATUS)} style={{ minWidth: 160 }} />
      </Toolbar>
      <Table rowKey="id" dataSource={filtered} pagination={false} locale={{ emptyText: 'Không có yêu cầu nào' }} columns={[
        { title: 'Nhân viên', dataIndex: 'employeeName', render: (v) => <b>{v}</b> },
        { title: 'Loại', dataIndex: 'type', width: 120, render: (v) => <StatusTag map={SCHEDULE_REQ_TYPE} value={v} /> },
        { title: 'Ngày', dataIndex: 'date', width: 120, render: fmtDate },
        { title: 'Ca', width: 170, render: (_, r) => `${r.shiftName ?? ''} (${r.shiftTime ?? ''})` },
        { title: 'Lý do', dataIndex: 'reason', ellipsis: true },
        { title: 'Trạng thái', dataIndex: 'status', width: 120, render: (v) => <StatusTag map={SCHEDULE_REQ_STATUS} value={v} /> },
        { title: 'Ghi chú duyệt', dataIndex: 'rejectReason', ellipsis: true, render: (v, r) => v || (r.reviewedByName ? `Bởi ${r.reviewedByName}` : '') },
        manage && {
          title: '',
          width: 160,
          render: (_, r) => r.status === 'PENDING' && (
            <Space size={6}>
              {r.type === 'REGISTER' ? (
                <Button size="small" type="primary" onClick={() => setApproving(r)}>Duyệt</Button>
              ) : (
                <Popconfirm title={`Duyệt xin nghỉ của ${r.employeeName} ngày ${fmtDate(r.date)}?`} okText="Duyệt" cancelText="Hủy"
                  onConfirm={() => run(() => api.approveScheduleRequest(r.id), 'Đã duyệt xin nghỉ')}>
                  <Button size="small" type="primary">Duyệt</Button>
                </Popconfirm>
              )}
              <Button size="small" danger onClick={() => setRejecting(r)}>Từ chối</Button>
            </Space>
          ),
        },
      ].filter(Boolean)} />

      {approving && (
        <FormModal title="duyệt đăng ký ca" value={{}} okText="Duyệt ca" onClose={() => setApproving(null)}
          onSubmit={(v) => run(() => api.approveScheduleRequest(approving.id, v.areaId ?? null), 'Đã duyệt và thêm vào lịch')}>
          <p className="muted">{approving.employeeName} · {fmtDate(approving.date)} · {approving.shiftName} ({approving.shiftTime})</p>
          <Form.Item name="areaId" label="Khu vực phân công (không bắt buộc)">
            <Select allowClear placeholder="Chọn khu vực" options={areas.map((a) => ({ value: a.id, label: a.name }))} />
          </Form.Item>
        </FormModal>
      )}
      {rejecting && (
        <FormModal title="từ chối yêu cầu" value={{}} okText="Từ chối" onClose={() => setRejecting(null)}
          onSubmit={(v) => run(() => api.rejectScheduleRequest(rejecting.id, v.reason), 'Đã từ chối yêu cầu')}>
          <p className="muted">{rejecting.employeeName} · {fmtDate(rejecting.date)} · {rejecting.shiftName}</p>
          <Form.Item name="reason" label="Lý do từ chối" rules={R.text(255)}>
            <Input.TextArea rows={2} maxLength={255} placeholder="Ví dụ: Ca này đã đủ người" />
          </Form.Item>
        </FormModal>
      )}
    </>
  )
}

function AttendanceSummaryTab() {
  const [month, setMonth] = useState(dayjs())
  const ym = month.format('YYYY-MM')
  const { data: rows = [], isLoading } = useApiQuery({
    queryKey: ['db', 'scheduleSummary', ym],
    queryFn: () => api.scheduleSummary(ym),
  })

  const exportCsv = () => {
    const header = 'Nhân viên,Chức vụ,Vai trò,Tổng ca xếp,Có mặt,Vắng,Chưa chấm,Giờ công'
    const body = rows.map((r) => [
      `"${String(r.fullName).replace(/"/g, '""')}"`,
      `"${String(r.position ?? '').replace(/"/g, '""')}"`,
      `"${String(r.roleName ?? '').replace(/"/g, '""')}"`,
      r.totalShifts,
      r.presentCount,
      r.absentCount,
      r.scheduledCount,
      `"${fmtHours(r.workedMinutes)}"`,
    ].join(','))
    const csv = '\uFEFF' + [header, ...body].join('\n')
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), download: `bang-cong-${ym}.csv` })
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <>
      <Toolbar>
        <DatePicker picker="month" value={month} onChange={(m) => m && setMonth(m)} format="MM/YYYY" allowClear={false} />
        <div style={{ flex: 1 }} />
        <Button icon={<Download size={16} />} disabled={!rows.length} onClick={exportCsv}>Xuất CSV</Button>
      </Toolbar>
      <Table rowKey="employeeId" loading={isLoading} dataSource={rows} pagination={false} scroll={{ x: 760, y: 480 }} columns={[
        { title: 'Nhân viên', dataIndex: 'fullName', render: (v) => <b>{v}</b> },
        { title: 'Chức vụ', dataIndex: 'position', width: 130 },
        { title: 'Vai trò', dataIndex: 'roleName', width: 140 },
        { title: 'Tổng ca', dataIndex: 'totalShifts', width: 95, className: 'num' },
        { title: 'Có mặt', dataIndex: 'presentCount', width: 95, className: 'num', render: (v) => <Tag color="green">{v}</Tag> },
        { title: 'Vắng', dataIndex: 'absentCount', width: 90, className: 'num', render: (v) => (v > 0 ? <Tag color="red">{v}</Tag> : 0) },
        { title: 'Chưa chấm', dataIndex: 'scheduledCount', width: 100, className: 'num' },
        { title: 'Giờ công', width: 120, className: 'num', render: (_, r) => <b>{fmtHours(r.workedMinutes)}</b> },
      ]} />
    </>
  )
}

function ShiftsTab() {
  const { data: shifts } = useCol('shifts')
  const crud = useCrud('shifts', 'ca')
  const [editing, setEditing] = useState(null)
  const fmt = 'HH:mm'
  return (
    <>
      <Toolbar><div style={{ flex: 1 }} /><Button type="primary" icon={<Plus size={16} />} onClick={() => setEditing({})}>Thêm ca</Button></Toolbar>
      <Table rowKey="id" dataSource={shifts} pagination={false} columns={[
        { title: 'Tên ca', dataIndex: 'name' },
        { title: 'Bắt đầu', dataIndex: 'start' },
        { title: 'Kết thúc', dataIndex: 'end' },
        { title: '', width: 90, render: (_, s) => <RowActions onEdit={() => setEditing({ ...s, time: [dayjs(s.start, fmt), dayjs(s.end, fmt)] })} onDelete={() => crud.remove(s.id)} /> },
      ]} />
      {editing && (
        <FormModal title="ca" value={editing} onClose={() => setEditing(null)} onSubmit={(v) => crud.save(editing, { name: v.name, start: v.time[0].format(fmt), end: v.time[1].format(fmt) })}>
          <Form.Item name="name" label="Tên ca" rules={R.name('Tên ca', 40)}><Input maxLength={40} placeholder="Ca sáng" /></Form.Item>
          <Form.Item name="time" label="Giờ" rules={[{ required: true, message: 'Chọn giờ' },
            { validator: (_, v) => (!v?.[0] || v[1].isAfter(v[0]) ? Promise.resolve() : Promise.reject(new Error('Giờ kết thúc phải sau giờ bắt đầu'))) }]}>
            <TimePicker.RangePicker format={fmt} minuteStep={15} order={false} />
          </Form.Item>
        </FormModal>
      )}
    </>
  )
}
