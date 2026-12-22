import { X } from 'lucide-react'
import type { ActiveFilter } from './listActiveFilters'

type Props = { items: ActiveFilter[]; showClearAll: boolean; onClear: (filter: ActiveFilter) => void; onClearAll: () => void }

/** Các bộ lọc đang bật, bấm vào để bỏ từng cái. */
export default function ActiveFilters({ items, showClearAll, onClear, onClearAll }: Props) {
  return (
    <>
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          aria-label={`Bỏ lọc ${item.label}`}
          onClick={() => onClear(item)}
          className="inline-flex items-center gap-1 rounded-full border border-silver-200 bg-white py-0.5 pr-1.5 pl-2.5 font-medium text-navy-900 hover:border-navy-900"
        >
          {item.label}
          <X aria-hidden className="size-3.5 text-muted" strokeWidth={2} />
        </button>
      ))}
      {showClearAll && (
        <button type="button" onClick={onClearAll} className="px-1 font-semibold text-ocean-500 hover:underline">
          Xoá lọc
        </button>
      )}
    </>
  )
}
