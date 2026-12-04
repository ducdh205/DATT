import { useId } from 'react'
import { cx } from '../lib/cx'
import type { DucMood } from './mood'

const INK = '#1b2433'

/** Eyes and mouth for each mood (viewBox 0 0 120 120). */
function Face({ mood }: { mood: DucMood }) {
  const stroke = { stroke: INK, strokeWidth: 2, fill: 'none', strokeLinecap: 'round' as const }
  switch (mood) {
    case 'thinking':
      return (
        <>
          <ellipse cx="52" cy="64" rx="2.6" ry="3.2" fill={INK} />
          <ellipse cx="72" cy="64" rx="2.6" ry="3.2" fill={INK} />
          <path d="M55 78 Q61 76 66 78" {...stroke} />
          <g className="duc-dots">
            <circle cx="92" cy="30" r="3" fill="#fff" />
            <circle cx="101" cy="30" r="3" fill="#fff" />
            <circle cx="110" cy="30" r="3" fill="#fff" />
          </g>
        </>
      )
    case 'happy':
      return (
        <>
          <path d="M46 67 Q50 62 54 67 M66 67 Q70 62 74 67" {...stroke} strokeWidth={2.2} />
          <path d="M51 75 Q60 86 69 75Z" fill={INK} />
          <path d="M54 79 Q60 84 66 79" fill="#f2a196" />
        </>
      )
    case 'sorry':
      return (
        <>
          <ellipse cx="50" cy="67" rx="2.4" ry="3" fill={INK} />
          <ellipse cx="70" cy="67" rx="2.4" ry="3" fill={INK} />
          <path d="M45 60 L54 58 M66 58 L75 60" {...stroke} strokeWidth={1.8} />
          <path d="M53 79 Q60 75 67 79" {...stroke} />
        </>
      )
    default:
      return (
        <>
          <g className="duc-eyes">
            <ellipse cx="50" cy="66" rx="2.6" ry="3.2" fill={INK} />
            <ellipse cx="70" cy="66" rx="2.6" ry="3.2" fill={INK} />
            <circle cx="51" cy="65" r=".9" fill="#fff" />
            <circle cx="71" cy="65" r=".9" fill="#fff" />
          </g>
          <path d="M52 76 Q60 83 68 76" {...stroke} />
        </>
      )
  }
}

type Props = { mood?: DucMood; size?: number; animated?: boolean; decorative?: boolean; className?: string; testId?: string }

/** Đức, the assistant: a young guide in a silver nón lá over a deep-sea background. Original artwork. */
export default function DucAvatar({ mood = 'greet', size = 40, animated = false, decorative = false, className, testId }: Props) {
  const id = useId().replace(/:/g, '')
  const [bg, hat, shirt, clip] = ['bg', 'hat', 'shirt', 'clip'].map((k) => `duc-${k}-${id}`)
  const a11y = decorative ? { 'aria-hidden': true as const } : { role: 'img', 'aria-label': 'Đức' }
  return (
    <svg
      {...a11y}
      data-mood={mood}
      data-testid={testId}
      width={size}
      height={size}
      viewBox="0 0 120 120"
      className={cx('shrink-0', animated && 'duc-bob', className)}
    >
      <defs>
        <linearGradient id={bg} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1d4ea3" />
          <stop offset="1" stopColor="#0b2a5b" />
        </linearGradient>
        <linearGradient id={hat} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#c9d3e0" />
        </linearGradient>
        <linearGradient id={shirt} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#163d7a" />
          <stop offset="1" stopColor="#0b2a5b" />
        </linearGradient>
        <clipPath id={clip}>
          <circle cx="60" cy="60" r="60" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <circle cx="60" cy="60" r="60" fill={`url(#${bg})`} />
        <path d="M0 96 Q30 86 60 96 T120 96 V120 H0Z" fill="#2f6fd6" opacity=".35" />
        <path d="M0 104 Q30 94 60 104 T120 104 V120 H0Z" fill="#9db8e6" opacity=".25" />
        <path d="M22 122 Q26 94 60 91 Q94 94 98 122Z" fill={`url(#${shirt})`} />
        <path d="M46 92 L60 108 L74 92 Q60 98 46 92Z" fill="#2f6fd6" />
        <path d="M60 108 L55 118 L60 116 L65 118Z" fill="#2f6fd6" />
        <rect x="53" y="80" width="14" height="14" rx="5" fill="#e9bf9b" />
        <ellipse cx="38" cy="66" rx="4.5" ry="6" fill="#f0c9a6" />
        <ellipse cx="82" cy="66" rx="4.5" ry="6" fill="#f0c9a6" />
        <ellipse cx="60" cy="64" rx="22" ry="23" fill="#f6d3b3" />
        <path d="M38 60 Q37 42 52 40 Q60 36 70 40 Q84 44 82 60 Q79 50 70 49 Q62 53 50 49 Q42 51 38 60Z" fill={INK} />
        <path d="M39 50 Q44 84 60 88 Q76 84 81 50" fill="none" stroke="#9db8e6" strokeWidth="1.4" />
        <g transform="rotate(-9 60 38)">
          <path d="M10 46 Q60 58 110 46 L60 10Z" fill={`url(#${hat})`} stroke="#9db8e6" strokeWidth="1" />
          <path d="M60 10 L28 49 M60 10 L44 52 M60 10 L60 53 M60 10 L76 52 M60 10 L92 49" stroke="#c9d3e0" strokeWidth=".8" />
          <path d="M16 47.5 Q60 59 104 47.5" fill="none" stroke="#2f6fd6" strokeWidth="2.2" />
        </g>
        <ellipse cx="46" cy="73" rx="4.5" ry="2.8" fill="#f2a196" opacity=".55" />
        <ellipse cx="74" cy="73" rx="4.5" ry="2.8" fill="#f2a196" opacity=".55" />
        {mood !== 'sorry' && <path d="M45 58 Q50 55.5 55 58 M65 58 Q70 55.5 75 58" stroke={INK} strokeWidth="1.8" fill="none" strokeLinecap="round" />}
        <Face mood={mood} />
      </g>
    </svg>
  )
}
