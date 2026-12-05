# Admin quản trị hệ thống — Thiết kế

Ngày: 2026-12-05

## Mục đích và lý do

Hiện admin chỉ có ba việc: duyệt homestay mới, xem log chat AI và quản lý tài liệu AI. Nếu chạy thật thì còn thiếu những việc cơ bản: không khóa được tài khoản gian lận (ai cũng tự đăng ký làm chủ nhà được), không ẩn được homestay hay đánh giá vi phạm, không tra cứu hay xử lý được đơn khi khách và chủ nhà tranh chấp, và không có số liệu toàn hệ thống.

Mục tiêu chính là **bảo vệ đồ án**: hội đồng phải thấy rõ có ba vai trò, và admin có khu quản trị riêng, mạch lạc. Mục tiêu phụ là **nếu được thì chạy thật**: các thao tác phải đúng nghiệp vụ, không cho sửa thẳng vào dữ liệu.

## Mục tiêu

- Có khu `/admin` riêng với menu bên trái: Tổng quan · Người dùng · Homestay · Đơn đặt · Đánh giá · Duyệt · Chat AI · Tài liệu AI.
- Mỗi mục gồm một bảng danh sách có tìm kiếm, lọc và phân trang, cộng một hoặc hai thao tác nghiệp vụ.
- Mọi thao tác "mạnh tay" (khóa tài khoản, ẩn nội dung, hủy đơn) đều bắt nhập lý do và có hiệu lực ngay.

## Không làm

- Xóa tài khoản hay xóa đánh giá. Chỉ khóa hoặc ẩn, để còn lịch sử đối chiếu.
- Admin sửa nội dung homestay hay phòng (việc của chủ nhà). Admin tạo tài khoản. Phân quyền nhiều cấp admin.
- Thanh toán, hoàn tiền, hoa hồng. Gửi email thông báo.
- Nhật ký thao tác admin (audit log) riêng. Lý do được lưu ngay trên bản ghi bị tác động.

## Không được để xảy ra (anti-goals)

- Một thao tác admin đưa dữ liệu vào trạng thái sai nghiệp vụ, ví dụ hủy đơn đã trả phòng hoặc đổi trạng thái tùy ý.
- Người bị khóa vẫn dùng tiếp được bằng token cũ.
- Khu admin trông lệch hẳn với giao diện "Biển sâu" hiện có.

## Ràng buộc

- Stack hiện tại: Express + Prisma + MySQL ở backend; React + Vite + Tailwind + React Query ở frontend; giao diện "Biển sâu" với font Be Vietnam Pro.
- `requireAuth` đã đọc lại người dùng từ database ở mỗi request ([auth.middleware.ts](../../../backend/src/middlewares/auth.middleware.ts)), nên kiểm tra trạng thái khóa có thể đặt ngay tại đó.
- Dữ liệu cho AI được đồng bộ qua `Notifier` (`syncHomestay`). Thao tác nào làm thay đổi homestay hoặc phòng mà khách nhìn thấy thì phải gọi đồng bộ, để trợ lý AI không gợi ý homestay đã ẩn.
- Thay đổi cấu trúc database đi bằng migration Prisma; dữ liệu seed vẫn phải chạy được.

## Các cách đã cân nhắc

1. **Khu admin riêng, kèm API `/api/v1/admin/...` (đã chọn).** Hội đồng thấy rõ vai trò admin tách khỏi chủ nhà, và khi chạy thật quyền hạn cũng rạch ròi. Tốn công nhất, khoảng 5 trang mới.
2. **Mở các trang `/host/*` cho admin dùng.** Nhanh nhất vì API chủ nhà vốn đã cho admin xem toàn bộ dữ liệu. Bị loại vì admin sẽ thấy lịch phòng và check-in/check-out của cả hệ thống trộn vào một chỗ, demo trông yếu.
3. **Gắn thư viện CRUD dựng sẵn (AdminJS).** Bị loại vì giao diện lệch thiết kế, và thư viện cho sửa thẳng vào dữ liệu, bỏ qua các quy tắc nghiệp vụ.

Người dùng đã chọn cách 1.

## Thiết kế (đã thống nhất)

### Khung giao diện

- Các trang `/admin/*` dùng layout riêng: sidebar bên trái gồm 8 mục trên, mục Duyệt có badge đếm số yêu cầu đang chờ. Vẫn được bảo vệ bằng `RequireRole roles={['admin']}`.
- Ba trang hiện có (`/admin/approvals`, `/admin/chat-logs`, `/admin/knowledge`) chuyển vào khung này, chức năng giữ nguyên.
- Sau khi đăng nhập, admin vào thẳng `/admin`, tức trang Tổng quan.

