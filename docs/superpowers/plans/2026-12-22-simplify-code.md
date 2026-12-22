# Đơn giản hóa code cho dễ đọc

**Mục tiêu:** một sinh viên đọc mỗi file một lượt là hiểu. Chức năng, API và giao diện giữ nguyên.

**Nhánh:** `refactor/simplify-code`, tách từ `fix/clean-code-review-bugs`.

## Vì sao làm từng bước nhỏ

- Viết lại từ đầu: dễ sinh lỗi mới, khó kiểm tra.
- Chỉ thêm chú thích: code vẫn rối.
- **Đã chọn:** sửa từng bước, mỗi bước một commit, test đạt mới làm tiếp.

## Quy tắc viết code

1. Tên biến đầy đủ (`query`, `booking`), không dùng một chữ cái, trừ hàm một dòng như `rooms.map((r) => r.id)`.
2. Dùng `if` thay cho `? :` lồng nhau.
3. Mỗi hàm làm một việc, mỗi file một chủ đề.
4. Chú thích ngắn bằng tiếng Việt, nói *vì sao* chứ không lặp lại code.
5. Không thêm thư viện mới.

## Các bước

### Backend
- [x] 1. Bộ lọc danh sách viết bằng `if` / giá trị `undefined`; bỏ `as never` trong controller.
- [x] 2. Tách `booking.service.ts`: đặt/sửa đơn, xem danh sách, chủ nhà xử lý đơn, hủy đơn.
- [x] 3. Không truyền `notifier` qua từng hàm nữa; mọi controller viết cùng một kiểu.
- [x] 4. Chuyển `listRoutes`, `mountPath` khỏi `openapi.ts` sang thư mục test.

### AI service
- [x] 5. Tách `agent/nodes.py` theo nhánh của đồ thị.
- [x] 6. Một bảng duy nhất cho nhãn và cờ "cần xác nhận" của công cụ; gộp `extra.py`.
- [x] 7. Tách `api/stream.py`: đổi sự kiện và chạy đồ thị.

### Frontend
- [x] 8. Gộp quy tắc ngày ở vào `lib/stay.ts`.
- [x] 9. Gom `queryKey` vào `lib/queryKeys.ts`.
- [x] 10. Chia nhỏ `BookingPanel`, `HostRoomsPage`, `HomestayDetailPage`, `SearchPage`; tách phần gọi API khỏi phần giao diện. Làm thêm: `Layout`, `HostBookingsPage`, `AdminBookingsPage`, `HostOverviewPage`.

## Phần khó nhưng phải giữ (chỉ thêm giải thích)

- Khóa phòng khi đặt (`withRoomLock`): hai người không đặt trùng.
- Bước xác nhận trước khi AI ghi dữ liệu (`confirm_gate`).
- Đọc lại trạng thái chat từ Redis (`as_model`).
- Hủy lượt chat khi người dùng thoát (`_in_own_task`).

## Kiểm tra sau mỗi bước

- backend: `npm run typecheck`, `npx jest --runInBand`
- ai-service: `uv run ruff check . ../eval`, `uv run pytest -m "not integration"`
- frontend: `npm run build`, `npm run lint`, `npx vitest run`

Mốc trước khi sửa: backend 260 test, ai-service 248 test, frontend 251 test, tất cả đạt.
