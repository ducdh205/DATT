import { Link } from 'react-router-dom'
import type { Source } from './types'

/** Numbered like the answer's [n] citations: the n-th source is [n]. */
export default function SourceList({ sources }: { sources: Source[] }) {
  return (
    <div className="mt-2 rounded-xl border border-line bg-white px-3 py-2">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-faint">Nguồn</p>
      <ol className="mt-1 space-y-0.5 text-xs text-muted">
        {sources.map((s, i) => (
          <li key={`${s.docId}-${i}`}>
            <span className="mr-1 font-mono text-faint">[{i + 1}]</span>
            {s.homestayId ? (
              <Link to={`/homestays/${s.homestayId}`} className="text-ocean-500 hover:underline">
                {s.title}
              </Link>
            ) : (
              s.title
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}
