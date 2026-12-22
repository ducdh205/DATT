import { useState } from 'react'
import ChatThread from '../../components/admin/ChatThread'
import { Dialog } from '../../components/admin/Dialog'
import { AdminTable } from '../../components/admin/shared'
import { plainText } from '../../components/admin/text'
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
const seconds = (ms: number) => `${(ms / 1000).toFixed(1).replace('.', ',')}s`
const FEEDBACK_ICON: Record<string, string> = { '1': '👍', '-1': '👎' }

export default function ChatLogsPage() {
  const [open, setOpen] = useState<ChatLog | null>(null)
  const list = useAdminList<ChatLog>('/admin/chat-logs', ['feedback', 'intent'])
  const { filters, setFilters } = list

  return (
    <div>
      <PageTitle>Chat AI</PageTitle>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-[12rem_12rem]">
        <Select aria-label="Phản hồi" value={filters.feedback} onChange={(e) => setFilters({ feedback: e.target.value })}>
          <option value="">Mọi phản hồi</option>
          <option value="1">👍 Hài lòng</option>
          <option value="-1">👎 Không hài lòng</option>
        </Select>
        <Select aria-label="Loại câu hỏi" value={filters.intent} onChange={(e) => setFilters({ intent: e.target.value })}>
          <option value="">Mọi loại câu hỏi</option>
          {Object.entries(INTENTS).map(([v, i]) => (
            <option key={v} value={v}>
              {i.label}
            </option>
          ))}
        </Select>
      </div>
      <AdminTable list={list} unit="câu hỏi" empty="Không có câu hỏi nào phù hợp." headers={['Thời gian', 'Loại', 'Câu hỏi', 'Trả lời', 'Độ trễ', '']}>
        {(logs) =>
          logs.map((l) => {
            const it = INTENTS[l.intent] ?? { label: l.intent, tone: 'slate' as const }
            return (
              <tr key={l.id} onClick={() => setOpen(l)} className={`cursor-pointer hover:bg-mist-100/50 ${l.feedback === -1 ? 'bg-rose-50/60' : ''}`}>
                <td className="whitespace-nowrap tabular-nums text-muted">{formatDateTime(l.createdAt)}</td>
                <td>
                  <Badge tone={it.tone}>{it.label}</Badge>
                </td>
                <td className="max-lg:order-1 max-lg:basis-full max-lg:font-medium lg:min-w-48 lg:max-w-xs">
                  <p className="line-clamp-2">{l.userMessage}</p>
                </td>
                <td className="text-muted max-lg:order-2 max-lg:basis-full lg:min-w-64 lg:max-w-md">
                  <p className="line-clamp-2">{plainText(l.answer) || (l.toolsCalled?.length ? `(gọi ${l.toolsCalled.join(', ')})` : '—')}</p>
                </td>
                <td className={`whitespace-nowrap text-right tabular-nums max-lg:ml-auto ${l.latencyMs > 15000 ? 'font-semibold text-rose-700' : ''}`}>
                  {l.cached && <span title="Trả lời từ cache">⚡ </span>}
                  {seconds(l.latencyMs)}
                </td>
                <td className="text-center">{FEEDBACK_ICON[String(l.feedback)] ?? ''}</td>
              </tr>
            )
          })
        }
      </AdminTable>

      {open && <ChatLogDetail log={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

/** Pop-up with every field of one log, and the conversation it belongs to on demand. */
function ChatLogDetail({ log, onClose }: { log: ChatLog; onClose: () => void }) {
  const [showThread, setShowThread] = useState(false)
  return (
    <Dialog title={`Câu hỏi #${log.id}`} onClose={onClose} className="max-w-2xl">
      <h3 className="text-sm font-medium text-ink">Câu hỏi</h3>
      <p className="whitespace-pre-wrap rounded bg-canvas p-2 text-sm">{log.userMessage}</p>
      <h3 className="mt-3 text-sm font-medium text-ink">Câu trả lời</h3>
      <p className="whitespace-pre-wrap rounded bg-canvas p-2 text-sm">{log.answer || <span className="text-faint">(trống)</span>}</p>
      <dl className="mt-4 grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-muted">Thời gian</dt>
        <dd>{formatDateTime(log.createdAt)}</dd>
        <dt className="text-muted">Mã cuộc trò chuyện</dt>
        <dd className="break-all font-mono text-xs">{log.threadId}</dd>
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
          {seconds(log.latencyMs)}
          {log.firstTokenMs != null && ` (chữ đầu tiên ${seconds(log.firstTokenMs)})`}
        </dd>
        <dt className="text-muted">Token</dt>
        <dd>
          vào {log.tokensIn ?? '—'} / ra {log.tokensOut ?? '—'}
        </dd>
        <dt className="text-muted">Cache</dt>
        <dd>{log.cached ? 'có' : 'không'}</dd>
      </dl>
      <div className="mt-4 border-t border-line pt-3">
        <Button type="button" variant="secondary" aria-expanded={showThread} onClick={() => setShowThread((shown) => !shown)}>
          {showThread ? 'Thu gọn cuộc trò chuyện' : 'Xem cả cuộc trò chuyện'}
        </Button>
        {showThread && <ChatThread threadId={log.threadId} currentId={log.id} />}
      </div>
    </Dialog>
  )
}
