import { useEffect, useState } from 'react'

/** Bản sao của `value`, chỉ cập nhật khi nó đã đứng yên `ms` mili giây. Dùng để không gọi API theo từng phím gõ. */
export function useDebounced(value: string, ms: number) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return debounced
}
