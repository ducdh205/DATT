import type { z, ZodTypeAny } from 'zod';
import { idParams } from '../utils/pagination';
import { changePasswordSchema, forgotPasswordSchema, loginSchema, registerSchema, updateMeSchema } from '../validators/auth.validator';
import { createHomestaySchema, listHomestaysQuery, updateHomestaySchema } from '../validators/homestay.validator';
import { blockRoomSchema, createRoomSchema, reorderImagesSchema, roomBlockParams, roomImageParams, searchRoomsQuery, availabilityQuery, updateRoomSchema } from '../validators/room.validator';
import {
  createBookingSchema,
  idOrCodeParams,
  listBookingsQuery,
  phoneBookingSchema,
  reasonSchema,
  updateBookingSchema,
} from '../validators/booking.validator';
import { decisionSchema, listApprovalsQuery } from '../validators/approval.validator';
import { calendarQuery, hostRoomsQuery, overviewQuery } from '../validators/host.validator';
import { createReviewSchema, hostReviewsQuery, hostStatsRange, listReviewsQuery, replySchema, updateReviewSchema } from '../validators/review.validator';
import {
  createKnowledgeDocSchema,
  listKnowledgeDocsQuery,
  updateKnowledgeDocSchema,
} from '../validators/knowledge-doc.validator';
import { listAdminBookingsQuery, listAdminHomestaysQuery, listAdminReviewsQuery, listUsersQuery, requiredReasonSchema } from '../validators/admin.validator';
import { createChatLogSchema, feedbackSchema, internalDocsQuery, listChatLogsQuery, markIndexedSchema, threadLogsQuery } from '../validators/internal.validator';

/**
 * Danh sách mọi API, chỉ dùng để tạo trang tài liệu /docs. Không ảnh hưởng tới cách API chạy.
 * Thêm một route mới thì thêm một dòng ở đây, nếu quên thì tests/openapi.test.ts báo lỗi.
 */
export type Endpoint = {
  method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  path: string; // tham số viết trong ngoặc nhọn: /api/v1/rooms/{id}
  tag: string; // nhóm trên trang tài liệu
  summary: string;
  /** Ai được gọi. any: đã đăng nhập; optional: đăng nhập hay không đều được; service: chỉ ai-service. */
  auth: 'public' | 'optional' | 'guest' | 'host' | 'host|admin' | 'admin' | 'any' | 'service';
  params?: z.AnyZodObject;
  query?: ZodTypeAny;
  body?: ZodTypeAny;
  status?: number; // mã khi thành công, mặc định 200
  errors?: string[]; // lỗi nghiệp vụ có thể gặp
};

