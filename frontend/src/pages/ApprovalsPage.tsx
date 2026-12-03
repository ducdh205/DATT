import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Alert, Badge, Button, Card, PageTitle, Select } from '../components/ui'
import { apiFetch, errorMessage } from '../lib/api'
import { STATUS_LABELS, formatDate, formatDateTime } from '../lib/format'
import type { ApprovalRequest, ApprovalStatus } from '../lib/types'

const TYPE_LABELS: Record<ApprovalRequest['type'], string> = {
  late_cancellation: 'Hủy muộn',
  homestay_publish: 'Đăng homestay',
}

const STATUS_FILTERS: { value: ApprovalStatus; label: string }[] = [
  { value: 'pending', label: 'Đang chờ' },
  { value: 'approved', label: 'Đã duyệt' },
  { value: 'rejected', label: 'Đã từ chối' },
]

/** Approval queue shared by hosts (their homestays) and admins (everything); the backend scopes the list. */
export default function ApprovalsPage() {
  const qc = useQueryClient()
  const [status, setStatus] = useState<ApprovalStatus>('pending')
  const [error, setError] = useState<string | null>(null)
  const list = useQuery({
    queryKey: ['approvals', status],
    queryFn: () => apiFetch<ApprovalRequest[]>(`/approvals?status=${status}&limit=50`),
  })

  const decide = useMutation({
    mutationFn: ({ id, action, reason }: { id: number; action: 'approve' | 'reject'; reason?: string }) =>
      apiFetch<ApprovalRequest>(`/approvals/${id}/${action}`, { method: 'POST', json: reason ? { reason } : {} }),
    onSuccess: () => {
      setError(null)
      qc.invalidateQueries({ queryKey: ['approvals'] })
    },
    onError: (e) => {
      setError(errorMessage(e))
      qc.invalidateQueries({ queryKey: ['approvals'] })
    },
  })

  function reject(id: number) {
    const reason = window.prompt('Lý do từ chối (không bắt buộc):') ?? undefined
    if (reason === undefined) return
    decide.mutate({ id, action: 'reject', reason: reason.trim() || undefined })
  }

  return (
    <div>
      <PageTitle
        actions={
          <Select aria-label="Trạng thái" value={status} onChange={(e) => setStatus(e.target.value as ApprovalStatus)} className="w-40">
            {STATUS_FILTERS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
        }
      >
        Yêu cầu duyệt
      </PageTitle>
      {error && (
        <div className="mb-4">
          <Alert>{error}</Alert>
        </div>
      )}
      {list.isLoading && <p className="text-slate-500">Đang tải...</p>}
      {list.isError && <Alert>{errorMessage(list.error)}</Alert>}
      {list.data && list.data.data.length === 0 && <p className="text-slate-600">Không có yêu cầu nào.</p>}
      <div className="space-y-3">
        {list.data?.data.map((a) => (
          <Card key={a.id}>
            <div data-testid="approval-row" className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={a.type === 'late_cancellation' ? 'amber' : 'sky'}>{TYPE_LABELS[a.type]}</Badge>
                  {a.booking && <span className="font-mono font-semibold">{a.booking.code}</span>}
                  {a.homestay && <span className="text-slate-600">{a.homestay.name}</span>}
                </div>
                {a.booking && (
                  <p className="text-slate-600">
                    {a.booking.room?.name} · {formatDate(a.booking.checkIn)} → {formatDate(a.booking.checkOut)} · đơn {STATUS_LABELS[a.booking.status].toLowerCase()}
                  </p>
                )}
                <p className="text-slate-700">Người gửi: {a.requester?.name ?? `#${a.requestedBy}`}</p>
                <p className="text-slate-700">Lý do: {a.payload?.reason || '(không ghi)'}</p>
                <p className="text-xs text-slate-500">Gửi lúc {formatDateTime(a.createdAt)}</p>
                {a.decisionReason && <p className="text-xs text-slate-500">Lý do quyết định: {a.decisionReason}</p>}
              </div>
              {a.status === 'pending' && (
                <div className="flex gap-2">
                  <Button disabled={decide.isPending} onClick={() => decide.mutate({ id: a.id, action: 'approve' })}>
                    Duyệt
                  </Button>
                  <Button variant="secondary" disabled={decide.isPending} onClick={() => reject(a.id)}>
                    Từ chối
                  </Button>
                </div>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  )
}
