import { House, Luggage } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth, type RegisterInput } from '../auth/AuthContext'
import AuthShell, { AuthField, focusFirstError } from '../components/AuthShell'
import { Alert, Button } from '../components/ui'
import { ApiError, errorMessage } from '../lib/api'
import { isPhone } from '../lib/phone'

const ROLES = [
  { value: 'guest', label: 'Khách thuê phòng', icon: Luggage },
  { value: 'host', label: 'Chủ homestay', icon: House },
] as const

type Errors = Partial<Record<keyof RegisterInput, string>>

/** What is wrong with each field, in Vietnamese (the browser's own messages follow the browser's language). */
function check(form: RegisterInput): Errors {
  const errors: Errors = {}
  if (!form.name.trim()) errors.name = 'Nhập họ tên của bạn'
  if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) errors.email = 'Email chưa đúng, ví dụ ban@email.com'
  if (form.password.length < 8) errors.password = 'Mật khẩu cần ít nhất 8 ký tự'
  if (!isPhone(form.phone)) errors.phone = 'Nhập số điện thoại để chủ nhà và khách gọi được cho nhau'
  return errors
}

export default function RegisterPage() {
  const { register } = useAuth()
  const invitedRole = useSearchParams()[0].get('role') === 'host' ? 'host' : 'guest' // lời mời chủ nhà ở trang chủ gửi ?role=host
  const [form, setForm] = useState<RegisterInput>({ name: '', email: '', password: '', phone: '', role: invitedRole })
  const [checked, setChecked] = useState(false) // show field problems only after the first try
  const [takenEmail, setTakenEmail] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof RegisterInput) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const errors: Errors = checked ? check(form) : {}
  if (takenEmail === form.email) errors.email = 'Email này đã có tài khoản, bạn đăng nhập nhé'

  async function submit(e: FormEvent) {
    e.preventDefault()
    const formElement = e.currentTarget as HTMLFormElement
    setChecked(true)
    setError(null)
    if (Object.keys(check(form)).length > 0) return focusFirstError(formElement)
    setBusy(true)
    try {
      await register({ ...form, email: form.email.trim(), phone: form.phone.trim() }) // AuthShell then leaves this page
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EMAIL_TAKEN') setTakenEmail(form.email)
      else setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Tạo tài khoản"
      greeting="Bắt đầu hành trình đầu tiên cùng HST"
      other={{ question: 'Đã có tài khoản?', label: 'Đăng nhập', to: '/login' }}
    >
      <form noValidate onSubmit={submit} aria-label="Đăng ký" className="space-y-4">
        <div role="radiogroup" aria-label="Bạn là" className="grid grid-cols-2 gap-3">
          {ROLES.map(({ value, label, icon: Icon }) => (
            <label
              key={value}
              className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-silver-200 px-2 py-3 text-center text-sm font-semibold text-muted has-checked:border-navy-900 has-checked:bg-mist-100 has-checked:text-navy-900 has-focus-visible:ring-2 has-focus-visible:ring-ocean-500/40"
            >
              <input type="radio" name="role" value={value} checked={form.role === value} onChange={set('role')} className="sr-only" />
              <Icon aria-hidden className="size-5" strokeWidth={1.8} />
              {label}
            </label>
          ))}
        </div>
        <AuthField label="Họ tên" autoComplete="name" maxLength={100} value={form.name} onChange={set('name')} error={errors.name} />
        <AuthField label="Email" type="email" autoComplete="email" placeholder="ban@email.com" value={form.email} onChange={set('email')} error={errors.email} />
        <AuthField
          label="Mật khẩu"
          type="password"
          autoComplete="new-password"
          maxLength={100}
          hint="Tối thiểu 8 ký tự"
          value={form.password}
          onChange={set('password')}
          error={errors.password}
        />
        <AuthField label="Số điện thoại" type="tel" autoComplete="tel" maxLength={20} value={form.phone} onChange={set('phone')} error={errors.phone} />
        {error && <Alert>{error}</Alert>}
        <Button type="submit" disabled={busy} className="h-11 w-full">
          {busy ? 'Đang tạo...' : 'Đăng ký'}
        </Button>
      </form>
    </AuthShell>
  )
}
