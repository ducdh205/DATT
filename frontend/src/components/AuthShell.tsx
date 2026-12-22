import type { ReactNode } from 'react'
import DucAvatar from '../chat/DucAvatar'
import { HERO_IMAGE } from '../lib/destinations'

/** Login/register frame: a photo with a greeting on the left (hidden on phones), the form on the right. */
export default function AuthShell({ title, greeting = 'Chào mừng bạn trở lại hành trình', children }: { title: string; greeting?: string; children: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-5xl overflow-hidden rounded-3xl border border-line bg-white shadow-[0_20px_60px_-30px_rgba(11,42,91,0.35)] md:grid-cols-2">
      <div className="relative hidden min-h-[560px] md:block">
        <img src={HERO_IMAGE} alt="" aria-hidden className="absolute inset-0 size-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-900/90 via-navy-900/40 to-navy-900/10" />
        <div className="absolute inset-x-8 bottom-8 space-y-3 text-white">
          <DucAvatar decorative size={56} />
          <p className="font-display text-3xl font-bold leading-tight">{greeting}</p>
          <p className="text-sm text-mist-100/90">Đức luôn sẵn sàng tìm chỗ ở ưng ý, từ Hà Giang đến Phú Quốc.</p>
        </div>
      </div>
      <div className="flex flex-col justify-center p-8 sm:p-10">
        <h1 className="mb-6 font-display text-3xl font-bold text-navy-900">{title}</h1>
        {children}
      </div>
    </div>
  )
}
