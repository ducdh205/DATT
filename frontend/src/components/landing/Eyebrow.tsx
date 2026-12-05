import type { ReactNode } from 'react'
import { cx } from '../../lib/cx'

/** Small uppercase label above a section heading, with thin silver rules (one side when left-aligned). */
export default function Eyebrow({ children, light = false, align = 'center' }: { children: ReactNode; light?: boolean; align?: 'center' | 'left' }) {
  const rule = cx('h-px w-9 shrink-0', light ? 'bg-white/50' : 'bg-silver-200')
  return (
    <p
      className={cx(
        'flex items-center gap-3.5 text-xs font-semibold uppercase tracking-[0.3em]',
        align === 'center' && 'justify-center',
        light ? 'text-white/85' : 'text-ocean-500',
      )}
    >
      <span aria-hidden className={rule} />
      {children}
      {align === 'center' && <span aria-hidden className={rule} />}
    </p>
  )
}
