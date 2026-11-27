import { Button, Input, Popconfirm, Select, Table, Tooltip } from 'antd'
import { KeyRound, Lock, LockOpen, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { byId, useCol } from '@/hooks/useApi'
import { useStaff } from '@/stores/authStore'
import { useCrud } from '@/components/common/FormModal'
import { PageHeader, RowActions, StatusTag, Toolbar } from '@/components/common/ui'
import { ACCOUNT_STATUS, toOptions } from '@/constants'
import { fmtDateTime, matches } from '@/utils/format'
import StaffForm, { ResetPasswordModal } from '@/pages/staff/components/StaffForm'

/** Tài khoản đăng nhập của nhân viên: vai trò, khóa, đặt lại mật khẩu. Khách tự đăng ký, xem ở trang Khách hàng. */
export default function UsersPage() {
  const { user: me } = useStaff()
  const { data: users, isLoading } = useCol('users')
  const { data: allRoles } = useCol('roles')
  const roles = allRoles.filter((r) => r.code !== 'CUSTOMER')
  const roleMap = byId(allRoles)
  const crud = useCrud('users', 'tài khoản')
  const [q, setQ] = useState('')
  const [role, setRole] = useState([])
  const [status, setStatus] = useState()
  const [sort, setSort] = useState()
  const [editing, setEditing] = useState(null)
  const [resetting, setResetting] = useState(null)
  const filtered = users.filter((u) => matches(q, u.fullName, u.email, u.phone) && (!role.length || role.includes(u.roleId ?? 0)) && (!status || u.status === status))
  const rows = sort ? [...filtered].sort((a, b) => (sort === 'name-asc' ? a.fullName.localeCompare(b.fullName) : b.fullName.localeCompare(a.fullName))) : filtered

  return (
    <>
      <PageHeader title="Người dùng" extra={<Button type="primary" icon={<Plus size={16} />} onClick={() => setEditing({ workStatus: 'WORKING' })}>Thêm tài khoản</Button>} />
      <Toolbar onReset={() => { setQ(''); setRole([]); setStatus(); setSort() }}>
        <Input allowClear prefix={<Search size={16} />} placeholder="Tên, email, điện thoại" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select mode="multiple" allowClear placeholder="Vai trò" value={role} onChange={setRole} style={{ minWidth: 200 }}
          options={[{ value: 0, label: 'Không đăng nhập' }, ...roles.map((r) => ({ value: r.id, label: r.name }))]} />
        <Select allowClear placeholder="Trạng thái" value={status} onChange={setStatus} options={toOptions(ACCOUNT_STATUS)} />
        <Select allowClear placeholder="Sắp xếp" value={sort} onChange={setSort} options={[{ value: 'name-asc', label: 'Tên A → Z' }, { value: 'name-desc', label: 'Tên Z → A' }]} />
      </Toolbar>
      <Table rowKey="id" loading={isLoading} dataSource={rows} scroll={{ x: 900, y: 480 }} pagination={false} columns={[
        { title: 'Họ tên', dataIndex: 'fullName', render: (v, u) => <><b>{v}</b>{u.id === me.id && <span className="muted"> (bạn)</span>}<div className="muted">{u.position}</div></> },
        { title: 'Email', dataIndex: 'email', width: 210 },
        { title: 'Điện thoại', dataIndex: 'phone', width: 120 },
        { title: 'Vai trò', width: 140, render: (_, u) => roleMap[u.roleId]?.name ?? <span className="muted">Không đăng nhập</span> },
        { title: 'Đăng nhập gần nhất', dataIndex: 'lastLoginAt', width: 160, render: (v) => (v ? fmtDateTime(v) : <span className="muted">Chưa đăng nhập</span>) },
        { title: 'Trạng thái', dataIndex: 'status', width: 120, render: (v) => <StatusTag map={ACCOUNT_STATUS} value={v} /> },
        {
          title: '', width: 150, render: (_, u) => (
            <RowActions onEdit={() => setEditing(u)} onDelete={u.id !== me.id ? () => crud.remove(u.id) : null} deleteTitle={`Xóa tài khoản ${u.fullName}? Tài khoản đã có dữ liệu thì chỉ khóa được.`}
              extra={u.id !== me.id && <>
                {u.roleId && <Tooltip title="Đặt lại mật khẩu"><Button type="text" size="small" aria-label="Đặt lại mật khẩu" icon={<KeyRound size={16} />} onClick={() => setResetting(u)} /></Tooltip>}
                <Popconfirm title={u.status === 'ACTIVE' ? `Khóa ${u.fullName}? Người này bị đăng xuất khỏi mọi thiết bị.` : `Mở khóa ${u.fullName}?`} okText="Đồng ý" cancelText="Không"
                  onConfirm={() => crud.save(u, { status: u.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE' })}>
                  <Tooltip title={u.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'}>
                    <Button type="text" size="small" aria-label={u.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'} icon={u.status === 'ACTIVE' ? <Lock size={16} /> : <LockOpen size={16} />} />
                  </Tooltip>
                </Popconfirm>
              </>} />
          ),
        },
      ]} />
      {editing && <StaffForm value={editing} roles={roles} onClose={() => setEditing(null)} onSave={(data) => crud.save(editing, data)} />}
      {resetting && <ResetPasswordModal user={resetting} onClose={() => setResetting(null)} />}
    </>
  )
}
