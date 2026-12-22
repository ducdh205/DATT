import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import AuthShell, { AuthField } from '../components/AuthShell'
import { Alert, Button } from '../components/ui'
import { apiFetch, errorMessage } from '../lib/api'

/** HST chưa gửi email được: yêu cầu tới admin, admin gọi theo số đã đăng ký và đọc mật khẩu tạm. */
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const request = useMutation({
    mutationFn: () => apiFetch('/auth/forgot-password', { method: 'POST', json: { email: email.trim() }, auth: false }),
  })
  function submit(e: FormEvent) {
    e.preventDefault()
    request.mutate()
  }

  return (
    <AuthShell title="Quên mật khẩu" other={{ question: 'Đã nhớ ra?', label: 'Đăng nhập', to: '/login' }}>
      {request.isSuccess ? (
        <Alert tone="success">Đã nhận yêu cầu. Nếu email này có tài khoản, HST sẽ gọi vào số điện thoại bạn đã đăng ký để cấp mật khẩu tạm.</Alert>
      ) : (
        <form onSubmit={submit} aria-label="Quên mật khẩu" className="space-y-4">
          <AuthField label="Email đã đăng ký" type="email" required autoComplete="email" placeholder="ban@email.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          {request.isError && <Alert>{errorMessage(request.error)}</Alert>}
          <Button type="submit" disabled={request.isPending} className="h-11 w-full">
            {request.isPending ? 'Đang gửi...' : 'Gửi yêu cầu'}
          </Button>
        </form>
      )}
    </AuthShell>
  )
}
