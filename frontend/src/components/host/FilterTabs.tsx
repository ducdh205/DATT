import { cx } from '../../lib/cx'

function countColors(selected: boolean, alert?: boolean): string {
  if (selected) return 'bg-white/20'
  return alert ? 'bg-amber-100 text-amber-800' : 'bg-mist-100 text-muted'
}

/** A row of big pill buttons for a status filter: every choice visible, one tap. Scrolls sideways on phones. */
export default function FilterTabs<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  /** `count` shows next to the label; `alert` paints a non-zero count amber (something is waiting). */
  options: { value: T; label: string; count?: number; alert?: boolean }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1">
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={cx(
              'inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-colors',
              on ? 'border-navy-900 bg-navy-900 text-white' : 'border-silver-200 bg-white text-navy-900 hover:bg-mist-100',
            )}
          >
            {o.label}{' '}
            {!!o.count && (
              <span className={cx('rounded-full px-1.5 text-xs leading-5', countColors(on, o.alert))}>
                {o.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
