import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MessageSquareText } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { adminStatsQuery } from '../components/admin/AdminLayout'
import FilterTabs from '../components/host/FilterTabs'
import { Badge, Button, Card, PageAlert, PageTitle, QueryStatus } from '../components/ui'
import { apiFetch, errorMessage } from '../lib/api'
import { askRejectReason } from '../lib/ask'
import { STATUS_LABELS, formatDate, formatTime } from '../lib/format'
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
  const [done, setDone] = useState<string | null>(null)
  const { user } = useAuth()
  const byStatus = (s: ApprovalStatus) => ({
    queryKey: ['approvals', s],
    queryFn: () => apiFetch<ApprovalRequest[]>(`/approvals?status=${s}&limit=50`),
  })
  const list = useQuery(byStatus(status))
  const pending = useQuery(byStatus('pending')) // for the count on the first tab
  // only an admin may publish a homestay; its host just sees the request waiting
  const canDecide = (a: ApprovalRequest) => a.type !== 'homestay_publish' || user?.role === 'admin'

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['approvals'] })
    qc.invalidateQueries({ queryKey: adminStatsQuery.queryKey }) // pending badge in the admin sidebar
  }

  const decide = useMutation({
    mutationFn: ({ id, action, reason }: { id: number; action: 'approve' | 'reject'; reason?: string }) =>
      apiFetch<ApprovalRequest>(`/approvals/${id}/${action}`, { method: 'POST', json: reason ? { reason } : {} }),
    onSuccess: (_, { action }) => {
      setError(null)
      setDone(action === 'approve' ? 'Đã duyệt yêu cầu.' : 'Đã từ chối yêu cầu.')
      refresh()
    },
    onError: (e) => {
      setDone(null)
      setError(errorMessage(e))
      refresh()
    },
  })

  function reject(id: number) {
    const reason = askRejectReason()
    if (reason === null) return
    decide.mutate({ id, action: 'reject', reason })
  }

  function approve(a: ApprovalRequest) {
    const what = a.type === 'late_cancellation' ? `Đồng ý hủy đơn ${a.booking?.code ?? ''}?` : `Duyệt đăng ${a.homestay?.name ?? 'homestay'}?`
    if (!window.confirm(what)) return
    decide.mutate({ id: a.id, action: 'approve' })
  }

  return (
    <div>
      <PageTitle>Yêu cầu duyệt</PageTitle>
      <FilterTabs
        label="Trạng thái"
        options={STATUS_FILTERS.map((f) => (f.value === 'pending' ? { ...f, count: pending.data?.meta?.total, alert: true } : f))}
        value={status}
        onChange={(s) => {
          setDone(null)
          setStatus(s)
        }}
      />
      {done && <PageAlert tone="success">{done}</PageAlert>}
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
                  <span className="text-base font-semibold text-navy-900">{a.requester?.name ?? `#${a.requestedBy}`}</span>
                  <Badge tone={a.type === 'late_cancellation' ? 'amber' : 'sky'}>{TYPE_LABELS[a.type]}</Badge>
                </div>
                {a.booking && (
                  <p className="font-medium text-ink">
                    {formatDate(a.booking.checkIn)} → {formatDate(a.booking.checkOut)}
                    <span className="font-normal text-muted"> · đơn {STATUS_LABELS[a.booking.status].toLowerCase()}</span>
                  </p>
                )}
                <p className="text-muted">{[a.booking?.room?.name, a.homestay?.name].filter(Boolean).join(' · ')}</p>
                {a.payload?.reason && (
                  <p className="flex items-start gap-1.5 text-ink">
                    <MessageSquareText aria-hidden className="mt-0.5 size-4 shrink-0 text-ocean-500" />
                    {a.payload.reason}
                  </p>
                )}
                {a.decisionReason && <p className="text-muted">Lý do quyết định: {a.decisionReason}</p>}
                <p className="text-xs text-faint">
                  {a.booking && <span className="font-mono">{a.booking.code}</span>}
                  {a.booking && ' · '}gửi {formatTime(a.createdAt)}
                </p>
              </div>
              {a.status === 'pending' && !canDecide(a) && <Badge tone="amber">Chờ quản trị viên duyệt</Badge>}
              {a.status === 'pending' && canDecide(a) && (
                <div className="flex gap-2">
                  <Button disabled={decide.isPending} onClick={() => approve(a)}>
                    {a.type === 'late_cancellation' ? 'Đồng ý hủy' : 'Duyệt'}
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
