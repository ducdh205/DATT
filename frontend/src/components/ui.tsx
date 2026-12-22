import { CalendarDays } from 'lucide-react'
import { useState, type ButtonHTMLAttributes, type ChangeEvent, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { errorMessage } from '../lib/api'
import { cx } from '../lib/cx'
import { formatDate } from '../lib/format'

export function Button({ variant = 'primary', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' | 'ghost' }) {
  const styles = {
    primary: 'bg-navy-900 text-white shadow-sm hover:bg-navy-700 disabled:bg-mist-300',
    secondary: 'border border-silver-200 bg-white text-navy-900 hover:bg-mist-100 disabled:text-faint',
    danger: 'bg-rose-600 text-white hover:bg-rose-700 disabled:bg-rose-300',
    ghost: 'text-navy-900 hover:bg-mist-100 disabled:text-faint',
  }[variant]
  return <button className={cx('inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed', styles, className)} {...p} />
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  )
}

// 16px on phones: iOS zooms the page into any smaller field.
const inputCls = 'w-full rounded-xl border border-silver-200 bg-white px-3 py-2 text-base sm:text-sm text-ink placeholder:text-faint focus:border-ocean-500 focus:outline-none focus:ring-2 focus:ring-ocean-500/20'

export function Input({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cx(inputCls, className)} {...p} />
}

/**
 * Native date picker that always reads dd/mm/yyyy: the browser would otherwise use its own language's order.
 * The real input sits invisibly on top, so clicks, keyboard, labels and validation keep working.
 */
export function DateInput({ value, className, bare = false, onChange, ...p }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value'> & { value: string; bare?: boolean }) {
  // Gõ năm 2027 bằng bàn phím thì trình duyệt báo lần lượt 0002, 0020, 0202, 2027. Ngày đang gõ dở được giữ ở đây;
  // nếu báo ra ngoài ngay, trang sẽ trả ô về ngày cũ và người dùng không gõ tiếp được.
  const [typing, setTyping] = useState<string | null>(null)

  function change(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.value
    const yearIsTyped = next >= '1000'
    setTyping(yearIsTyped ? null : next)
    if (yearIsTyped || next === '') onChange?.(event)
  }

  return (
    <span className={cx('relative flex items-center justify-between gap-2', bare ? 'rounded focus-within:ring-2 focus-within:ring-ocean-500/40' : cx(inputCls, 'focus-within:border-ocean-500 focus-within:ring-2 focus-within:ring-ocean-500/20'), className)}>
      <span aria-hidden className={cx('truncate', !value && 'opacity-60')}>{value ? formatDate(value) : 'Chọn ngày'}</span>
      {/* Màn 320px: ô không khung chỉ vừa ngày, thêm biểu tượng thì ngày bị cắt chữ. */}
      <CalendarDays aria-hidden className={cx('size-4 shrink-0 opacity-60', bare && 'max-[359px]:hidden')} strokeWidth={1.8} />
      {/* max: a 5-digit year typed by mistake is not a date JavaScript can read. */}
      <input max="9999-12-31" {...p} type="date" value={typing ?? value} onChange={change} onBlur={() => setTyping(null)} onClick={(e) => e.currentTarget.showPicker?.()} className="absolute inset-0 size-full cursor-pointer opacity-0" />
    </span>
  )
}

export function Select({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cx(inputCls, className)} {...p} />
}

export function Textarea({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx(inputCls, className)} {...p} />
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-2xl border border-line bg-white p-4 shadow-[0_4px_20px_-8px_rgba(11,42,91,0.12)]', className)}>{children}</div>
}

export function Alert({ children, tone = 'error' }: { children: ReactNode; tone?: 'error' | 'info' | 'success' }) {
  const styles = { error: 'bg-rose-50 text-rose-800 border-rose-200', info: 'bg-sky-50 text-sky-800 border-sky-200', success: 'bg-emerald-50 text-emerald-800 border-emerald-200' }[tone]
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cx('rounded-lg border px-3 py-2 text-sm', styles)}>
      {children}
    </div>
  )
}

/** An Alert at the top of a page, with space below it. */
export function PageAlert({ children, tone }: { children: ReactNode; tone?: 'error' | 'info' | 'success' }) {
  return (
    <div className="mb-4">
      <Alert tone={tone}>{children}</Alert>
    </div>
  )
}

/** "Đang tải..." while a query loads, an error box if it failed, nothing otherwise. */
export function QueryStatus({ query }: { query: { isLoading: boolean; isError: boolean; error: unknown } }) {
  return (
    <>
      {query.isLoading && <p className="text-muted">Đang tải...</p>}
      {query.isError && <Alert>{errorMessage(query.error)}</Alert>}
    </>
  )
}

export function Badge({ children, tone = 'slate', className }: { children: ReactNode; tone?: 'slate' | 'amber' | 'emerald' | 'rose' | 'sky' | 'navy'; className?: string }) {
  const styles = {
    slate: 'bg-mist-100 text-navy-900',
    amber: 'bg-amber-100 text-amber-800',
    emerald: 'bg-emerald-100 text-emerald-800',
    rose: 'bg-rose-100 text-rose-800',
    sky: 'bg-sky-100 text-sky-800',
    navy: 'bg-navy-900 text-white',
  }[tone]
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium', styles, className)}>{children}</span>
}

export function PageTitle({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="font-display text-3xl font-bold text-navy-900">{children}</h1>
      {actions}
    </div>
  )
}
