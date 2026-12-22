import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '../../lib/api'
import { cx } from '../../lib/cx'
import { formatDateTime } from '../../lib/format'
import { queryKeys } from '../../lib/queryKeys'
import type { ChatLog } from '../../lib/types'
import { QueryStatus } from '../ui'

/** Server chỉ cho tối đa 50 dòng mỗi trang; cuộc trò chuyện dài hơn thì xem 50 câu gần nhất. */
const MAX_TURNS = 50

/** Cả cuộc trò chuyện chứa một câu hỏi, câu cũ ở trên. Câu đang xem (`currentId`) được tô nền. */
export default function ChatThread({ threadId, currentId }: { threadId: string; currentId: number }) {
  const query = new URLSearchParams({ threadId, limit: String(MAX_TURNS) }).toString()
  const thread = useQuery({
    queryKey: queryKeys.adminList('/admin/chat-logs', query),
    queryFn: () => apiFetch<ChatLog[]>(`/admin/chat-logs?${query}`),
  })
  const turns = [...(thread.data?.data ?? [])].reverse() // server trả câu mới nhất trước
  const total = thread.data?.meta?.total ?? 0

  return (
    <div className="mt-3 space-y-2">
      <QueryStatus query={thread} />
      {total > MAX_TURNS && <p className="text-sm text-muted">{`Hiện ${MAX_TURNS} câu gần nhất trong ${total} câu.`}</p>}
      <ol aria-label="Cả cuộc trò chuyện" className="space-y-2">
        {turns.map((turn) => (
          <li
            key={turn.id}
            aria-current={turn.id === currentId ? 'true' : undefined}
            className={cx('space-y-1.5 rounded-xl border p-3 text-sm', turn.id === currentId ? 'border-ocean-500 bg-mist-100/60' : 'border-line')}
          >
            <p className="text-xs text-muted">{formatDateTime(turn.createdAt)}</p>
            <p className="whitespace-pre-wrap font-medium text-navy-900 [overflow-wrap:anywhere]">{turn.userMessage}</p>
            <p className="whitespace-pre-wrap text-ink [overflow-wrap:anywhere]">{turn.answer || '(trống)'}</p>
          </li>
        ))}
      </ol>
    </div>
  )
}
