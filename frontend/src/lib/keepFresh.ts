/** Thêm vào useQuery những số liệu phải tự cập nhật khi trang mở sẵn: đơn mới, yêu cầu mới của khách. */
export const KEEP_FRESH = { refetchInterval: 60_000, refetchOnWindowFocus: true } as const