### 1. Tổng quan (`/admin`)

- 4 ô số liệu: tổng người dùng (tách khách / chủ nhà), số homestay đang đăng, số đơn trong tháng này, doanh thu tháng này.
- Biểu đồ số đơn theo ngày trong 30 ngày gần nhất.
- Số yêu cầu đang chờ duyệt, có liên kết sang trang Duyệt.

### 2. Người dùng (`/admin/users`)

- Bảng gồm: tên, email, SĐT, vai trò, trạng thái, ngày tạo. Tìm theo tên hoặc email; lọc theo vai trò và trạng thái.
- Thao tác **Khóa** (bắt buộc nhập lý do) và **Mở khóa**.
- Database: thêm vào `User` các trường `status` (`active` | `locked`, mặc định `active`), `lockedReason`, `lockedAt`.
- Tài khoản bị khóa:
  - Đăng nhập thì nhận lỗi 403 kèm thông báo "Tài khoản đã bị khóa: <lý do>".
  - Mọi request có token đều bị chặn ngay ở `requireAuth` / `optionalAuth`.
  - Nếu là chủ nhà, homestay của họ không còn hiện ở tìm kiếm, trang chi tiết công khai và trợ lý AI, cho đến khi được mở khóa. Trạng thái của từng homestay **không bị đổi**, nên mở khóa xong mọi thứ trở lại như cũ.
- Admin không khóa được chính mình, cũng không khóa được admin khác.

### 3. Homestay (`/admin/homestays`)

- Bảng toàn hệ thống: tên, chủ nhà, tỉnh, số phòng, trạng thái, điểm đánh giá, ngày tạo. Tìm theo tên; lọc theo trạng thái và tỉnh. Homestay chủ nhà đã xóa (`hidden`, mọi phòng đã có `deletedAt`) mang nhãn "Chủ nhà đã xóa", lọc được và không có thao tác.
- **Ẩn của admin tách riêng khỏi `status`.** Trong code, `hidden` đang có nghĩa là chủ nhà đã xóa homestay (`deleteHomestay`), nên admin không dùng lại trạng thái này. `Homestay` có thêm `adminHiddenAt` và `adminHiddenReason`. Homestay chỉ hiện công khai (tìm kiếm, trang chi tiết, AI, đặt mới) khi `status = published`, `adminHiddenAt` rỗng **và** chủ nhà không bị khóa. Giống cách làm với tài khoản bị khóa, `status` không bị đổi, nên bỏ ẩn xong mọi thứ trở lại như cũ.
- Thao tác **Ẩn** (bắt buộc nhập lý do) và **Bỏ ẩn**, chỉ áp dụng cho homestay chưa bị chủ nhà xóa. Việc duyệt đăng homestay `pending_review` vẫn làm ở trang Duyệt. Chủ nhà không tự bỏ ẩn được.
- Mỗi lần ẩn hoặc bỏ ẩn đều gọi `notifier.syncHomestay`.
- Ở trang quản lý của chủ nhà, homestay đó có nhãn "Bị admin ẩn: <lý do>".
- Bấm vào tên thì mở trang chi tiết homestay, vì trang đó đã cho admin xem cả homestay đang ẩn.

### 4. Đơn đặt (`/admin/bookings`)

- Bảng: mã đơn, khách (tên, email), homestay / phòng, ngày nhận và trả phòng, số khách, tổng tiền, trạng thái, ngày tạo. Tìm theo mã đơn hoặc email khách; lọc theo trạng thái và khoảng ngày nhận phòng.
- Xem chi tiết đơn: thêm ghi chú của khách, lý do trạng thái, thời điểm nhận và trả phòng.
- Thao tác **Hủy đơn** (bắt buộc nhập lý do):
  - Chỉ áp dụng cho đơn `pending` hoặc `confirmed`. Đơn `checked_in`, `completed`, `cancelled` hoặc `rejected` thì không có nút hủy, và API trả 409.
  - Kết quả: đơn chuyển sang `cancelled`, `statusReason` được ghi là "Admin hủy: <lý do>". Dùng cập nhật có điều kiện theo trạng thái cũ, giống hàm `transition` hiện có, để không bị ghi đè khi có thao tác đồng thời.
  - Yêu cầu `late_cancellation` đang chờ của đơn đó (nếu có) chuyển sang `rejected`, kèm ghi chú rằng đơn đã được admin hủy.
  - Không áp dụng chính sách hủy và không xử lý tiền.

