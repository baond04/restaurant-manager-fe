import { Button, DatePicker, Form, Input, Popconfirm, Segmented, Select, Space, Table } from 'antd'
import { CalendarPlus, LogIn, X } from 'lucide-react'
import { useState } from 'react'
import { byId, useApiQuery, useCol, useRun, useSchedules } from '@/hooks/useApi'
import { api } from '@/services/api'
import { useStaff } from '@/stores/authStore'
import FormModal from '@/components/common/FormModal'
import { PageHeader, StatusTag } from '@/components/common/ui'
import { SCHEDULE_REQ_STATUS, SCHEDULE_REQ_TYPE, SCHEDULE_STATUS } from '@/constants'
import { dayjs, fmtDate } from '@/utils/format'
import * as R from '@/utils/rules'

export default function MySchedulePage() {
  const { user } = useStaff()
  const shiftList = useCol('shifts').data
  const shifts = byId(shiftList)
  const areas = byId(useCol('areas').data)
  const run = useRun()
  const [offset, setOffset] = useState(0)
  const [registerOpen, setRegisterOpen] = useState(false)
  const [leaveTarget, setLeaveTarget] = useState(null)

  const start = dayjs().startOf('week').add(offset, 'week')
  const schedules = useSchedules(start, start.add(6, 'day'))
  const rows = schedules
    .filter((s) => s.employeeId === user.id && !dayjs(s.date).isBefore(start) && dayjs(s.date).isBefore(start.add(1, 'week')))
    .sort((a, b) => a.date.localeCompare(b.date))

  const { data: myRequests = [] } = useApiQuery({
    queryKey: ['db', 'scheduleRequests', 'mine', user?.id],
    queryFn: () => api.scheduleRequests(),
  })

  const today = dayjs().format('YYYY-MM-DD')

  return (
    <>
      <PageHeader
        title="Lịch làm của tôi"
        extra={<Button type="primary" icon={<CalendarPlus size={16} />} onClick={() => setRegisterOpen(true)}>Đăng ký ca làm</Button>}
      />
      <div className="toolbar">
        <Segmented value={offset} onChange={setOffset} options={[{ value: -1, label: 'Tuần trước' }, { value: 0, label: 'Tuần này' }, { value: 1, label: 'Tuần sau' }]} />
        <span className="muted">{start.format('DD/MM')} – {start.add(6, 'day').format('DD/MM/YYYY')}</span>
      </div>
      <Table rowKey="id" dataSource={rows} pagination={false} locale={{ emptyText: 'Chưa có ca' }} rowClassName={(s) => (s.date === today ? 'row-today' : '')} columns={[
        { title: 'Ngày', dataIndex: 'date', render: (d) => dayjs(d).format('dddd, DD/MM') },
        { title: 'Ca', render: (_, s) => `${shifts[s.shiftId]?.name ?? ''} (${shifts[s.shiftId]?.start ?? ''}–${shifts[s.shiftId]?.end ?? ''})` },
        { title: 'Khu vực', render: (_, s) => areas[s.areaId]?.name ?? 'Không gán' },
        { title: 'Chấm công', dataIndex: 'status', render: (v, s) => (
          <Space size={6}>
            <StatusTag map={SCHEDULE_STATUS} value={v} />
            {s.checkInAt && <span className="muted" style={{ fontSize: 12 }}>{dayjs(s.checkInAt).format('HH:mm')}</span>}
          </Space>
        ) },
        {
          title: 'Thao tác',
          width: 210,
          render: (_, s) => (
            <Space size={6}>
              {s.date === today && s.status === 'SCHEDULED' && (
                <Button size="small" type="primary" icon={<LogIn size={14} />} onClick={() => run(() => api.checkInSchedule(s.id), 'Đã check-in vào ca')}>
                  Check-in
                </Button>
              )}
              {!dayjs(s.date).isBefore(dayjs(), 'day') && s.status === 'SCHEDULED' && (
                <Button size="small" onClick={() => setLeaveTarget(s)}>Xin nghỉ</Button>
              )}
            </Space>
          ),
        },
      ]} />

      <h2 style={{ marginTop: 24, marginBottom: 12, fontSize: 16 }}>Yêu cầu đăng ký ca / xin nghỉ của tôi</h2>
      <Table rowKey="id" dataSource={myRequests} pagination={false} locale={{ emptyText: 'Chưa gửi yêu cầu nào' }} columns={[
        { title: 'Loại', dataIndex: 'type', width: 120, render: (v) => <StatusTag map={SCHEDULE_REQ_TYPE} value={v} /> },
        { title: 'Ngày', dataIndex: 'date', width: 120, render: fmtDate },
        { title: 'Ca', width: 170, render: (_, r) => `${r.shiftName ?? ''} (${r.shiftTime ?? ''})` },
        { title: 'Lý do', dataIndex: 'reason', ellipsis: true },
        { title: 'Trạng thái', dataIndex: 'status', width: 120, render: (v) => <StatusTag map={SCHEDULE_REQ_STATUS} value={v} /> },
        { title: 'Phản hồi', dataIndex: 'rejectReason', ellipsis: true },
        {
          title: '',
          width: 90,
          render: (_, r) => r.status === 'PENDING' && (
            <Popconfirm title="Hủy yêu cầu này?" okText="Hủy yêu cầu" cancelText="Không"
              onConfirm={() => run(() => api.cancelScheduleRequest(r.id), 'Đã hủy yêu cầu')}>
              <Button size="small" danger icon={<X size={14} />}>Hủy</Button>
            </Popconfirm>
          ),
        },
      ]} />

      {registerOpen && (
        <FormModal title="đăng ký ca làm" value={{ date: dayjs(), shiftId: shiftList[0]?.id }} okText="Gửi đăng ký" onClose={() => setRegisterOpen(false)}
          onSubmit={(v) => run(() => api.createScheduleRequest({
            type: 'REGISTER',
            date: v.date.format('YYYY-MM-DD'),
            shiftId: v.shiftId,
            reason: v.reason,
          }), 'Đã gửi đăng ký ca')}>
          <Form.Item name="date" label="Ngày làm" rules={[{ required: true, message: 'Chọn ngày' }]}>
            <DatePicker format="DD/MM/YYYY" disabledDate={(d) => d.isBefore(dayjs(), 'day')} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="shiftId" label="Ca làm" rules={[{ required: true, message: 'Chọn ca' }]}>
            <Select options={shiftList.map((s) => ({ value: s.id, label: `${s.name} (${s.start}–${s.end})` }))} />
          </Form.Item>
          <Form.Item name="reason" label="Ghi chú" rules={R.text(255)}>
            <Input.TextArea rows={2} maxLength={255} placeholder="Ví dụ: Có thể làm thêm ca tối" />
          </Form.Item>
        </FormModal>
      )}

      {leaveTarget && (
        <FormModal title="xin nghỉ ca" value={{}} okText="Gửi yêu cầu" onClose={() => setLeaveTarget(null)}
          onSubmit={(v) => run(() => api.createScheduleRequest({
            type: 'LEAVE',
            scheduleId: leaveTarget.id,
            reason: v.reason,
          }), 'Đã gửi yêu cầu xin nghỉ')}>
          <p className="muted">{fmtDate(leaveTarget.date)} · {shifts[leaveTarget.shiftId]?.name} ({shifts[leaveTarget.shiftId]?.start}–{shifts[leaveTarget.shiftId]?.end})</p>
          <Form.Item name="reason" label="Lý do xin nghỉ" rules={[{ required: true, message: 'Nhập lý do' }, ...R.text(255)]}>
            <Input.TextArea rows={2} maxLength={255} placeholder="Ví dụ: Có việc gia đình" />
          </Form.Item>
        </FormModal>
      )}
    </>
  )
}
