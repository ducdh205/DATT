import type { Express, Router } from 'express';
import { z, type ZodTypeAny } from 'zod';
import { extendZodWithOpenApi, OpenAPIRegistry, OpenApiGeneratorV3 } from '@asteasolutions/zod-to-openapi';
import { idParams } from './utils/pagination';
import { loginSchema, registerSchema } from './validators/auth.validator';
import { createHomestaySchema, listHomestaysQuery, updateHomestaySchema } from './validators/homestay.validator';
import { createRoomSchema, reorderImagesSchema, roomImageParams, searchRoomsQuery, stayQuery, updateRoomSchema } from './validators/room.validator';
import {
  createBookingSchema,
  idOrCodeParams,
  listBookingsQuery,
  reasonSchema,
  updateBookingSchema,
} from './validators/booking.validator';
import { decisionSchema, listApprovalsQuery } from './validators/approval.validator';
import { calendarQuery, hostRoomsQuery, overviewQuery } from './validators/host.validator';
import { createReviewSchema, hostStatsRange, listReviewsQuery } from './validators/review.validator';
import {
  createKnowledgeDocSchema,
  listKnowledgeDocsQuery,
  updateKnowledgeDocSchema,
} from './validators/knowledge-doc.validator';
import { listAdminBookingsQuery, listAdminHomestaysQuery, listAdminReviewsQuery, listUsersQuery, requiredReasonSchema } from './validators/admin.validator';
import { createChatLogSchema, feedbackSchema, internalDocsQuery, listChatLogsQuery, markIndexedSchema } from './validators/internal.validator';

extendZodWithOpenApi(z);

type Auth = 'public' | 'optional' | 'guest' | 'host' | 'host|admin' | 'admin' | 'any' | 'service';
type Endpoint = {
  method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  path: string; // OpenAPI style: /api/v1/rooms/{id}
  tag: string;
  summary: string;
  auth: Auth;
  params?: z.AnyZodObject;
  query?: ZodTypeAny;
  body?: ZodTypeAny;
  status?: number;
  errors?: string[];
};

const V1 = '/api/v1';

