import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { Alert, Button, Field, Input } from '../components/ui'
import AuthShell from '../components/AuthShell'
import { errorMessage } from '../lib/api'
import { homeFor } from '../lib/routes'

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  // Only paths inside the app, so a crafted link cannot send the user to another site.
  const rawNext = params.get('next')
  const next = rawNext?.startsWith('/') && !rawNext.startsWith('//') ? rawNext : null
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const user = await login(email, password)
      navigate(next || homeFor(user.role), { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell title="Đăng nhập">
      <form onSubmit={submit} aria-label="Đăng nhập" className="space-y-4">
        <Field label="Tên đăng nhập">
          <Input type="email" autoComplete="email" placeholder="ban@email.com" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Mật khẩu">
          <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {error && <Alert>{error}</Alert>}
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </Button>
      </form>
      <p className="mt-6 text-sm text-muted">
        Chưa có tài khoản?{' '}
        <Link to={next ? `/register?next=${encodeURIComponent(next)}` : '/register'} className="font-semibold text-ocean-500 hover:underline">
          Đăng ký
        </Link>
      </p>
    </AuthShell>
  )
}
