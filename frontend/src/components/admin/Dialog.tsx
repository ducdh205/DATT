import { X } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { cx } from '../../lib/cx'
import { Button, Textarea } from '../ui'

/** Pop-up in the middle of the screen; Escape, the ✕ or a click on the dark backdrop closes it. */
export function Dialog({ title, onClose, className, children }: { title: string; onClose: () => void; className?: string; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/40 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx('max-h-[85vh] w-full overflow-y-auto rounded-2xl bg-white p-5 shadow-xl', className ?? 'max-w-md')}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold text-navy-900">{title}</h2>
          <button type="button" aria-label="Đóng" onClick={onClose} className="-m-1 rounded-lg p-1 text-muted hover:bg-mist-100 hover:text-navy-900">
            <X aria-hidden className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

/** What a ReasonDialog is about: the action, who or what it hits, and common reasons to pick with one click. */
export type ReasonRequest = { title: string; about: ReactNode; confirm: string; reasons: string[]; onConfirm: (reason: string) => void }

/** Strong admin actions (lock, hide, cancel) must say why: the confirm button stays off until there is a reason. */
export function ReasonDialog({ request, onClose }: { request: ReasonRequest; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    request.onConfirm(reason.trim())
    onClose()
  }
  return (
    <Dialog title={request.title} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3 text-sm">
        <div className="rounded-xl bg-canvas p-3 text-muted">{request.about}</div>
        <div className="flex flex-wrap gap-2">
          {request.reasons.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={reason === r}
              onClick={() => setReason(r)}
              className={cx(
                'rounded-full border px-3 py-1 text-xs font-medium',
                reason === r ? 'border-navy-900 bg-navy-900 text-white' : 'border-silver-200 text-navy-900 hover:bg-mist-100',
              )}
            >
              {r}
            </button>
          ))}
        </div>
        <Textarea autoFocus aria-label="Lý do" placeholder="Lý do (bắt buộc)" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Quay lại
          </Button>
          <Button type="submit" variant="danger" disabled={!reason.trim()}>
            {request.confirm}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
