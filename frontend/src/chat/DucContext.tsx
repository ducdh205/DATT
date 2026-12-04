import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'

type DucState = {
  open: boolean
  setOpen: (v: boolean) => void
  /** Open the drawer and hand Đức a question; the drawer sends it when it can. */
  ask: (question: string) => void
  pending: string | null
  takePending: () => string | null
}

const DucCtx = createContext<DucState | null>(null)

/** Lets any page (e.g. the home page's ask box) open Đức's drawer with a question. Lives inside Layout. */
export function DucProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState<string | null>(null)
  const ask = useCallback((question: string) => {
    const q = question.trim()
    setOpen(true)
    if (q) setPending(q)
  }, [])
  const takePending = useCallback(() => {
    const q = pending
    setPending(null)
    return q
  }, [pending])
  const value = useMemo(() => ({ open, setOpen, ask, pending, takePending }), [open, ask, pending, takePending])
  return <DucCtx.Provider value={value}>{children}</DucCtx.Provider>
}

export function useDuc(): DucState {
  const v = useContext(DucCtx)
  if (!v) throw new Error('useDuc must be used inside <DucProvider> (Layout)')
  return v
}
