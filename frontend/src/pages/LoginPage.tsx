import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import AuthShell, { AuthField, focusFirstError } from '../components/AuthShell'
import { Alert, Button } from '../components/ui'
import { errorMessage } from '../lib/api'

export default function LoginPage() {
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [checked, setChecked] = useState(false) // show the missing fields only after the first try
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const emailError = /^\S+@\S+\.\S+$/.test(email.trim()) ? undefined : 'Nhập email bạn đã đăng ký, ví dụ ban@email.com'
  const passwordError = password ? undefined : 'Nhập mật khẩu'

  async function submit(e: FormEvent) {
    e.preventDefault()
    const formElement = e.currentTarget as HTMLFormElement
    setChecked(true)
    setError(null)
    if (emailError || passwordError) return focusFirstError(formElement)
    setBusy(true)
    try {
      await login(email.trim(), password) // AuthShell then leaves this page
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell title="Đăng nhập" other={{ question: 'Chưa có tài khoản?', label: 'Đăng ký', to: '/register' }}>
      <form noValidate onSubmit={submit} aria-label="Đăng nhập" className="space-y-4">
        <AuthField
          label="Tên đăng nhập"
          type="email"
          autoComplete="email"
          placeholder="ban@email.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={checked ? emailError : undefined}
        />
        <AuthField
          label="Mật khẩu"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={checked ? passwordError : undefined}
        />
        <p className="text-right text-sm">
          <Link to="/forgot-password" className="font-semibold text-ocean-500 hover:underline">
            Quên mật khẩu?
          </Link>
        </p>
        {error && <Alert>{error}</Alert>}
        <Button type="submit" disabled={busy} className="h-11 w-full">
          {busy ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </Button>
      </form>
    </AuthShell>
  )
}
