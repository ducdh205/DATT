import { useEffect } from 'react'
import { useBlocker } from 'react-router-dom'

const QUESTION = 'Bạn chưa lưu những gì vừa sửa, rời đi là mất hết. Vẫn rời đi?'

export const confirmLeave = () => window.confirm(QUESTION)

/**
 * Hỏi lại trước khi rời một form chưa lưu: bấm link, bấm Back, đóng tab hay tải lại trang.
 * Lưu xong mà trang tự chuyển đi thì gọi navigate với state { saved: … }, khi đó không hỏi.
 */
export function useUnsavedWarning(unsaved: boolean) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    const leavesPage = currentLocation.pathname !== nextLocation.pathname
    return unsaved && leavesPage && !nextLocation.state?.saved
  })

  useEffect(() => {
    if (blocker.state !== 'blocked') return
    if (confirmLeave()) blocker.proceed()
    else blocker.reset()
  }, [blocker])

  useEffect(() => {
    if (!unsaved) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault() // trình duyệt tự hiện câu hỏi của nó
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved])
}

/** Hai bản dữ liệu form có khác nhau không. */
export const isChanged = (before: unknown, now: unknown) => JSON.stringify(before) !== JSON.stringify(now)
