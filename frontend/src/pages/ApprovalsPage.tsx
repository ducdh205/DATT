import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { ReasonDialog, type ReasonRequest } from '../components/admin/Dialog'
import ApprovalRow from '../components/approvals/ApprovalRow'
import FilterTabs from '../components/host/FilterTabs'
import { Card, PageAlert, PageTitle, QueryStatus } from '../components/ui'
import { apiFetch, errorMessage } from '../lib/api'
import { askRejectReason } from '../lib/ask'
import { formatDate } from '../lib/format'
import { queryKeys } from '../lib/queryKeys'
import type { ApprovalRequest, ApprovalStatus } from '../lib/types'

/** Câu hỏi lại trước khi đồng ý. */
function approveQuestion({ type, booking, homestay, payload }: ApprovalRequest): string {
  if (type === 'late_cancellation') return `Đồng ý hủy đơn ${booking?.code ?? ''}?`
  if (type === 'date_change') return `Đổi đơn ${booking?.code ?? ''} sang ${formatDate(payload.checkIn ?? '')} → ${formatDate(payload.checkOut ?? '')}?`
  return `Duyệt đăng ${homestay?.name ?? 'homestay'}?`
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
  const [ask, setAsk] = useState<ReasonRequest | null>(null)
  const { user } = useAuth()
  const byStatus = (s: ApprovalStatus) => ({
    queryKey: queryKeys.approvals(s),
    queryFn: () => apiFetch<ApprovalRequest[]>(`/approvals?status=${s}&limit=50`),
  })
  const list = useQuery(byStatus(status))
  const pending = useQuery(byStatus('pending')) // for the count on the first tab
  // only an admin may publish a homestay; its host just sees the request waiting
  const bookingPath = user?.role === 'admin' ? '/admin/bookings?q=' : '/host/bookings?code='
  const canDecide = (a: ApprovalRequest) => a.type !== 'homestay_publish' || user?.role === 'admin'

  const refresh = () => {
    qc.invalidateQueries({ queryKey: queryKeys.allApprovals })
    qc.invalidateQueries({ queryKey: queryKeys.allHost }) // duyệt xong thì đơn của chủ nhà cũng đổi
    qc.invalidateQueries({ queryKey: queryKeys.adminStats }) // pending badge in the admin sidebar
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

  function reject(a: ApprovalRequest) {
    if (a.type === 'homestay_publish') {
      setAsk({
        title: 'Từ chối đăng homestay',
        about: `${a.homestay?.name ?? 'Homestay'}: chủ nhà sẽ thấy lý do, sửa lại rồi gửi duyệt lần nữa.`,
        confirm: 'Từ chối',
        reasons: ['Thiếu ảnh phòng', 'Chưa có phòng nào', 'Mô tả quá sơ sài', 'Địa chỉ không rõ'],
        onConfirm: (reason) => decide.mutate({ id: a.id, action: 'reject', reason }),
      })
      return
    }
    const reason = askRejectReason()
    if (reason === null) return
    decide.mutate({ id: a.id, action: 'reject', reason })
  }

  function approve(a: ApprovalRequest) {
    if (window.confirm(approveQuestion(a))) decide.mutate({ id: a.id, action: 'approve' })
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
          <ApprovalRow key={a.id} request={a} bookingPath={bookingPath} canDecide={canDecide(a)} busy={decide.isPending} onApprove={() => approve(a)} onReject={() => reject(a)} />
        ))}
      </div>
      {ask && <ReasonDialog request={ask} onClose={() => setAsk(null)} />}
    </div>
  )
}
