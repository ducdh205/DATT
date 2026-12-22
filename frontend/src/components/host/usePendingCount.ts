import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '../../lib/api'
import { KEEP_FRESH } from '../../lib/keepFresh'
import { queryKeys } from '../../lib/queryKeys'

/** Số đơn đang chờ chủ nhà xác nhận, tự cập nhật mỗi phút. */
export function usePendingCount(enabled: boolean): number | undefined {
  const query = useQuery({
    queryKey: queryKeys.hostPendingCount,
    queryFn: () => apiFetch<unknown[]>('/host/bookings?status=pending&limit=1'),
    enabled,
    ...KEEP_FRESH,
  })
  return query.data?.meta?.total
}
