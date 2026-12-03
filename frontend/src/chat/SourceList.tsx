import { Link } from 'react-router-dom'
import type { Source } from './types'

/** Numbered like the answer's [n] citations: the n-th source is [n]. */
export default function SourceList({ sources }: { sources: Source[] }) {
  return (
    <div className="mt-2 border-t border-slate-200 pt-2">
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Nguồn</p>
      <ol className="mt-1 space-y-0.5 text-xs text-slate-600">
        {sources.map((s, i) => (
          <li key={`${s.docId}-${i}`}>
            <span className="mr-1 font-mono text-slate-500">[{i + 1}]</span>
            {s.homestayId ? (
              <Link to={`/homestays/${s.homestayId}`} className="text-teal-700 hover:underline">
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
