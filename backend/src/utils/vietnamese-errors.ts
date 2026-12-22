import type { ZodErrorMap, ZodIssue, ZodIssueOptionalMessage } from 'zod';

/** Tên tiếng Việt của các trường mà người dùng tự nhập. Trường không có ở đây thì giữ tên gốc. */
const FIELD_NAMES: Record<string, string> = {
  name: 'Tên',
  email: 'Email',
  password: 'Mật khẩu',
  currentPassword: 'Mật khẩu hiện tại',
  newPassword: 'Mật khẩu mới',
  phone: 'Số điện thoại',
  province: 'Tỉnh / điểm đến',
  district: 'Quận / huyện',
  address: 'Địa chỉ',
  description: 'Mô tả',
  houseRules: 'Nội quy',
  cancellationPolicy: 'Chính sách hủy',
  checkInTime: 'Giờ nhận phòng',
  checkOutTime: 'Giờ trả phòng',
  roomType: 'Loại phòng',
  capacity: 'Số khách',
  numGuests: 'Số khách',
  pricePerNight: 'Giá mỗi đêm',
  weekendPrice: 'Giá cuối tuần',
  minPrice: 'Giá từ',
  maxPrice: 'Giá đến',
  areaM2: 'Diện tích',
  checkIn: 'Ngày nhận phòng',
  checkOut: 'Ngày trả phòng',
  note: 'Ghi chú',
  reason: 'Lý do',
  rating: 'Số sao',
  comment: 'Nhận xét',
  reply: 'Câu trả lời',
  title: 'Tiêu đề',
  docType: 'Loại tài liệu',
  content: 'Nội dung',
  source: 'Nguồn',
  q: 'Từ khóa tìm kiếm',
};

const formatNumber = (value: number | bigint) => value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

function tooSmall(issue: Extract<ZodIssueOptionalMessage, { code: 'too_small' }>): string {
  if (issue.type === 'string') return issue.minimum === 1 ? 'không được để trống' : `cần ít nhất ${issue.minimum} ký tự`;
  if (issue.type === 'array') return `cần ít nhất ${issue.minimum} mục`;
  return issue.inclusive ? `phải từ ${formatNumber(issue.minimum)} trở lên` : `phải lớn hơn ${formatNumber(issue.minimum)}`;
}

function tooBig(issue: Extract<ZodIssueOptionalMessage, { code: 'too_big' }>): string {
  if (issue.type === 'string') return `tối đa ${formatNumber(issue.maximum)} ký tự`;
  if (issue.type === 'array') return `tối đa ${issue.maximum} mục`;
  return `tối đa ${formatNumber(issue.maximum)}`;
}

function wrongType(issue: Extract<ZodIssueOptionalMessage, { code: 'invalid_type' }>): string {
  if (issue.received === 'undefined' || issue.received === 'null') return 'chưa nhập';
  return issue.expected === 'number' || issue.expected === 'integer' ? 'phải là số' : 'không hợp lệ';
}

/** Đổi lỗi của zod sang tiếng Việt. Lỗi đã viết sẵn câu tiếng Việt trong schema thì zod giữ nguyên câu đó. */
export const vietnameseErrorMap: ZodErrorMap = (issue) => {
  if (issue.code === 'too_small') return { message: tooSmall(issue) };
  if (issue.code === 'too_big') return { message: tooBig(issue) };
  if (issue.code === 'invalid_type') return { message: wrongType(issue) };
  return { message: 'không hợp lệ' };
};

/** "Tên: không được để trống". */
export function describeIssue(issue: ZodIssue): string {
  const field = String(issue.path[issue.path.length - 1] ?? '');
  return field ? `${FIELD_NAMES[field] ?? field}: ${issue.message}` : issue.message;
}