/** Single source of truth for the documented API. Kept in sync with the routers by tests/openapi.test.ts. */
const endpoints: Endpoint[] = [
  { method: 'post', path: `${V1}/auth/register`, tag: 'auth', summary: 'Đăng ký (guest hoặc host)', auth: 'public', body: registerSchema, status: 201, errors: ['409 EMAIL_TAKEN'] },
  { method: 'post', path: `${V1}/auth/login`, tag: 'auth', summary: 'Đăng nhập, trả JWT', auth: 'public', body: loginSchema, errors: ['401 INVALID_CREDENTIALS'] },
  { method: 'get', path: `${V1}/auth/me`, tag: 'auth', summary: 'Người dùng hiện tại', auth: 'any' },

  { method: 'get', path: `${V1}/homestays`, tag: 'homestays', summary: 'Danh sách homestay đã công khai', auth: 'public', query: listHomestaysQuery },
  { method: 'get', path: `${V1}/homestays/{id}`, tag: 'homestays', summary: 'Chi tiết homestay kèm phòng (ảnh từng phòng), điểm đánh giá trung bình rating và reviewCount', auth: 'optional', params: idParams },
  { method: 'get', path: `${V1}/homestays/{id}/similar`, tag: 'homestays', summary: 'Homestay cùng tỉnh để gợi ý (giá thấp nhất, ảnh bìa, điểm), tối đa 8', auth: 'optional', params: idParams },
  { method: 'get', path: `${V1}/homestays/{id}/reviews`, tag: 'reviews', summary: 'Đánh giá của một homestay (mới nhất trước, tên khách rút gọn), meta.distribution đếm số đánh giá theo số sao', auth: 'optional', params: idParams, query: listReviewsQuery },
  { method: 'post', path: `${V1}/homestays`, tag: 'homestays', summary: 'Chủ nhà tạo homestay (trạng thái pending_review, kèm yêu cầu duyệt homestay_publish cho admin)', auth: 'host', body: createHomestaySchema, status: 201 },
  { method: 'patch', path: `${V1}/homestays/{id}`, tag: 'homestays', summary: 'Sửa homestay (chủ sở hữu/admin)', auth: 'host|admin', params: idParams, body: updateHomestaySchema },
  { method: 'delete', path: `${V1}/homestays/{id}`, tag: 'homestays', summary: 'Ẩn homestay và xóa mềm phòng', auth: 'host|admin', params: idParams, errors: ['409 HOMESTAY_HAS_FUTURE_BOOKINGS'] },
  { method: 'post', path: `${V1}/homestays/{id}/rooms`, tag: 'rooms', summary: 'Thêm phòng', auth: 'host|admin', params: idParams, body: createRoomSchema, status: 201, errors: ['400 UNKNOWN_AMENITY'] },

  { method: 'get', path: `${V1}/rooms/search`, tag: 'rooms', summary: 'Tìm phòng trống theo tỉnh, ngày, số khách, giá, tiện ích; mỗi phòng kèm coverImage, rating, reviewCount', auth: 'public', query: searchRoomsQuery, errors: ['400 INVALID_DATES'] },
  { method: 'get', path: `${V1}/rooms/{id}`, tag: 'rooms', summary: 'Chi tiết phòng', auth: 'optional', params: idParams },
  { method: 'get', path: `${V1}/rooms/{id}/availability`, tag: 'rooms', summary: 'Kiểm tra phòng trống và giá', auth: 'optional', params: idParams, query: stayQuery, errors: ['400 INVALID_DATES'] },
  { method: 'patch', path: `${V1}/rooms/{id}`, tag: 'rooms', summary: 'Sửa phòng (không đổi homestay)', auth: 'host|admin', params: idParams, body: updateRoomSchema },
  { method: 'delete', path: `${V1}/rooms/{id}`, tag: 'rooms', summary: 'Xóa mềm phòng', auth: 'host|admin', params: idParams, errors: ['409 ROOM_HAS_FUTURE_BOOKINGS'] },
  { method: 'post', path: `${V1}/rooms/{id}/images`, tag: 'rooms', summary: 'Tải ảnh phòng (multipart, trường files, tối đa 10 ảnh JPG/PNG/WebP ≤ 5 MB; mỗi phòng ≤ 20 ảnh)', auth: 'host|admin', params: idParams, status: 201, errors: ['400 INVALID_IMAGE', '400 IMAGE_TOO_LARGE', '400 TOO_MANY_IMAGES', '400 TOO_MANY_FILES'] },
  { method: 'put', path: `${V1}/rooms/{id}/images/order`, tag: 'rooms', summary: 'Sắp xếp lại toàn bộ ảnh phòng (ảnh đầu là ảnh bìa)', auth: 'host|admin', params: idParams, body: reorderImagesSchema, errors: ['400 INVALID_ORDER'] },
  { method: 'delete', path: `${V1}/rooms/{id}/images/{imageId}`, tag: 'rooms', summary: 'Xóa một ảnh phòng (xóa cả file đã tải lên)', auth: 'host|admin', params: roomImageParams },

  { method: 'post', path: `${V1}/bookings`, tag: 'bookings', summary: 'Khách đặt phòng', auth: 'guest', body: createBookingSchema, status: 201, errors: ['409 BOOKING_OVERLAP', '400 OVER_CAPACITY', '400 INVALID_DATES'] },
  { method: 'get', path: `${V1}/bookings/mine`, tag: 'bookings', summary: 'Đơn của tôi (room.coverImage là ảnh bìa phòng)', auth: 'guest', query: listBookingsQuery },
  { method: 'get', path: `${V1}/bookings/{idOrCode}`, tag: 'bookings', summary: 'Xem đơn theo id hoặc mã HSxxxxxx (404 nếu không có quyền)', auth: 'any', params: idOrCodeParams },
  { method: 'patch', path: `${V1}/bookings/{id}`, tag: 'bookings', summary: 'Khách sửa đơn (đổi ngày → về pending)', auth: 'guest', params: idParams, body: updateBookingSchema, errors: ['409 BOOKING_OVERLAP', '409 INVALID_STATUS'] },
  { method: 'post', path: `${V1}/bookings/{id}/confirm`, tag: 'bookings', summary: 'Chủ nhà xác nhận đơn pending', auth: 'host|admin', params: idParams, errors: ['409 INVALID_STATUS'] },
  { method: 'post', path: `${V1}/bookings/{id}/reject`, tag: 'bookings', summary: 'Chủ nhà từ chối đơn pending', auth: 'host|admin', params: idParams, body: reasonSchema, errors: ['409 INVALID_STATUS'] },
  { method: 'post', path: `${V1}/bookings/{id}/check-in`, tag: 'bookings', summary: 'Chủ nhà đánh dấu khách đã nhận phòng (confirmed → checked_in, từ ngày nhận đến trước ngày trả)', auth: 'host|admin', params: idParams, errors: ['409 INVALID_STATUS', '409 TOO_EARLY'] },
  { method: 'post', path: `${V1}/bookings/{id}/check-out`, tag: 'bookings', summary: 'Chủ nhà đánh dấu khách đã trả phòng (checked_in hoặc confirmed đã tới ngày nhận → completed)', auth: 'host|admin', params: idParams, errors: ['409 INVALID_STATUS', '409 TOO_EARLY'] },
  { method: 'post', path: `${V1}/bookings/{id}/no-show`, tag: 'bookings', summary: 'Chủ nhà đánh dấu khách không đến (confirmed → cancelled, lý do "Khách không đến")', auth: 'host|admin', params: idParams, errors: ['409 INVALID_STATUS', '409 TOO_EARLY'] },
  { method: 'post', path: `${V1}/bookings/{id}/cancel`, tag: 'bookings', summary: 'Khách hủy đơn: 200 nếu miễn phí, 202 pending_approval nếu hủy muộn (header X-Thread-Id tùy chọn)', auth: 'guest', params: idParams, body: reasonSchema, errors: ['409 APPROVAL_PENDING', '409 INVALID_STATUS'] },
  { method: 'get', path: `${V1}/host/bookings`, tag: 'bookings', summary: 'Đơn thuộc các homestay của chủ nhà', auth: 'host|admin', query: listBookingsQuery },
  { method: 'get', path: `${V1}/host/homestays`, tag: 'homestays', summary: 'Homestay của chủ nhà (mọi trạng thái, kèm phòng)', auth: 'host|admin' },
  { method: 'get', path: `${V1}/host/overview`, tag: 'host', summary: 'Bảng hôm nay: khách sắp đến / đang ở / trả phòng, số đơn chờ duyệt, phòng trống tối nay', auth: 'host|admin', query: overviewQuery },
  { method: 'get', path: `${V1}/host/calendar`, tag: 'host', summary: 'Lịch phòng × ngày (mặc định 14 ngày từ hôm nay, tối đa 31): đơn pending/confirmed/checked_in', auth: 'host|admin', query: calendarQuery },
  { method: 'get', path: `${V1}/host/rooms`, tag: 'host', summary: 'Phòng của chủ nhà: tìm theo tên, lọc homestay/trạng thái/loại, sắp xếp; meta.summary = tổng/đang mở/tạm ngưng', auth: 'host|admin', query: hostRoomsQuery },

  { method: 'get', path: `${V1}/approvals`, tag: 'approvals', summary: 'Hàng đợi duyệt (host: của mình, admin: tất cả)', auth: 'host|admin', query: listApprovalsQuery },
  { method: 'post', path: `${V1}/approvals/{id}/approve`, tag: 'approvals', summary: 'Duyệt yêu cầu', auth: 'host|admin', params: idParams, errors: ['409 APPROVAL_DECIDED'] },
  { method: 'post', path: `${V1}/approvals/{id}/reject`, tag: 'approvals', summary: 'Từ chối yêu cầu', auth: 'host|admin', params: idParams, body: decisionSchema, errors: ['409 APPROVAL_DECIDED'] },

  { method: 'post', path: `${V1}/reviews`, tag: 'reviews', summary: 'Khách đánh giá đơn đã hoàn thành (mỗi đơn một lần)', auth: 'guest', body: createReviewSchema, status: 201, errors: ['400 BOOKING_NOT_COMPLETED', '409 REVIEW_EXISTS'] },
  { method: 'get', path: `${V1}/stats/host`, tag: 'stats', summary: 'Doanh thu, số đơn, công suất phòng theo tháng (đơn confirmed + completed; tối đa 366 ngày)', auth: 'host|admin', query: hostStatsRange },

  { method: 'get', path: `${V1}/knowledge-docs`, tag: 'knowledge-docs', summary: 'Danh sách tài liệu tri thức', auth: 'admin', query: listKnowledgeDocsQuery },
  { method: 'get', path: `${V1}/knowledge-docs/{id}`, tag: 'knowledge-docs', summary: 'Chi tiết tài liệu', auth: 'admin', params: idParams },
  { method: 'post', path: `${V1}/knowledge-docs`, tag: 'knowledge-docs', summary: 'Tạo tài liệu (re-index kb:{id})', auth: 'admin', body: createKnowledgeDocSchema, status: 201 },
  { method: 'patch', path: `${V1}/knowledge-docs/{id}`, tag: 'knowledge-docs', summary: 'Sửa tài liệu', auth: 'admin', params: idParams, body: updateKnowledgeDocSchema },
  { method: 'delete', path: `${V1}/knowledge-docs/{id}`, tag: 'knowledge-docs', summary: 'Xóa tài liệu', auth: 'admin', params: idParams },
  { method: 'get', path: `${V1}/admin/chat-logs`, tag: 'admin', summary: 'Log hội thoại (lọc theo feedback, intent)', auth: 'admin', query: listChatLogsQuery },
  { method: 'post', path: `${V1}/admin/reindex`, tag: 'admin', summary: 'Re-index toàn bộ (gọi ai-service /ingest/full); 502 AI_UNAVAILABLE nếu ai-service không chạy', auth: 'admin', status: 202, errors: ['502 AI_UNAVAILABLE'] },
  { method: 'get', path: `${V1}/admin/stats`, tag: 'admin', summary: 'Số liệu tổng quan: người dùng, homestay đang đăng, đơn và doanh thu tháng này, đơn 30 ngày, yêu cầu chờ duyệt', auth: 'admin' },
  { method: 'get', path: `${V1}/admin/users`, tag: 'admin', summary: 'Danh sách người dùng (tìm tên/email, lọc vai trò, trạng thái)', auth: 'admin', query: listUsersQuery },
  { method: 'post', path: `${V1}/admin/users/{id}/lock`, tag: 'admin', summary: 'Khóa tài khoản (bắt buộc lý do); không khóa được admin', auth: 'admin', params: idParams, body: requiredReasonSchema, errors: ['403 FORBIDDEN', '404 NOT_FOUND'] },
  { method: 'post', path: `${V1}/admin/users/{id}/unlock`, tag: 'admin', summary: 'Mở khóa tài khoản', auth: 'admin', params: idParams, errors: ['404 NOT_FOUND'] },
  { method: 'get', path: `${V1}/admin/homestays`, tag: 'admin', summary: 'Danh sách homestay toàn hệ thống (state: published | pending_review | admin_hidden | deleted)', auth: 'admin', query: listAdminHomestaysQuery },
  { method: 'post', path: `${V1}/admin/homestays/{id}/hide`, tag: 'admin', summary: 'Admin ẩn homestay (bắt buộc lý do); 409 nếu chủ nhà đã xóa', auth: 'admin', params: idParams, body: requiredReasonSchema, errors: ['404 NOT_FOUND', '409 INVALID_STATUS'] },
  { method: 'post', path: `${V1}/admin/homestays/{id}/unhide`, tag: 'admin', summary: 'Bỏ ẩn homestay; 409 nếu không bị admin ẩn', auth: 'admin', params: idParams, errors: ['404 NOT_FOUND', '409 INVALID_STATUS'] },
  { method: 'get', path: `${V1}/admin/bookings`, tag: 'admin', summary: 'Tra cứu đơn (mã đơn / email khách, trạng thái, khoảng ngày nhận phòng, đơn sắp tới của chủ nhà bị khóa)', auth: 'admin', query: listAdminBookingsQuery },
  { method: 'get', path: `${V1}/admin/bookings/{id}`, tag: 'admin', summary: 'Chi tiết đơn', auth: 'admin', params: idParams, errors: ['404 NOT_FOUND'] },
  { method: 'post', path: `${V1}/admin/bookings/{id}/cancel`, tag: 'admin', summary: 'Admin hủy đơn pending/confirmed (bắt buộc lý do)', auth: 'admin', params: idParams, body: requiredReasonSchema, errors: ['404 NOT_FOUND', '409 INVALID_STATUS'] },
  { method: 'get', path: `${V1}/admin/reviews`, tag: 'admin', summary: 'Danh sách đánh giá (lọc số sao, đang hiện / đã ẩn)', auth: 'admin', query: listAdminReviewsQuery },
  { method: 'post', path: `${V1}/admin/reviews/{id}/hide`, tag: 'admin', summary: 'Ẩn đánh giá vi phạm (bắt buộc lý do); không tính vào điểm', auth: 'admin', params: idParams, body: requiredReasonSchema, errors: ['404 NOT_FOUND', '409 INVALID_STATUS'] },
  { method: 'post', path: `${V1}/admin/reviews/{id}/unhide`, tag: 'admin', summary: 'Hiện lại đánh giá', auth: 'admin', params: idParams, errors: ['404 NOT_FOUND', '409 INVALID_STATUS'] },

  { method: 'get', path: '/internal/docs', tag: 'internal', summary: 'SourceDoc[] cho ai-service (homestayId | docIds | toàn bộ)', auth: 'service', query: internalDocsQuery },
  { method: 'post', path: '/internal/docs/indexed', tag: 'internal', summary: 'ai-service báo các tài liệu đã index', auth: 'service', body: markIndexedSchema },
  { method: 'post', path: '/internal/chat-logs', tag: 'internal', summary: 'ai-service ghi log hội thoại', auth: 'service', body: createChatLogSchema, status: 201 },
  { method: 'patch', path: '/internal/chat-logs/{id}/feedback', tag: 'internal', summary: 'Ghi 👍/👎', auth: 'service', params: idParams, body: feedbackSchema },
];

