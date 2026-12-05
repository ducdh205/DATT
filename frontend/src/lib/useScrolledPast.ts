import { useEffect, useState } from 'react'

/** True once the window has scrolled past `px`. While not `enabled` it does not listen and returns true. */
export function useScrolledPast(px: number, enabled: boolean): boolean {
  const [past, setPast] = useState(() => !enabled || window.scrollY > px)

  useEffect(() => {
    if (!enabled) return
    const update = () => setPast(window.scrollY > px)
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [px, enabled])

  return !enabled || past
}
