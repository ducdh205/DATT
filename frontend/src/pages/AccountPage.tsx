import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthContext'
import { AuthField } from '../components/AuthShell'
import { Alert, Button, Card, PageTitle } from '../components/ui'
import { apiFetch, errorMessage } from '../lib/api'
import { isPhone } from '../lib/phone'
import type { User } from '../lib/types'

/** Tài khoản của tôi: họ tên, số điện thoại và mật khẩu. Mọi vai trò dùng chung. */
export default function AccountPage() {
  const { user, updateUser } = useAuth()
  if (!user) return null // RequireRole đã chặn, dòng này chỉ để TypeScript biết user có thật
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <PageTitle>Tài khoản của tôi</PageTitle>
      <ProfileForm user={user} onSaved={updateUser} />
      <PasswordForm />
    </div>
  )
}

function ProfileForm({ user, onSaved }: { user: User; onSaved: (user: User) => void }) {
  const [name, setName] = useState(user.name)
  const [phone, setPhone] = useState(user.phone ?? '')
  const save = useMutation({
    mutationFn: () => apiFetch<User>('/auth/me', { method: 'PATCH', json: { name: name.trim(), phone: phone.trim() } }),
    onSuccess: ({ data }) => onSaved(data),
  })
  const phoneError = phone && !isPhone(phone) ? 'Số điện thoại chưa đúng' : undefined
  function submit(e: FormEvent) {
    e.preventDefault()
    save.mutate()
  }
  return (
    <Card className="p-5">
      <form onSubmit={submit} aria-label="Thông tin của tôi" className="space-y-4">
        <h2 className="text-lg font-semibold text-navy-900">Thông tin của tôi</h2>
        <AuthField label="Email" type="email" value={user.email} disabled hint="Dùng để đăng nhập, không đổi được" />
        <AuthField label="Họ tên" autoComplete="name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
        <AuthField label="Số điện thoại" type="tel" autoComplete="tel" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} error={phoneError} />
        {save.isSuccess && <Alert tone="success">Đã lưu thông tin</Alert>}
        {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
        <Button type="submit" disabled={save.isPending || !name.trim() || !isPhone(phone)}>
          {save.isPending ? 'Đang lưu...' : 'Lưu thông tin'}
        </Button>
      </form>
    </Card>
  )
}

const MIN_PASSWORD_LENGTH = 8

function PasswordForm() {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const change = useMutation({
    mutationFn: () => apiFetch('/auth/change-password', { method: 'POST', json: { currentPassword, newPassword } }),
    onSuccess: () => {
      setCurrentPassword('')
      setNewPassword('')
    },
  })
  function submit(e: FormEvent) {
    e.preventDefault()
    change.mutate()
  }
  return (
    <Card className="p-5">
      <form onSubmit={submit} aria-label="Đổi mật khẩu" className="space-y-4">
        <h2 className="text-lg font-semibold text-navy-900">Đổi mật khẩu</h2>
        <AuthField label="Mật khẩu hiện tại" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
        <AuthField label="Mật khẩu mới" type="password" autoComplete="new-password" maxLength={100} hint="Tối thiểu 8 ký tự" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
        {change.isSuccess && <Alert tone="success">Đã đổi mật khẩu</Alert>}
        {change.isError && <Alert>{errorMessage(change.error)}</Alert>}
        <Button type="submit" disabled={change.isPending || !currentPassword || newPassword.length < MIN_PASSWORD_LENGTH}>
          {change.isPending ? 'Đang đổi...' : 'Đổi mật khẩu'}
        </Button>
      </form>
    </Card>
  )
}
