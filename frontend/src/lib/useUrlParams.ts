import { useSearchParams } from 'react-router-dom'

/** Đọc và đổi từng tham số trên địa chỉ trang. Đặt giá trị rỗng là xóa tham số đó. */
export function useUrlParams() {
  const [params, setParams] = useSearchParams()
  function setParam(name: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    setParams(next, { replace: true })
  }
  return { params, setParam }
}
