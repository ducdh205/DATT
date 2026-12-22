import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiFetch, errorMessage } from '../../lib/api'
import { queryKeys } from '../../lib/queryKeys'
import type { AdminUser } from '../../lib/types'
import { Alert, Button } from '../ui'
import { Dialog } from './Dialog'

/** Cấp mật khẩu tạm cho người quên mật khẩu. Mật khẩu chỉ hiện một lần ở đây, để admin đọc qua điện thoại. */
export default function ResetPassword({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const queryClient = useQueryClient()
  const reset = useMutation({
    mutationFn: () => apiFetch<{ temporaryPassword: string }>(`/admin/users/${user.id}/reset-password`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.allAdmin }),
  })
  return (
    <Dialog title="Cấp mật khẩu tạm" onClose={onClose}>
      <div className="space-y-3 text-sm">
        <div className="rounded-xl bg-canvas p-3 text-muted">
          <p className="font-semibold text-ink">{user.name}</p>
          <p>{user.email}</p>
          <p>{user.phone ?? 'Chưa có số điện thoại'}</p>
        </div>
        {reset.isSuccess ? (
          <>
            <p>Đọc mật khẩu này cho người dùng và nhắc họ đổi ở trang Tài khoản. Đóng hộp này là không xem lại được.</p>
            <p className="select-all rounded-xl bg-mist-100 py-3 text-center font-mono text-xl font-bold text-navy-900">{reset.data.data.temporaryPassword}</p>
          </>
        ) : (
          <p>Gọi số trên để chắc chắn đúng người trước khi cấp. Mật khẩu cũ sẽ không dùng được nữa.</p>
        )}
        {reset.isError && <Alert>{errorMessage(reset.error)}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Đóng
          </Button>
          {!reset.isSuccess && (
            <Button disabled={reset.isPending} onClick={() => reset.mutate()}>
              Cấp mật khẩu tạm
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  )
}
