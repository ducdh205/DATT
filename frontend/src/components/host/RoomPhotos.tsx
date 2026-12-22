import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Star, Trash2, Upload } from 'lucide-react'
import { useState, type ChangeEvent } from 'react'
import { apiFetch, errorMessage } from '../../lib/api'
import { cx } from '../../lib/cx'
import { queryKeys } from '../../lib/queryKeys'
import type { RoomImage } from '../../lib/types'
import { Alert, Badge } from '../ui'

const MAX_PHOTOS = 20
const MAX_BYTES = 5 * 1024 * 1024

/** Move the item at `from` to position `to`, keeping the others in order. */
function moved<T>(list: T[], from: number, to: number): T[] {
  const next = [...list]
  const [x] = next.splice(from, 1)
  next.splice(to, 0, x)
  return next
}

const iconBtn = 'rounded-lg bg-white/90 p-1.5 text-navy-900 shadow-sm hover:bg-white disabled:opacity-40'

/** A room's photos: upload (jpg/png/webp ≤ 5 MB, up to 20), reorder by drag or arrows, first = cover, delete. */
export default function RoomPhotos({ roomId, images }: { roomId: number; images: RoomImage[] }) {
  const qc = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const [dragFrom, setDragFrom] = useState<number | null>(null)
  const done = {
    onSuccess: () => {
      setError(null)
      qc.invalidateQueries({ queryKey: queryKeys.allHost })
    },
    onError: (e: unknown) => setError(errorMessage(e)),
  }

  const upload = useMutation({
    mutationFn: (files: File[]) => {
      const form = new FormData()
      for (const f of files) form.append('files', f)
      return apiFetch<RoomImage[]>(`/rooms/${roomId}/images`, { method: 'POST', body: form })
    },
    ...done,
  })
  const reorder = useMutation({
    mutationFn: (ids: number[]) => apiFetch<RoomImage[]>(`/rooms/${roomId}/images/order`, { method: 'PUT', json: { imageIds: ids } }),
    ...done,
  })
  const remove = useMutation({
    mutationFn: (id: number) => apiFetch<RoomImage[]>(`/rooms/${roomId}/images/${id}`, { method: 'DELETE' }),
    ...done,
  })
  const busy = upload.isPending || reorder.isPending || remove.isPending
  const move = (from: number, to: number) => reorder.mutate(moved(images, from, to).map((i) => i.id))

  function pick(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])]
    e.target.value = ''
    if (files.length === 0) return
    const big = files.find((f) => f.size > MAX_BYTES)
    if (big) return setError(`Ảnh ${big.name} lớn hơn 5 MB`)
    if (images.length + files.length > MAX_PHOTOS) return setError(`Mỗi phòng tối đa ${MAX_PHOTOS} ảnh`)
    upload.mutate(files)
  }

  const full = images.length >= MAX_PHOTOS
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-navy-900">
          Ảnh <span className="text-sm font-normal text-muted">{images.length}/{MAX_PHOTOS} ảnh</span>
        </h2>
        <label
          className={cx(
            'inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-silver-200 bg-white px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-mist-100',
            (full || busy) && 'cursor-not-allowed opacity-50',
          )}
        >
          <Upload aria-hidden className="size-4" />
          {upload.isPending ? 'Đang tải...' : 'Tải ảnh lên'}
          <input type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={full || busy} onChange={pick} />
        </label>
      </div>
      <p className="text-xs text-muted">JPG, PNG hoặc WebP, tối đa 5 MB mỗi ảnh. Kéo thả hoặc dùng mũi tên để đổi thứ tự; ảnh đầu tiên là ảnh bìa.</p>
      {error && <Alert>{error}</Alert>}
      {images.length === 0 ? (
        <p className="text-sm text-muted">Phòng chưa có ảnh.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2">
          {images.map((img, i) => (
            <li
              key={img.id}
              draggable={!busy}
              onDragStart={() => setDragFrom(i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragFrom !== null && dragFrom !== i) move(dragFrom, i)
                setDragFrom(null)
              }}
              className={cx('group relative overflow-hidden rounded-xl border border-line', dragFrom === i && 'opacity-50')}
            >
              <img src={img.url} alt={`Ảnh ${i + 1}`} className="aspect-[4/3] w-full object-cover" />
              {i === 0 && (
                <span className="absolute left-2 top-2">
                  <Badge tone="sky">Ảnh bìa</Badge>
                </span>
              )}
              <div className="absolute inset-x-2 bottom-2 flex justify-between gap-1">
                <div className="flex gap-1">
                  <button type="button" aria-label="Dời sang trái" className={iconBtn} disabled={busy || i === 0} onClick={() => move(i, i - 1)}>
                    <ArrowLeft aria-hidden className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Dời sang phải"
                    className={iconBtn}
                    disabled={busy || i === images.length - 1}
                    onClick={() => move(i, i + 1)}
                  >
                    <ArrowRight aria-hidden className="size-4" />
                  </button>
                  {i > 0 && (
                    <button type="button" aria-label="Đặt làm ảnh bìa" className={iconBtn} disabled={busy} onClick={() => move(i, 0)}>
                      <Star aria-hidden className="size-4" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Xóa ảnh"
                  className={cx(iconBtn, 'text-rose-700')}
                  disabled={busy}
                  onClick={() => window.confirm('Xóa ảnh này?') && remove.mutate(img.id)}
                >
                  <Trash2 aria-hidden className="size-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
