import { ROOM_TYPE_LABELS, roomTypeLabel } from '../../lib/format'
import type { Homestay } from '../../lib/types'
import { Input, Select } from '../ui'

const SORTS = [
  { value: 'name-asc', label: 'Tên A → Z' },
  { value: 'price-asc', label: 'Giá thấp → cao' },
  { value: 'price-desc', label: 'Giá cao → thấp' },
  { value: 'capacity-desc', label: 'Sức chứa' },
  { value: 'createdAt-desc', label: 'Mới thêm' },
]

type Props = {
  search: string
  onSearch: (text: string) => void
  homestays: Homestay[]
  params: URLSearchParams
  setParam: (name: string, value: string) => void
}

/** Ô tìm tên và ba ô chọn: homestay, loại phòng, cách sắp xếp. */
export default function RoomFilters({ search, onSearch, homestays, params, setParam }: Props) {
  return (
    <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Input
        type="search"
        aria-label="Tìm phòng"
        placeholder="Tìm theo tên phòng"
        value={search}
        onChange={(e) => onSearch(e.target.value)}
        className="col-span-2 lg:col-span-1"
      />
      <Select aria-label="Homestay" value={params.get('homestayId') ?? ''} onChange={(e) => setParam('homestayId', e.target.value)} className="col-span-2 lg:col-span-1">
        <option value="">Tất cả homestay</option>
        {homestays.map((homestay) => (
          <option key={homestay.id} value={homestay.id}>
            {homestay.name}
          </option>
        ))}
      </Select>
      <Select aria-label="Loại phòng" value={params.get('roomType') ?? ''} onChange={(e) => setParam('roomType', e.target.value)}>
        <option value="">Mọi loại phòng</option>
        {Object.keys(ROOM_TYPE_LABELS).map((type) => (
          <option key={type} value={type}>
            {roomTypeLabel(type)}
          </option>
        ))}
      </Select>
      <Select aria-label="Sắp xếp" value={params.get('sort') ?? 'name-asc'} onChange={(e) => setParam('sort', e.target.value)}>
        {SORTS.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </Select>
    </div>
  )
}