export const endpoints: Endpoint[] = [
  { method: 'post', path: '/api/v1/auth/register', tag: 'auth', summary: 'Đăng ký (guest hoặc host)', auth: 'public', body: registerSchema, status: 201, errors: ['409 EMAIL_TAKEN'] },
  { method: 'post', path: '/api/v1/auth/login', tag: 'auth', summary: 'Đăng nhập, trả JWT', auth: 'public', body: loginSchema, errors: ['401 INVALID_CREDENTIALS'] },
  { method: 'get', path: '/api/v1/auth/me', tag: 'auth', summary: 'Người dùng hiện tại', auth: 'any' },
  { method: 'patch', path: '/api/v1/auth/me', tag: 'auth', summary: 'Đổi họ tên, số điện thoại của mình', auth: 'any', body: updateMeSchema },
  { method: 'post', path: '/api/v1/auth/change-password', tag: 'auth', summary: 'Đổi mật khẩu của mình', auth: 'any', body: changePasswordSchema, errors: ['400 WRONG_PASSWORD'] },
  { method: 'post', path: '/api/v1/auth/forgot-password', tag: 'auth', summary: 'Quên mật khẩu: ghi lại yêu cầu để admin cấp mật khẩu tạm (luôn trả 200)', auth: 'public', body: forgotPasswordSchema },

  { method: 'get', path: '/api/v1/homestays', tag: 'homestays', summary: 'Danh sách homestay đã công khai', auth: 'public', query: listHomestaysQuery },
  { method: 'get', path: '/api/v1/homestays/{id}', tag: 'homestays', summary: 'Chi tiết homestay kèm phòng (ảnh từng phòng), điểm đánh giá trung bình rating và reviewCount', auth: 'optional', params: idParams },
  { method: 'get', path: '/api/v1/homestays/{id}/similar', tag: 'homestays', summary: 'Homestay cùng tỉnh để gợi ý (giá thấp nhất, ảnh bìa, điểm), tối đa 8', auth: 'optional', params: idParams },
  { method: 'get', path: '/api/v1/homestays/{id}/reviews', tag: 'reviews', summary: 'Đánh giá của một homestay (mới nhất trước, tên khách rút gọn), meta.distribution đếm số đánh giá theo số sao', auth: 'optional', params: idParams, query: listReviewsQuery },
  { method: 'post', path: '/api/v1/homestays', tag: 'homestays', summary: 'Chủ nhà tạo homestay (trạng thái pending_review, kèm yêu cầu duyệt homestay_publish cho admin)', auth: 'host', body: createHomestaySchema, status: 201 },
  { method: 'patch', path: '/api/v1/homestays/{id}', tag: 'homestays', summary: 'Sửa homestay (chủ sở hữu/admin)', auth: 'host|admin', params: idParams, body: updateHomestaySchema },
  { method: 'delete', path: '/api/v1/homestays/{id}', tag: 'homestays', summary: 'Ẩn homestay và xóa mềm phòng', auth: 'host|admin', params: idParams, errors: ['409 HOMESTAY_HAS_FUTURE_BOOKINGS'] },
  { method: 'post', path: '/api/v1/homestays/{id}/resubmit', tag: 'homestays', summary: 'Chủ nhà gửi duyệt lại homestay bị từ chối (rejected → pending_review)', auth: 'host|admin', params: idParams, errors: ['409 INVALID_STATUS'] },
  { method: 'post', path: '/api/v1/homestays/{id}/rooms', tag: 'rooms', summary: 'Thêm phòng', auth: 'host|admin', params: idParams, body: createRoomSchema, status: 201, errors: ['400 UNKNOWN_AMENITY'] },

  { method: 'get', path: '/api/v1/rooms/search', tag: 'rooms', summary: 'Tìm phòng trống theo tỉnh, ngày, số khách, giá, tiện ích; mỗi phòng kèm coverImage, rating, reviewCount', auth: 'public', query: searchRoomsQuery, errors: ['400 INVALID_DATES'] },
  { method: 'get', path: '/api/v1/rooms/{id}', tag: 'rooms', summary: 'Chi tiết phòng', auth: 'optional', params: idParams },
  { method: 'get', path: '/api/v1/rooms/{id}/availability', tag: 'rooms', summary: 'Kiểm tra phòng trống và giá', auth: 'optional', params: idParams, query: availabilityQuery, errors: ['400 INVALID_DATES'] },
  { method: 'patch', path: '/api/v1/rooms/{id}', tag: 'rooms', summary: 'Sửa phòng (không đổi homestay)', auth: 'host|admin', params: idParams, body: updateRoomSchema },
  { method: 'delete', path: '/api/v1/rooms/{id}', tag: 'rooms', summary: 'Xóa mềm phòng', auth: 'host|admin', params: idParams, errors: ['409 ROOM_HAS_FUTURE_BOOKINGS'] },
  { method: 'post', path: '/api/v1/rooms/{id}/blocks', tag: 'rooms', summary: 'Chủ nhà chặn vài ngày: khách không tìm thấy và không đặt được (from, to tính cả hai đêm đầu cuối)', auth: 'host|admin', params: idParams, body: blockRoomSchema, status: 201, errors: ['400 INVALID_DATES', '409 ROOM_HAS_BOOKINGS', '409 ALREADY_BLOCKED'] },
  { method: 'delete', path: '/api/v1/rooms/{id}/blocks/{blockId}', tag: 'rooms', summary: 'Mở lại những ngày đã chặn', auth: 'host|admin', params: roomBlockParams, errors: ['404 NOT_FOUND'] },
  { method: 'post', path: '/api/v1/rooms/{id}/images', tag: 'rooms', summary: 'Tải ảnh phòng (multipart, trường files, tối đa 10 ảnh JPG/PNG/WebP ≤ 5 MB; mỗi phòng ≤ 20 ảnh)', auth: 'host|admin', params: idParams, status: 201, errors: ['400 INVALID_IMAGE', '400 IMAGE_TOO_LARGE', '400 TOO_MANY_IMAGES', '400 TOO_MANY_FILES'] },
  { method: 'put', path: '/api/v1/rooms/{id}/images/order', tag: 'rooms', summary: 'Sắp xếp lại toàn bộ ảnh phòng (ảnh đầu là ảnh bìa)', auth: 'host|admin', params: idParams, body: reorderImagesSchema, errors: ['400 INVALID_ORDER'] },
  { method: 'delete', path: '/api/v1/rooms/{id}/images/{imageId}', tag: 'rooms', summary: 'Xóa một ảnh phòng (xóa cả file đã tải lên)', auth: 'host|admin', params: roomImageParams },

  { method: 'post', path: '/api/v1/bookings', tag: 'bookings', summary: 'Khách đặt phòng', auth: 'guest', body: createBookingSchema, status: 201, errors: ['409 BOOKING_OVERLAP', '409 TOO_MANY_PENDING', '400 OVER_CAPACITY', '400 INVALID_DATES'] },
  { method: 'get', path: '/api/v1/bookings/mine', tag: 'bookings', summary: 'Đơn của tôi (room.coverImage là ảnh bìa phòng)', auth: 'guest', query: listBookingsQuery },
  { method: 'get', path: '/api/v1/bookings/{idOrCode}', tag: 'bookings', summary: 'Xem đơn theo id hoặc mã HSxxxxxx (404 nếu không có quyền)', auth: 'any', params: idOrCodeParams },
  { method: 'patch', path: '/api/v1/bookings/{id}', tag: 'bookings', summary: 'Khách sửa đơn; đổi ngày đơn đã xác nhận → 202, tạo yêu cầu date_change chờ chủ nhà duyệt, đơn giữ ngày cũ', auth: 'guest', params: idParams, body: updateBookingSchema, errors: ['409 BOOKING_OVERLAP', '409 INVALID_STATUS', '409 LATE_CHANGE', '409 APPROVAL_PENDING'] },
  { method: 'post', path: '/api/v1/bookings/{id}/confirm', tag: 'bookings', summary: 'Chủ nhà xác nhận đơn pending', auth: 'host|admin', params: idParams, errors: ['409 INVALID_STATUS'] },
  { method: 'post', path: '/api/v1/bookings/{id}/reject', tag: 'bookings', summary: 'Chủ nhà từ chối đơn pending', auth: 'host|admin', params: idParams, body: reasonSchema, errors: ['409 INVALID_STATUS'] },
  { method: 'post', path: '/api/v1/bookings/{id}/check-in', tag: 'bookings', summary: 'Chủ nhà đánh dấu khách đã nhận phòng (confirmed → checked_in, từ ngày nhận đến trước ngày trả)', auth: 'host|admin', params: idParams, errors: ['409 INVALID_STATUS', '409 TOO_EARLY'] },
  { method: 'post', path: '/api/v1/bookings/{id}/check-out', tag: 'bookings', summary: 'Chủ nhà đánh dấu khách đã trả phòng (checked_in hoặc confirmed đã tới ngày nhận → completed)', auth: 'host|admin', params: idParams, errors: ['409 INVALID_STATUS', '409 TOO_EARLY'] },
  { method: 'post', path: '/api/v1/bookings/{id}/no-show', tag: 'bookings', summary: 'Chủ nhà đánh dấu khách không đến (confirmed → cancelled, lý do "Khách không đến")', auth: 'host|admin', params: idParams, errors: ['409 INVALID_STATUS', '409 TOO_EARLY'] },
  { method: 'post', path: '/api/v1/bookings/{id}/undo', tag: 'bookings', summary: 'Chủ nhà hoàn tác lần bấm nhận phòng, trả phòng hoặc không đến gần nhất (trong 24 giờ)', auth: 'host|admin', params: idParams, errors: ['409 INVALID_STATUS', '409 UNDO_EXPIRED', '409 REVIEW_EXISTS', '409 BOOKING_OVERLAP'] },
  { method: 'post', path: '/api/v1/bookings/{id}/host-cancel', tag: 'bookings', summary: 'Chủ nhà hủy đơn đã xác nhận (bắt buộc lý do, khách sẽ thấy)', auth: 'host|admin', params: idParams, body: requiredReasonSchema, errors: ['409 INVALID_STATUS'] },
  { method: 'post', path: '/api/v1/bookings/{id}/cancel', tag: 'bookings', summary: 'Khách hủy đơn: 200 nếu miễn phí, 202 pending_approval nếu hủy muộn (header X-Thread-Id tùy chọn)', auth: 'guest', params: idParams, body: reasonSchema, errors: ['409 APPROVAL_PENDING', '409 INVALID_STATUS'] },
  { method: 'post', path: '/api/v1/bookings/{id}/withdraw', tag: 'bookings', summary: 'Khách rút lại yêu cầu hủy muộn hoặc đổi ngày đang chờ', auth: 'guest', params: idParams, errors: ['409 NO_WAITING_REQUEST'] },
  { method: 'get', path: '/api/v1/host/bookings', tag: 'bookings', summary: 'Đơn thuộc các homestay của chủ nhà', auth: 'host|admin', query: listBookingsQuery },
  { method: 'post', path: '/api/v1/host/bookings', tag: 'bookings', summary: 'Chủ nhà nhập đơn cho khách gọi điện (xác nhận luôn; bỏ trống totalPrice thì tính theo giá phòng; guestId trong đơn là null)', auth: 'host|admin', body: phoneBookingSchema, status: 201, errors: ['409 BOOKING_OVERLAP', '409 ROOM_UNAVAILABLE', '400 OVER_CAPACITY', '400 INVALID_DATES'] },
  { method: 'get', path: '/api/v1/host/homestays', tag: 'homestays', summary: 'Homestay của chủ nhà (mọi trạng thái, kèm phòng; rejectReason là lý do bị từ chối, approvedAt là lúc được duyệt)', auth: 'host|admin' },
  { method: 'get', path: '/api/v1/host/overview', tag: 'host', summary: 'Bảng hôm nay: khách sắp đến / đang ở / trả phòng, số đơn chờ duyệt, phòng trống tối nay', auth: 'host|admin', query: overviewQuery },
  { method: 'get', path: '/api/v1/host/calendar', tag: 'host', summary: 'Lịch phòng × ngày (mặc định 14 ngày từ hôm nay, tối đa 31): đơn pending/confirmed/checked_in và những ngày đã chặn', auth: 'host|admin', query: calendarQuery },
  { method: 'get', path: '/api/v1/host/rooms', tag: 'host', summary: 'Phòng của chủ nhà: tìm theo tên, lọc homestay/trạng thái/loại, sắp xếp; meta.summary = tổng/đang mở/tạm ngưng', auth: 'host|admin', query: hostRoomsQuery },
  { method: 'get', path: '/api/v1/host/reviews', tag: 'host', summary: 'Đánh giá của các homestay chủ nhà quản lý (lọc số sao, homestay, chưa trả lời)', auth: 'host|admin', query: hostReviewsQuery },

  { method: 'get', path: '/api/v1/approvals', tag: 'approvals', summary: 'Hàng đợi duyệt (host: của mình, admin: tất cả), kèm đơn và ngày mới hoặc homestay cần duyệt', auth: 'host|admin', query: listApprovalsQuery },
  { method: 'post', path: '/api/v1/approvals/{id}/approve', tag: 'approvals', summary: 'Duyệt yêu cầu', auth: 'host|admin', params: idParams, errors: ['409 APPROVAL_DECIDED'] },
  { method: 'post', path: '/api/v1/approvals/{id}/reject', tag: 'approvals', summary: 'Từ chối yêu cầu (homestay_publish bắt buộc có lý do)', auth: 'host|admin', params: idParams, body: decisionSchema, errors: ['409 APPROVAL_DECIDED'] },

  { method: 'post', path: '/api/v1/reviews', tag: 'reviews', summary: 'Khách đánh giá đơn đã hoàn thành (mỗi đơn một lần)', auth: 'guest', body: createReviewSchema, status: 201, errors: ['400 BOOKING_NOT_COMPLETED', '409 REVIEW_EXISTS'] },
  { method: 'patch', path: '/api/v1/reviews/{id}', tag: 'reviews', summary: 'Khách sửa đánh giá của mình, tới khi chủ nhà trả lời hoặc admin ẩn', auth: 'guest', params: idParams, body: updateReviewSchema, errors: ['404 NOT_FOUND', '409 REVIEW_LOCKED'] },
  { method: 'put', path: '/api/v1/reviews/{id}/reply', tag: 'reviews', summary: 'Chủ nhà trả lời đánh giá (gửi lần nữa là sửa)', auth: 'host|admin', params: idParams, body: replySchema },
  { method: 'get', path: '/api/v1/stats/host', tag: 'stats', summary: 'Doanh thu, số đơn, công suất phòng, chia theo tháng và theo homestay (đơn confirmed + checked_in + completed; upcomingRevenue là phần của đơn confirmed; tối đa 366 ngày)', auth: 'host|admin', query: hostStatsRange },

  { method: 'get', path: '/api/v1/knowledge-docs', tag: 'knowledge-docs', summary: 'Danh sách tài liệu tri thức', auth: 'admin', query: listKnowledgeDocsQuery },
  { method: 'get', path: '/api/v1/knowledge-docs/{id}', tag: 'knowledge-docs', summary: 'Chi tiết tài liệu', auth: 'admin', params: idParams },
  { method: 'post', path: '/api/v1/knowledge-docs', tag: 'knowledge-docs', summary: 'Tạo tài liệu (re-index kb:{id})', auth: 'admin', body: createKnowledgeDocSchema, status: 201 },
  { method: 'patch', path: '/api/v1/knowledge-docs/{id}', tag: 'knowledge-docs', summary: 'Sửa tài liệu', auth: 'admin', params: idParams, body: updateKnowledgeDocSchema },
  { method: 'delete', path: '/api/v1/knowledge-docs/{id}', tag: 'knowledge-docs', summary: 'Xóa tài liệu', auth: 'admin', params: idParams },
  { method: 'get', path: '/api/v1/admin/chat-logs', tag: 'admin', summary: 'Log hội thoại (lọc theo feedback, intent, hoặc cả một cuộc trò chuyện theo threadId)', auth: 'admin', query: listChatLogsQuery },
  { method: 'post', path: '/api/v1/admin/reindex', tag: 'admin', summary: 'Re-index toàn bộ (gọi ai-service /ingest/full); 502 AI_UNAVAILABLE nếu ai-service không chạy', auth: 'admin', status: 202, errors: ['502 AI_UNAVAILABLE'] },
  { method: 'get', path: '/api/v1/admin/stats', tag: 'admin', summary: 'Số liệu tổng quan: người dùng, homestay đang đăng, đơn tháng này, doanh thu tháng này (đã ở / sắp tới / chưa chốt), đơn 30 ngày, yêu cầu chờ duyệt', auth: 'admin' },
  { method: 'get', path: '/api/v1/admin/users', tag: 'admin', summary: 'Danh sách người dùng (tìm tên/email/SĐT, không cần dấu; lọc vai trò, trạng thái)', auth: 'admin', query: listUsersQuery },
  { method: 'post', path: '/api/v1/admin/users/{id}/lock', tag: 'admin', summary: 'Khóa tài khoản (bắt buộc lý do); không khóa được admin', auth: 'admin', params: idParams, body: requiredReasonSchema, errors: ['403 FORBIDDEN', '404 NOT_FOUND'] },
  { method: 'post', path: '/api/v1/admin/users/{id}/unlock', tag: 'admin', summary: 'Mở khóa tài khoản', auth: 'admin', params: idParams, errors: ['404 NOT_FOUND'] },
  { method: 'post', path: '/api/v1/admin/users/{id}/reset-password', tag: 'admin', summary: 'Cấp mật khẩu tạm (chỉ trả về một lần)', auth: 'admin', params: idParams, errors: ['403 FORBIDDEN', '404 NOT_FOUND'] },
  { method: 'get', path: '/api/v1/admin/homestays', tag: 'admin', summary: 'Danh sách homestay toàn hệ thống (state: published | pending_review | rejected | admin_hidden | host_locked | deleted)', auth: 'admin', query: listAdminHomestaysQuery },
  { method: 'post', path: '/api/v1/admin/homestays/{id}/hide', tag: 'admin', summary: 'Admin ẩn homestay (bắt buộc lý do); 409 nếu chủ nhà đã xóa', auth: 'admin', params: idParams, body: requiredReasonSchema, errors: ['404 NOT_FOUND', '409 INVALID_STATUS'] },
  { method: 'post', path: '/api/v1/admin/homestays/{id}/unhide', tag: 'admin', summary: 'Bỏ ẩn homestay; 409 nếu không bị admin ẩn', auth: 'admin', params: idParams, errors: ['404 NOT_FOUND', '409 INVALID_STATUS'] },
  { method: 'get', path: '/api/v1/admin/bookings', tag: 'admin', summary: 'Tra cứu đơn (mã đơn / khách / homestay / chủ nhà, trạng thái, khoảng ngày nhận phòng hoặc ngày đặt, đơn sắp tới của chủ nhà bị khóa)', auth: 'admin', query: listAdminBookingsQuery },
  { method: 'get', path: '/api/v1/admin/bookings/{id}', tag: 'admin', summary: 'Chi tiết đơn', auth: 'admin', params: idParams, errors: ['404 NOT_FOUND'] },
  { method: 'post', path: '/api/v1/admin/bookings/{id}/cancel', tag: 'admin', summary: 'Admin hủy đơn pending/confirmed (bắt buộc lý do)', auth: 'admin', params: idParams, body: requiredReasonSchema, errors: ['404 NOT_FOUND', '409 INVALID_STATUS'] },
  { method: 'get', path: '/api/v1/admin/reviews', tag: 'admin', summary: 'Danh sách đánh giá (tìm khách / homestay / nội dung, lọc số sao, đang hiện / đã ẩn)', auth: 'admin', query: listAdminReviewsQuery },
  { method: 'post', path: '/api/v1/admin/reviews/{id}/hide', tag: 'admin', summary: 'Ẩn đánh giá vi phạm (bắt buộc lý do); không tính vào điểm', auth: 'admin', params: idParams, body: requiredReasonSchema, errors: ['404 NOT_FOUND', '409 INVALID_STATUS'] },
  { method: 'post', path: '/api/v1/admin/reviews/{id}/unhide', tag: 'admin', summary: 'Hiện lại đánh giá', auth: 'admin', params: idParams, errors: ['404 NOT_FOUND', '409 INVALID_STATUS'] },

  { method: 'get', path: '/internal/docs', tag: 'internal', summary: 'SourceDoc[] cho ai-service (homestayId | docIds | toàn bộ)', auth: 'service', query: internalDocsQuery },
  { method: 'post', path: '/internal/docs/indexed', tag: 'internal', summary: 'ai-service báo các tài liệu đã index', auth: 'service', body: markIndexedSchema },
  { method: 'get', path: '/internal/chat-logs', tag: 'internal', summary: 'Các lượt chat của một cuộc trò chuyện (id, câu trả lời, đánh giá)', auth: 'service', query: threadLogsQuery },
  { method: 'post', path: '/internal/chat-logs', tag: 'internal', summary: 'ai-service ghi log hội thoại', auth: 'service', body: createChatLogSchema, status: 201 },
  { method: 'patch', path: '/internal/chat-logs/{id}/feedback', tag: 'internal', summary: 'Ghi 👍/👎', auth: 'service', params: idParams, body: feedbackSchema },
];
