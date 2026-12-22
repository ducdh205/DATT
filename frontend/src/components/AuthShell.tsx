import { Eye, EyeOff } from 'lucide-react'
import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import DucAvatar from '../chat/DucAvatar'
import { cx } from '../lib/cx'
import { HERO_IMAGE } from '../lib/destinations'
import { homeFor, isWorkArea } from '../lib/routes'
import type { Role } from '../lib/types'
import { Field, Input } from './ui'

/** Where to go once logged in: back to `next` when this role can use it, otherwise the role's own home. */
function destination(role: Role, next: string | null): string {
  if (!next) return homeFor(role)
  const allowed = role === 'guest' ? !isWorkArea(next) : next.startsWith(homeFor(role))
  return allowed ? next : homeFor(role)
}

/**
 * Login/register frame: a photo with a greeting on the left (hidden on phones), the form on the right.
 * Also sends anyone who is logged in (just now, or already) to where they were heading (`?next=`).
 */
export default function AuthShell({ title, greeting = 'Chào mừng bạn trở lại hành trình', other, children }: {
  title: string
  greeting?: string
  /** Link to the other form (login ↔ register); it keeps `next`. */
  other: { question: string; label: string; to: string }
  children: ReactNode
}) {
  const { user, ready } = useAuth()
  const rawNext = useSearchParams()[0].get('next')
  // Only paths inside the app, so a crafted link cannot send the user to another site.
  const next = rawNext && /^\/(?![/\\])/.test(rawNext) ? rawNext : null

  if (user) return <Navigate to={destination(user.role, next)} state={{ fromLogin: true }} replace />
  if (!ready) return <p className="p-8 text-center text-muted">Đang tải...</p>
  return (
    <div className="mx-auto grid max-w-5xl overflow-hidden rounded-3xl border border-line bg-white shadow-[0_20px_60px_-30px_rgba(11,42,91,0.35)] md:grid-cols-2">
      <div className="relative hidden min-h-[560px] md:block">
        <img src={HERO_IMAGE} alt="" aria-hidden className="absolute inset-0 size-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-900/90 via-navy-900/40 to-navy-900/10" />
        <div className="absolute inset-x-8 bottom-8 space-y-3 text-white">
          <DucAvatar decorative size={56} />
          <p className="text-balance font-display text-3xl font-bold leading-tight">{greeting}</p>
          <p className="text-sm text-mist-100/90">Đức luôn sẵn sàng tìm chỗ ở ưng ý, từ Hà Giang đến Phú Quốc.</p>
        </div>
      </div>
      <div className="flex flex-col justify-center p-6 sm:p-10">
        <h1 className="font-display text-3xl font-bold text-navy-900">{title}</h1>
        {next && <p className="mt-1 text-sm text-muted">Xong bạn sẽ quay lại đúng trang vừa xem.</p>}
        <div className="mt-6">{children}</div>
        <p className="mt-6 text-sm text-muted">
          {other.question}{' '}
          <Link to={next ? `${other.to}?next=${encodeURIComponent(next)}` : other.to} className="inline-block py-1 font-semibold text-ocean-500 hover:underline">
            {other.label}
          </Link>
        </p>
      </div>
    </div>
  )
}

/** After a failed submit: put the cursor in the first wrong field, once the errors are on screen. */
export function focusFirstError(form: HTMLFormElement) {
  requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid=true]')?.focus())
}

/** A labelled input with its problem written underneath; a password gets a show / hide button. */
export function AuthField({ label, hint, error, type, ...input }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string }) {
  const [visible, setVisible] = useState(false)
  const noteId = useId()
  const note = error ?? hint
  const isPassword = type === 'password'
  const EyeIcon = visible ? EyeOff : Eye
  return (
    <div>
      <Field label={label}>
        <span className="relative block">
          <Input
            {...input}
            type={isPassword && visible ? 'text' : type}
            aria-invalid={error ? true : undefined}
            aria-describedby={note ? noteId : undefined}
            className={cx('h-11 aria-invalid:border-rose-500', isPassword && 'pr-12')}
          />
          {isPassword && (
            <button
              type="button"
              aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              onClick={() => setVisible((v) => !v)}
              className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted hover:text-navy-900"
            >
              <EyeIcon aria-hidden className="size-5" strokeWidth={1.8} />
            </button>
          )}
        </span>
      </Field>
      {note && (
        <p id={noteId} className={cx('mt-1 text-sm', error ? 'text-rose-700' : 'text-muted')}>
          {note}
        </p>
      )}
    </div>
  )
}
