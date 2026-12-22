/**
 * Asks for an optional rejection reason.
 * Returns null if the user pressed Cancel, undefined if they left it empty, otherwise the trimmed text.
 */
export function askRejectReason(): string | undefined | null {
  const reason = window.prompt('Lý do từ chối (không bắt buộc):')
  if (reason === null) return null
  return reason.trim() || undefined
}
