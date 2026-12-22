import type { ComponentProps, JSX } from 'react'
import Markdown, { type Components, type ExtraProps } from 'react-markdown'
import { Link } from 'react-router-dom'
import remarkGfm from 'remark-gfm'

type Tag = keyof JSX.IntrinsicElements

/** react-markdown hands each element its AST `node`; it must not reach the DOM. */
function withoutNode<T extends ExtraProps>(props: T): Omit<T, 'node'> {
  const rest = { ...props }
  delete rest.node
  return rest
}

/** An element of tag `as` (shown as `T`) with fixed classes. */
function styled<T extends Tag>(tag: T, className: string, as: Tag = tag) {
  const As = as as 'div'
  return (props: ComponentProps<T> & ExtraProps) => <As className={className} {...(withoutNode(props) as ComponentProps<'div'>)} />
}

const LINK = 'font-medium text-ocean-500 underline decoration-mist-300 underline-offset-2 hover:decoration-ocean-500'
const CITE = '#nguon-'
const HEADING = 'pt-1 font-semibold text-navy-900'

/** Markdown in Đức's replies, sized for the narrow chat drawer (GFM: tables, strikethrough, task lists). */
const components: Components = {
  p: styled('p', 'leading-relaxed'),
  strong: styled('strong', 'font-semibold text-navy-900'),
  h1: styled('h1', HEADING, 'p'),
  h2: styled('h2', HEADING, 'p'),
  h3: styled('h3', HEADING, 'p'),
  h4: styled('h4', HEADING, 'p'),
  ul: styled('ul', 'list-disc space-y-1 pl-5 marker:text-mist-300'),
  ol: styled('ol', 'list-decimal space-y-1 pl-5 marker:text-faint'),
  li: styled('li', 'pl-0.5 leading-relaxed'),
  hr: styled('hr', 'border-line'),
  blockquote: styled('blockquote', 'border-l-2 border-mist-300 pl-3 text-muted'),
  code: styled('code', 'rounded bg-mist-100 px-1 py-0.5 font-mono text-[0.85em] text-navy-900'),
  a: ({ href = '', children, ...props }) =>
    href.startsWith(CITE) ? (
      <sup className="ml-0.5 rounded bg-mist-100 px-1 font-mono text-[10px] font-semibold text-ocean-500" title={`Nguồn [${children}]`}>
        {children}
      </sup>
    ) : href.startsWith('/') ? (
      <Link to={href} className={LINK}>
        {children}
      </Link>
    ) : (
      <a {...withoutNode(props)} href={href} target="_blank" rel="noreferrer" className={LINK}>
        {children}
      </a>
    ),
  // Tables scroll sideways inside the bubble instead of squeezing columns into a jumble.
  table: (props) => (
    <div className="-mx-1 overflow-x-auto rounded-xl border border-line">
      <table className="w-full border-collapse text-xs tabular-nums" {...withoutNode(props)} />
    </div>
  ),
  thead: styled('thead', 'bg-mist-100 text-navy-900'),
  tr: styled('tr', 'even:bg-canvas'),
  th: styled('th', 'whitespace-nowrap px-2.5 py-2 text-left font-semibold'),
  td: styled('td', 'min-w-20 border-t border-line px-2.5 py-2 align-top'),
}

/** "[2]" → a small citation badge, for the numbers that match a listed source (1..sources). */
function markCitations(text: string, sources: number): string {
  if (!sources) return text
  return text.replace(/\[(\d{1,2})\](?![([])/g, (all, n: string) => (Number(n) >= 1 && Number(n) <= sources ? `[${n}](${CITE}${n})` : all))
}

export default function ChatMarkdown({ children, sources = 0 }: { children: string; sources?: number }) {
  return (
    <div className="space-y-2.5">
      <Markdown remarkPlugins={[remarkGfm]} components={components}>
        {markCitations(children, sources)}
      </Markdown>
    </div>
  )
}
