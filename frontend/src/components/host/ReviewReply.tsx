import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { apiFetch, errorMessage } from '../../lib/api'
import { queryKeys } from '../../lib/queryKeys'
import type { HostReview } from '../../lib/types'
import { Alert, Button, Textarea } from '../ui'

/** Câu trả lời của chủ nhà dưới một đánh giá: xem, viết mới hoặc sửa. */
export default function ReviewReply({ review }: { review: HostReview }) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<string | null>(null) // null: không mở ô viết
  const save = useMutation({
    mutationFn: (reply: string) => apiFetch<HostReview>(`/reviews/${review.id}/reply`, { method: 'PUT', json: { reply } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.allAdminList('/host/reviews') })
      setDraft(null)
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate(draft!.trim())
  }

  if (draft === null) {
    return (
      <div className="space-y-2">
        {review.hostReply && (
          <p className="whitespace-pre-line rounded-xl bg-canvas p-3 [overflow-wrap:anywhere]">
            <span className="font-semibold text-navy-900">Bạn trả lời: </span>
            {review.hostReply}
          </p>
        )}
        <button type="button" onClick={() => setDraft(review.hostReply ?? '')} className="font-semibold text-ocean-500 hover:underline">
          {review.hostReply ? 'Sửa câu trả lời' : 'Trả lời'}
        </button>
      </div>
    )
  }
  return (
    <form onSubmit={submit} className="space-y-2">
      <Textarea autoFocus rows={3} maxLength={1000} aria-label={`Trả lời ${review.guestName}`} value={draft} onChange={(e) => setDraft(e.target.value)} />
      <p className="text-xs text-muted">Mọi người đều đọc được ở trang homestay.</p>
      {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" disabled={!draft.trim() || save.isPending}>
          {save.isPending ? 'Đang gửi…' : 'Gửi trả lời'}
        </Button>
        <Button type="button" variant="secondary" onClick={() => setDraft(null)}>
          Hủy
        </Button>
      </div>
    </form>
  )
}
