import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AdminTable, Pager } from '../../components/admin/shared'
import { useAdminList } from '../../components/admin/useAdmin'
import { Badge, Button, PageTitle, Select } from '../../components/ui'
import { formatDateTime } from '../../lib/format'
import type { ChatLog } from '../../lib/types'

const INTENTS: Record<string, { label: string; tone: 'slate' | 'sky' | 'emerald' | 'amber' | 'rose' }> = {
  knowledge: { label: 'Hỏi đáp', tone: 'sky' },
  action: { label: 'Thao tác', tone: 'emerald' },
  chitchat: { label: 'Trò chuyện', tone: 'slate' },
  out_of_scope: { label: 'Ngoài phạm vi', tone: 'amber' },
  unknown: { label: 'Không rõ', tone: 'rose' },
}
const FEEDBACK_ICON: Record<string, string> = { '1': '👍', '-1': '👎' }

export default function ChatLogsPage() {
  const [params] = useSearchParams() // the overview links here with ?feedback=-1
  const [feedback, setFeedback] = useState(params.get('feedback') ?? '')
  const [intent, setIntent] = useState('')
  const [open, setOpen] = useState<ChatLog | null>(null)
  const { list, page, setPage, filter } = useAdminList<ChatLog>('chat-logs', { feedback, intent })

  return (
    <div>
      <PageTitle>Chat AI</PageTitle>
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Select aria-label="Phản hồi" value={feedback} onChange={(e) => filter(setFeedback)(e.target.value)}>
          <option value="">Mọi phản hồi</option>
          <option value="1">👍 Hài lòng</option>
          <option value="-1">👎 Không hài lòng</option>
        </Select>
        <Select aria-label="Loại câu hỏi" value={intent} onChange={(e) => filter(setIntent)(e.target.value)}>
          <option value="">Mọi loại câu hỏi</option>
          {Object.entries(INTENTS).map(([v, i]) => (
            <option key={v} value={v}>
              {i.label}
            </option>
          ))}
        </Select>
      </div>
      <AdminTable list={list} empty="Không có log nào." headers={['Thời gian', 'Loại', 'Câu hỏi', 'Trả lời', 'Độ trễ', '']}>
        {(logs) =>
          logs.map((l) => {
            const it = INTENTS[l.intent] ?? { label: l.intent, tone: 'slate' as const }
            return (
              <tr key={l.id} onClick={() => setOpen(l)} className={`cursor-pointer hover:bg-mist-100/50 ${l.feedback === -1 ? 'bg-rose-50/60' : ''}`}>
                <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-muted">{formatDateTime(l.createdAt)}</td>
                <td className="whitespace-nowrap px-3 py-2.5">
                  <Badge tone={it.tone}>{it.label}</Badge>
                </td>
                <td className="min-w-48 max-w-xs px-3 py-2.5">
                  <p className="line-clamp-2">{l.userMessage}</p>
                </td>
                <td className="min-w-64 max-w-md px-3 py-2.5 text-muted">
                  <p className="line-clamp-2">{l.answer || (l.toolsCalled?.length ? `(gọi ${l.toolsCalled.join(', ')})` : '—')}</p>
                </td>
                <td className={`whitespace-nowrap px-3 py-2.5 text-right tabular-nums ${l.latencyMs > 15000 ? 'font-semibold text-rose-700' : ''}`}>
                  {l.cached && <span title="Trả lời từ cache">⚡ </span>}
                  {(l.latencyMs / 1000).toFixed(1)}s
                </td>
                <td className="px-3 py-2.5 text-center">{FEEDBACK_ICON[String(l.feedback)] ?? ''}</td>
              </tr>
            )
          })
        }
      </AdminTable>
      <Pager meta={list.data?.meta} page={page} onPage={setPage} />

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
          <dt className="text-muted">Thời gian</dt>
          <dd>{formatDateTime(log.createdAt)}</dd>
          <dt className="text-muted">Thread</dt>
          <dd className="font-mono text-xs">{log.threadId}</dd>
          <dt className="text-muted">Người dùng</dt>
          <dd>
            {log.role}
            {log.userId ? ` #${log.userId}` : ''}
          </dd>
          <dt className="text-muted">Loại</dt>
          <dd>{INTENTS[log.intent]?.label ?? log.intent}</dd>
          <dt className="text-muted">Tool</dt>
          <dd>{log.toolsCalled?.join(', ') || '—'}</dd>
          <dt className="text-muted">Độ trễ</dt>
          <dd>
            {log.latencyMs} ms{log.firstTokenMs != null ? ` (token đầu ${log.firstTokenMs} ms)` : ''}
          </dd>
          <dt className="text-muted">Token</dt>
          <dd>
            vào {log.tokensIn ?? '—'} / ra {log.tokensOut ?? '—'}
          </dd>
          <dt className="text-muted">Cache</dt>
          <dd>{log.cached ? 'có' : 'không'}</dd>
        </dl>
        <h3 className="mt-4 text-sm font-medium text-ink">Câu hỏi</h3>
        <p className="whitespace-pre-wrap rounded bg-canvas p-2 text-sm">{log.userMessage}</p>
        <h3 className="mt-3 text-sm font-medium text-ink">Câu trả lời</h3>
        <p className="whitespace-pre-wrap rounded bg-canvas p-2 text-sm">{log.answer || <span className="text-faint">(trống)</span>}</p>
      </div>
    </div>
  )
}