const errorSchema = z.object({ error: z.object({ code: z.string(), message: z.string() }) }).openapi('Error');

function securityFor(auth: Auth): Record<string, string[]>[] | undefined {
  if (auth === 'public') return undefined;
  if (auth === 'service') return [{ serviceKey: [] }];
  if (auth === 'optional') return [{}, { bearerAuth: [] }];
  return [{ bearerAuth: [] }];
}

let cached: ReturnType<OpenApiGeneratorV3['generateDocument']> | undefined;

export function buildOpenApiDocument() {
  if (cached) return cached;
  const registry = new OpenAPIRegistry();
  registry.registerComponent('securitySchemes', 'bearerAuth', { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' });
  registry.registerComponent('securitySchemes', 'serviceKey', { type: 'apiKey', in: 'header', name: 'X-Service-Key' });
  registry.register('Error', errorSchema);

  for (const e of endpoints) {
    const status = e.status ?? 200;
    const roleNote = e.auth === 'public' || e.auth === 'optional' || e.auth === 'service' ? '' : ` — vai trò: ${e.auth}`;
    registry.registerPath({
      method: e.method,
      path: e.path,
      tags: [e.tag],
      summary: e.summary,
      description: `${e.summary}${roleNote}${e.errors?.length ? `\n\nLỗi nghiệp vụ: ${e.errors.join(', ')}` : ''}`,
      security: securityFor(e.auth),
      request: {
        ...(e.params ? { params: e.params } : {}),
        ...(e.query ? { query: e.query as z.AnyZodObject } : {}),
        ...(e.body ? { body: { content: { 'application/json': { schema: e.body } } } } : {}),
      },
      responses: {
        [status]: { description: 'Thành công: `{ data, meta? }`' },
        400: { description: 'VALIDATION_ERROR hoặc lỗi nghiệp vụ', content: { 'application/json': { schema: errorSchema } } },
        ...(e.auth !== 'public' ? { 401: { description: 'UNAUTHORIZED' } } : {}),
      },
    });
  }

  cached = new OpenApiGeneratorV3(registry.definitions).generateDocument({
    openapi: '3.0.3',
    info: {
      title: 'Homestay backend API',
      version: '1.0.0',
      description: 'API nghiệp vụ mà web và trợ lý AI gọi. Thành công `{data, meta?}`, lỗi `{error:{code,message}}`.',
    },
    servers: [{ url: '/' }],
  });
  return cached;
}

type Layer = {
  route?: { path: string; methods: Record<string, boolean> };
  name: string;
  handle: Router & { stack?: Layer[] };
  regexp: RegExp;
};

/** Mount path of a router layer, recovered from Express 4's compiled regexp (static mounts only). */
function mountPath(layer: Layer): string {
  return layer.regexp.source
    .replace('^', '')
    .replace('\\/?(?=\\/|$)', '')
    .replace(/\\\//g, '/');
}

/** Every "METHOD /path" served by the app, with Express params rewritten to OpenAPI {param}. */
export function listRoutes(app: Express): string[] {
  const out: string[] = [];
  const walk = (stack: Layer[], prefix: string) => {
    for (const layer of stack) {
      if (layer.route) {
        const path = (prefix + layer.route.path).replace(/:(\w+)/g, '{$1}').replace(/\/$/, '') || '/';
        for (const m of Object.keys(layer.route.methods)) out.push(`${m.toUpperCase()} ${path}`);
      } else if (layer.name === 'router' && layer.handle.stack) {
        walk(layer.handle.stack, prefix + mountPath(layer));
      }
    }
  };
  walk((app as unknown as { _router: { stack: Layer[] } })._router.stack, '');
  return out.filter((r) => r.includes(' /api/') || r.includes(' /internal/'));
}
