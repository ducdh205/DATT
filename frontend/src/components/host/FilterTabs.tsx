import { cx } from '../../lib/cx'

/** A row of big pill buttons for a status filter: every choice visible, one tap. Scrolls sideways on phones. */
export default function FilterTabs<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            'shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition-colors',
            o.value === value ? 'border-navy-900 bg-navy-900 text-white' : 'border-silver-200 bg-white text-navy-900 hover:bg-mist-100',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
