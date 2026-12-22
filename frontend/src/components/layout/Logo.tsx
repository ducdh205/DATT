import { cx } from '../../lib/cx'

/** `light`: chữ trắng, dùng trên nền tối. */
export default function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className={cx('font-display text-xl tracking-tight', light ? 'text-white' : 'text-navy-900')}>
      HS<span className={light ? 'text-mist-300' : 'text-ocean-500'}>T</span>
    </span>
  )
}