### Đơn sắp tới khi ẩn homestay hoặc khóa chủ nhà (người dùng đã chọn)

- Đơn sắp tới (`pending`/`confirmed`) **được giữ nguyên**. Ẩn hoặc khóa chỉ chặn đơn mới và gỡ homestay khỏi tìm kiếm; khách đã đặt vẫn đến ở bình thường. Không trả 409, không tự động hủy.
- Homestay bị ẩn: chủ nhà vẫn xác nhận và check-in/check-out đơn như thường ở trang quản lý của họ.
- Chủ nhà bị khóa: họ không đăng nhập được, nên admin xử lý các đơn đó bằng nút **Hủy đơn**. Trang Đơn đặt có thêm bộ lọc "Đơn sắp tới của chủ nhà bị khóa" để tìm nhanh các đơn này.

### 5. Đánh giá (`/admin/reviews`)

- Bảng: số sao, nội dung (rút gọn), khách, homestay, ngày tạo, trạng thái. Lọc theo số sao và trạng thái.
- Thao tác **Ẩn** (bắt buộc nhập lý do) và **Hiện lại**.
- Database: thêm vào `Review` các trường `hiddenAt` và `hiddenReason`. Đánh giá bị ẩn không hiện công khai và không được tính vào điểm trung bình ở `rating.service`. Ẩn hoặc hiện thì gọi `syncHomestay` cho homestay tương ứng.

### API

Tất cả nằm dưới `/api/v1/admin`, có `requireAuth` và `requireRole('admin')`, input được validate bằng zod như các route hiện có, danh sách phân trang theo `utils/pagination`.

| Method | Path | Việc |
|---|---|---|
| GET | `/stats` | số liệu trang Tổng quan |
| GET | `/users` | danh sách người dùng + lọc |
| POST | `/users/:id/lock` `{reason}` | khóa |
| POST | `/users/:id/unlock` | mở khóa |
| GET | `/homestays` | danh sách homestay + lọc |
| POST | `/homestays/:id/hide` `{reason}` | ẩn |
| POST | `/homestays/:id/unhide` | bỏ ẩn |
| GET | `/bookings` | danh sách đơn + lọc |
| GET | `/bookings/:id` | chi tiết đơn |
| POST | `/bookings/:id/cancel` `{reason}` | admin hủy đơn |
| GET | `/reviews` | danh sách đánh giá + lọc |
| POST | `/reviews/:id/hide` `{reason}` | ẩn |
| POST | `/reviews/:id/unhide` | hiện lại |

Cập nhật OpenAPI (`openapi.ts`) cho các route mới.

## Quyết định của người viết (người dùng có thể sửa)

- Ẩn của admin dùng các trường riêng `adminHiddenAt` và `adminHiddenReason`, không đụng tới `status` (vì `hidden` đang có nghĩa là chủ nhà đã xóa). Chủ nhà thấy lý do ẩn trên trang quản lý của mình.
- Trang Tổng quan: "số đơn trong tháng" và biểu đồ 30 ngày đếm theo **ngày tạo đơn**, tính mọi trạng thái. Doanh thu tính theo ngày nhận phòng (xem dưới).
- Tài khoản bị khóa: lỗi 403 chỉ trả về sau khi mật khẩu đã đúng. Khi gặp lỗi này, frontend tự đăng xuất. Homestay của chủ nhà bị khóa không nhận đơn mới.
- Đánh giá đã được gửi sang AI (doc-builder có đưa review vào), nên ẩn hoặc bỏ ẩn đánh giá phải gọi `syncHomestay`.
- Admin không khóa được admin khác. Đơn giản và đủ an toàn cho một hệ thống chỉ có một admin.
- Doanh thu tháng tính bằng tổng `totalPrice` của các đơn `confirmed`, `checked_in` và `completed` có ngày nhận phòng trong tháng.

## Để người xây quyết

- Bố cục chi tiết, component bảng, cách hiện hộp nhập lý do (modal hay inline).
- Thư viện vẽ biểu đồ: ưu tiên thứ đã có trong dự án, không thì SVG tự vẽ.
- Cách tách file service và controller (`admin-*.service.ts` hoặc mở rộng service hiện có).
- Kiểm thử: test API cho các luật nghiệp vụ (khóa chặn token, hủy đơn sai trạng thái trả 409, review ẩn không tính điểm), test component cho mỗi trang mới theo kiểu các test hiện có.
