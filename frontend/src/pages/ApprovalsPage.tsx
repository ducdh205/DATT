import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import FilterTabs from '../components/host/FilterTabs'
import { Badge, Button, Card, PageAlert, PageTitle, QueryStatus } from '../components/ui'
import { apiFetch, errorMessage } from '../lib/api'
import { askRejectReason } from '../lib/ask'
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
    const reason = askRejectReason()
    if (reason === null) return
    decide.mutate({ id, action: 'reject', reason })
  }

  function approve(a: ApprovalRequest) {
    const what = a.type === 'late_cancellation' ? `Duyệt hủy đơn ${a.booking?.code ?? ''}?` : `Duyệt đăng ${a.homestay?.name ?? 'homestay'}?`
    if (!window.confirm(what)) return
    decide.mutate({ id: a.id, action: 'approve' })
  }

  return (
    <div>
      <PageTitle>Yêu cầu duyệt</PageTitle>
      <FilterTabs label="Trạng thái" options={STATUS_FILTERS} value={status} onChange={setStatus} />
      {error && <PageAlert>{error}</PageAlert>}
      <QueryStatus query={list} />
      {list.data && list.data.data.length === 0 && (
        <Card className="py-10 text-center text-muted">{status === 'pending' ? 'Không có yêu cầu nào đang chờ.' : 'Không có yêu cầu nào.'}</Card>
      )}
      <div className="space-y-3">
        {list.data?.data.map((a) => (
          <Card key={a.id}>
            <div data-testid="approval-row" className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={a.type === 'late_cancellation' ? 'amber' : 'sky'}>{TYPE_LABELS[a.type]}</Badge>
                  {a.booking && <span className="font-mono font-semibold">{a.booking.code}</span>}
                  {a.homestay && <span className="text-muted">{a.homestay.name}</span>}
                </div>
                {a.booking && (
                  <p className="text-muted">
                    {a.booking.room?.name} · {formatDate(a.booking.checkIn)} → {formatDate(a.booking.checkOut)} · đơn {STATUS_LABELS[a.booking.status].toLowerCase()}
                  </p>
                )}
                <p className="text-ink">Người gửi: {a.requester?.name ?? `#${a.requestedBy}`}</p>
                <p className="text-ink">Lý do: {a.payload?.reason || '(không ghi)'}</p>
                <p className="text-xs text-muted">Gửi lúc {formatDateTime(a.createdAt)}</p>
                {a.decisionReason && <p className="text-xs text-muted">Lý do quyết định: {a.decisionReason}</p>}
              </div>
              {a.status === 'pending' && (
                <div className="flex gap-2">
                  <Button disabled={decide.isPending} onClick={() => approve(a)}>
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
