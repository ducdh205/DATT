import { ImageOff } from 'lucide-react'
import { useState } from 'react'
import { cx } from '../lib/cx'

/** A photo over a navy gradient. The "no photo" icon only shows when there is none or it fails, not while it loads. */
export default function SafeImage({ src, alt, className }: { src?: string | null; alt: string; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null)
  const show = src && failed !== src
  return (
    <div className={cx('relative overflow-hidden bg-gradient-to-br from-mist-300 to-navy-900', className)}>
      {show ? (
        <img key={src} src={src} alt={alt} loading="lazy" onError={() => setFailed(src)} className="absolute inset-0 size-full object-cover" />
      ) : (
        <div data-fallback className="absolute inset-0 flex items-center justify-center text-white/60">
          <ImageOff aria-hidden className="size-6" strokeWidth={1.8} />
        </div>
      )}
    </div>
  )
}
