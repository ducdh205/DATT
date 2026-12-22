import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '../../lib/api'
import { queryKeys } from '../../lib/queryKeys'
import type { Homestay } from '../../lib/types'
import { SearchInput } from '../admin/shared'
import { DateInput, Select } from '../ui'
import type { BookingFilter } from './searchBookings'

type Props = { filter: BookingFilter; onSearch: (text: string) => void; onChange: (changes: Partial<BookingFilter>) => void }

/** Ô tìm đơn, homestay và khoảng ngày nhận phòng. */
export default function BookingFilters({ filter, onSearch, onChange }: Props) {
  const homestays = useQuery({ queryKey: queryKeys.hostHomestays, queryFn: () => apiFetch<Homestay[]>('/host/homestays') }).data?.data ?? []
  return (
    <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_15rem_auto]">
      <SearchInput label="Tìm đơn" placeholder="Tên, số điện thoại, mã đơn, phòng" value={filter.text} onSearch={onSearch} />
      <Select aria-label="Homestay" value={filter.homestayId} onChange={(e) => onChange({ homestayId: e.target.value })}>
        <option value="">Tất cả homestay</option>
        {homestays.map((homestay) => (
          <option key={homestay.id} value={homestay.id}>
            {homestay.name}
          </option>
        ))}
      </Select>
      <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-muted sm:col-span-2 xl:col-span-1">
        <span className="whitespace-nowrap max-sm:basis-full">Nhận phòng</span>
        <DateInput className="min-w-32 flex-1" aria-label="Nhận phòng từ" value={filter.from} onChange={(e) => onChange({ from: e.target.value })} />
        <span>→</span>
        <DateInput className="min-w-32 flex-1" aria-label="đến" min={filter.from} value={filter.to} onChange={(e) => onChange({ to: e.target.value })} />
      </div>
    </div>
  )
}
