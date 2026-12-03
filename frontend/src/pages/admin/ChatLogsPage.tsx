import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Badge, Button, Card, PageTitle, QueryStatus, Select } from '../../components/ui'
import { apiFetch } from '../../lib/api'
import { formatDateTime } from '../../lib/format'
import type { ChatLog } from '../../lib/types'

const INTENTS = ['knowledge', 'action', 'chitchat', 'out_of_scope', 'unknown']
const LIMIT = 50
const FEEDBACK_ICON: Record<string, string> = { '1': '👍', '-1': '👎' }

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s)

export default function ChatLogsPage() {
  const [feedback, setFeedback] = useState('')
  const [intent, setIntent] = useState('')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<ChatLog | null>(null)

  const qs = new URLSearchParams({ page: String(page), limit: String(LIMIT) })
  if (feedback) qs.set('feedback', feedback)
  if (intent) qs.set('intent', intent)
  const logs = useQuery({ queryKey: ['admin', 'chat-logs', qs.toString()], queryFn: () => apiFetch<ChatLog[]>(`/admin/chat-logs?${qs}`) })
  const total = logs.data?.meta?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / LIMIT))

  /** A new filter changes the result set, so jump back to page 1. */
  function changeFilter(setFilter: (value: string) => void, value: string) {
    setFilter(value)
    setPage(1)
  }

  return (
    <div>
      <PageTitle
        actions={
          <div className="flex gap-2">
            <label className="flex items-center gap-2 text-sm text-slate-600">
              Phản hồi
              <Select
                aria-label="Phản hồi"
                value={feedback}
                onChange={(e) => changeFilter(setFeedback, e.target.value)}
                className="w-28"
              >
                <option value="">Tất cả</option>
                <option value="1">👍</option>
                <option value="-1">👎</option>
              </Select>
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-600">
              Intent
              <Select
                aria-label="Intent"
                value={intent}
                onChange={(e) => changeFilter(setIntent, e.target.value)}
                className="w-36"
              >
                <option value="">Tất cả</option>
                {INTENTS.map((i) => (
                  <option key={i}>{i}</option>
                ))}
              </Select>
            </label>
          </div>
        }
      >
        Log hội thoại
      </PageTitle>
      <QueryStatus query={logs} />
      {logs.data && (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Thời gian</th>
                <th className="px-3 py-2">Intent</th>
                <th className="px-3 py-2">Câu hỏi</th>
                <th className="px-3 py-2">Câu trả lời</th>
                <th className="px-3 py-2">Tool</th>
                <th className="px-3 py-2 text-right">Độ trễ</th>
                <th className="px-3 py-2">Cache</th>
                <th className="px-3 py-2">Phản hồi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.data.data.map((l) => (
                <tr key={l.id} onClick={() => setOpen(l)} className="cursor-pointer align-top hover:bg-slate-50">
                  <td className="whitespace-nowrap px-3 py-2 text-slate-500">{formatDateTime(l.createdAt)}</td>
                  <td className="px-3 py-2">
                    <Badge>{l.intent}</Badge>
                  </td>
                  <td className="max-w-xs px-3 py-2">{clip(l.userMessage, 80)}</td>
                  <td className="max-w-sm px-3 py-2 text-slate-600">{clip(l.answer, 100)}</td>
                  <td className="px-3 py-2 text-xs text-slate-500">{l.toolsCalled?.join(', ')}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">{(l.latencyMs / 1000).toFixed(1)}s</td>
                  <td className="px-3 py-2">{l.cached ? '✓' : ''}</td>
                  <td className="px-3 py-2">{FEEDBACK_ICON[String(l.feedback)] ?? ''}</td>
                </tr>
              ))}
              {logs.data.data.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-slate-500">
                    Không có log nào.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      )}
      {pages > 1 && (
        <div className="mt-3 flex items-center justify-end gap-2 text-sm">
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Trước
          </Button>
          <span>
            {page}/{pages}
          </span>
          <Button variant="secondary" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
            Sau
          </Button>
        </div>
      )}

      {open && <ChatLogDetail log={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

/** Pop-up with every field of one log; clicking the dark backdrop closes it. */
function ChatLogDetail({ log, onClose }: { log: ChatLog; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={onClose}>
      <div role="dialog" aria-label="Chi tiết log" className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Log #{log.id}</h2>
          <Button variant="ghost" onClick={onClose}>
            Đóng
          </Button>
        </div>
        <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-slate-500">Thời gian</dt>
          <dd>{formatDateTime(log.createdAt)}</dd>
          <dt className="text-slate-500">Thread</dt>
          <dd className="font-mono text-xs">{log.threadId}</dd>
          <dt className="text-slate-500">Người dùng</dt>
          <dd>
            {log.role}
            {log.userId ? ` #${log.userId}` : ''}
          </dd>
          <dt className="text-slate-500">Intent</dt>
          <dd>{log.intent}</dd>
          <dt className="text-slate-500">Tool</dt>
          <dd>{log.toolsCalled?.join(', ') || '—'}</dd>
          <dt className="text-slate-500">Độ trễ</dt>
          <dd>
            {log.latencyMs} ms{log.firstTokenMs != null ? ` (token đầu ${log.firstTokenMs} ms)` : ''}
          </dd>
          <dt className="text-slate-500">Token</dt>
          <dd>
            vào {log.tokensIn ?? '—'} / ra {log.tokensOut ?? '—'}
          </dd>
          <dt className="text-slate-500">Cache</dt>
          <dd>{log.cached ? 'có' : 'không'}</dd>
        </dl>
        <h3 className="mt-4 text-sm font-medium text-slate-700">Câu hỏi</h3>
        <p className="whitespace-pre-wrap rounded bg-slate-50 p-2 text-sm">{log.userMessage}</p>
        <h3 className="mt-3 text-sm font-medium text-slate-700">Câu trả lời</h3>
        <p className="whitespace-pre-wrap rounded bg-slate-50 p-2 text-sm">{log.answer}</p>
      </div>
    </div>
  )
}
