import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { errorMessage } from '../lib/api'
import { cx } from '../lib/cx'

export function Button({ variant = 'primary', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' | 'ghost' }) {
  const styles = {
    primary: 'bg-teal-700 text-white hover:bg-teal-800 disabled:bg-teal-300',
    secondary: 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 disabled:text-slate-400',
    danger: 'bg-rose-600 text-white hover:bg-rose-700 disabled:bg-rose-300',
    ghost: 'text-slate-700 hover:bg-slate-100',
  }[variant]
  return <button className={cx('rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed', styles, className)} {...p} />
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  )
}

const inputCls = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20'

export function Input({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cx(inputCls, className)} {...p} />
}

export function Select({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cx(inputCls, className)} {...p} />
}

export function Textarea({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx(inputCls, className)} {...p} />
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-xl border border-slate-200 bg-white p-4 shadow-sm', className)}>{children}</div>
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
      {query.isLoading && <p className="text-slate-500">Đang tải...</p>}
      {query.isError && <Alert>{errorMessage(query.error)}</Alert>}
    </>
  )
}

export function Badge({ children, tone = 'slate' }: { children: ReactNode; tone?: 'slate' | 'amber' | 'emerald' | 'rose' | 'sky' }) {
  const styles = {
    slate: 'bg-slate-100 text-slate-700',
    amber: 'bg-amber-100 text-amber-800',
    emerald: 'bg-emerald-100 text-emerald-800',
    rose: 'bg-rose-100 text-rose-800',
    sky: 'bg-sky-100 text-sky-800',
  }[tone]
  return <span className={cx('inline-block rounded-full px-2 py-0.5 text-xs font-medium', styles)}>{children}</span>
}

export function PageTitle({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold text-slate-900">{children}</h1>
      {actions}
    </div>
  )
}
