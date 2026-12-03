import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth, type RegisterInput } from '../auth/AuthContext'
import { Alert, Button, Card, Field, Input, Select } from '../components/ui'
import { errorMessage } from '../lib/api'
import { homeFor } from '../lib/routes'

export default function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState<RegisterInput>({ name: '', email: '', password: '', phone: '', role: 'guest' })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof RegisterInput) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const user = await register({ ...form, phone: form.phone || undefined })
      navigate(homeFor(user.role), { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-sm py-10">
      <Card>
        <h1 className="mb-4 text-xl font-semibold">Tạo tài khoản</h1>
        <form onSubmit={submit} aria-label="Đăng ký" className="space-y-4">
          <Field label="Họ tên">
            <Input required maxLength={100} value={form.name} onChange={set('name')} />
          </Field>
          <Field label="Email">
            <Input type="email" autoComplete="email" required value={form.email} onChange={set('email')} />
          </Field>
          <Field label="Mật khẩu" hint="Tối thiểu 8 ký tự">
            <Input type="password" autoComplete="new-password" required minLength={8} value={form.password} onChange={set('password')} />
          </Field>
          <Field label="Số điện thoại (không bắt buộc)">
            <Input type="tel" maxLength={20} value={form.phone} onChange={set('phone')} />
          </Field>
          <Field label="Bạn là">
            <Select value={form.role} onChange={set('role')}>
              <option value="guest">Khách thuê phòng</option>
              <option value="host">Chủ homestay</option>
            </Select>
          </Field>
          {error && <Alert>{error}</Alert>}
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? 'Đang tạo...' : 'Đăng ký'}
          </Button>
        </form>
        <p className="mt-4 text-sm text-slate-600">
          Đã có tài khoản?{' '}
          <Link to="/login" className="font-medium text-teal-700 hover:underline">
            Đăng nhập
          </Link>
        </p>
      </Card>
    </div>
  )
}
