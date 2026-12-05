# Landing page, gọn thông tin phòng, font tiếng Việt: thiết kế

Ngày: 2026-12-05 · Phạm vi: chỉ frontend (`frontend/`), không đổi backend.

## Vì sao

Sau bản "Biển sâu" (spec 2026-12-04), người dùng thấy khi mở trang chủ thì **không biết làm gì trong 10 giây đầu**, chắc chỉ bấm vào chatbot. Lý do là phần phòng có quá nhiều thông tin. `/` hiện là trang tìm phòng (hero + 8 điểm đến + chip tiện ích + bộ lọc gập + lưới 30 thẻ phòng, mỗi thẻ 7 dòng). Người dùng muốn ba điều:

1. Trang chủ là một landing page đẹp, ấn tượng, dẫn người xem đi từng bước, có animation đẹp và chuyên nghiệp.
2. Dễ dùng, bớt thông tin. Những thông tin mà trang đặt phòng nào cũng có (giá, tổng tiền, đánh giá, vị trí, chính sách hủy, giờ nhận/trả phòng, còn phòng hay không) phải hiển thị rõ.
3. Font phù hợp hơn với tiếng Việt. Playfair Display làm dấu chồng (Ở, ẩ, ỗ) bị chật ở cỡ lớn.

Người dùng chính vẫn là khách tìm và đặt phòng. Trang cũng phải gây ấn tượng khi demo.

## Mục tiêu / Không làm / Thất bại nếu

- **Mục tiêu:** người mới vào thấy ngay ô tìm kiếm và biết bấm vào đâu. Trang chủ dẫn từ khám phá điểm đến, qua Đức, tới đặt phòng. Thẻ phòng và khung đặt phòng đủ thông tin để quyết định mà không cần cuộn hay đọc nhiều.
- **Không làm:** đổi backend/API. Thêm tính năng mới (lưu phòng ♡, ưu đãi/điểm thưởng, bản đồ). Đổi bảng màu "Biển sâu" (giữ quy tắc mệnh Thủy: xanh navy/biển + bạc/trắng, không lấy màu đất/nâu/cam/xanh lá làm màu chính hay màu nhấn). Đổi các trang host/admin, ngoài phần chịu ảnh hưởng của font.
- **Thất bại nếu:** animation lòe loẹt, giật hoặc làm chậm trang. Trang chủ lại thành bức tường chữ. Người muốn tìm phòng ngay phải cuộn mới thấy ô tìm. Ẩn mất thông tin cần để quyết định (giá, chính sách hủy). Mất chức năng đang có (lọc, hỏi Đức, đặt phòng).

## Các hướng đã cân nhắc

**Bố cục trang chủ** (người dùng xem mockup rồi chọn):
- A. Tìm kiếm trước (kiểu Booking/Airbnb): dễ dùng nhưng ít ấn tượng.
- B. Kể chuyện theo cuộn: ấn tượng khi demo, nhưng người muốn tìm phòng ngay phải cuộn.
- **C. Kết hợp (đã chọn):** hero có thanh tìm kiếm như A, cuộn xuống là phần kể chuyện gọn lại của B.

**Cách làm animation** (người dùng chọn cách 1):
- **1. CSS keyframes/transition + một hook IntersectionObserver nhỏ (đã chọn):** không thêm thư viện. Quy tắc `prefers-reduced-motion` sẵn có trong `index.css` tự áp dụng. Không làm được parallax/ghim theo cuộn, nhưng hướng C không cần.
- 2. Motion (Framer Motion): mượt hơn nhưng thêm khoảng 30–40KB và phải giả lập thêm trong test. Có thể thêm sau nếu cần.
- 3. GSAP ScrollTrigger: hợp với hướng B, quá mức cần cho C.

## Những gì người dùng đã quyết định

### 1. Trang chủ `/`: landing page (hướng C)

Thứ tự từ trên xuống:

1. **Hero:** ảnh lớn (Hạ Long, `HERO_IMAGE`), khẩu hiệu "Ở như người bản địa" và một dòng phụ. **Thanh tìm kiếm** gồm: Đi đâu? (chọn trong 8 tỉnh), Nhận phòng / Trả phòng, Số khách, nút **Tìm**. Bấm Tìm sẽ chuyển sang trang Tìm phòng, mang theo các giá trị đã nhập trong query. Có một lối phụ nhỏ "hoặc hỏi Đức" để mở drawer Đức.
2. **Điểm đến:** 8 thẻ ảnh. Bấm một thẻ sẽ sang trang Tìm phòng, đã lọc sẵn tỉnh đó.
3. **Gặp Đức, hướng dẫn viên AI:** avatar Đức, một câu giới thiệu, 2–3 câu hỏi mẫu. Bấm câu hỏi mẫu gọi `ask(câu hỏi)` để mở drawer.
4. **3 bước đặt phòng:** Tìm / hỏi Đức → Chọn phòng → Chủ nhà xác nhận.
5. **Được yêu thích:** 3–6 thẻ phòng (dùng thẻ gọn ở mục 3 bên dưới) và link "Xem tất cả".
6. **Khối kêu gọi cuối trang:** "Hành trình tiếp theo của bạn" + nút "Bắt đầu tìm" dẫn sang trang Tìm phòng.

**Animation** (đề xuất của Claude, người dùng chọn hướng "vừa đủ, chuyên nghiệp"):
- Khi tải trang: chữ và thanh tìm kiếm trên hero hiện mượt lên (fade + trượt nhẹ, các dòng nối tiếp nhau). Ảnh nền zoom rất chậm (kiểu Ken Burns).
- Khi cuộn: mỗi phần hiện dần và trượt lên lúc vào màn hình. Các thẻ trong cùng một phần hiện lần lượt.
- Khi rê chuột: ảnh thẻ phóng nhẹ, thẻ nhô lên nhẹ.
- Tắt hết khi bật `prefers-reduced-motion` (quy tắc sẵn có). Nội dung phải hiển thị đầy đủ cả khi animation không chạy, kể cả trong jsdom/test và trình duyệt không hỗ trợ IntersectionObserver.

### 2. Trang Tìm phòng riêng

Lưới phòng, chip tiện ích, bộ lọc ngày/khách/giá và trạng thái rỗng "Nhờ Đức tìm giúp" chuyển từ `/` sang trang mới. Các tham số query giữ nguyên định dạng (`lib/filters.ts`). Mục menu "Tìm phòng" trỏ sang trang mới. Link điểm đến ở footer cũng trỏ sang đó.

### 3. Thẻ phòng gọn (trong kết quả tìm kiếm và mục "Được yêu thích")

**Mỗi thẻ là một phòng** (người dùng chọn). Dữ liệu vẫn lấy như hiện tại từ `/rooms/search`, vì bộ lọc khách/ngày/giá tính theo phòng. Riêng mục "Được yêu thích" trên trang chủ chỉ lấy **phòng tốt nhất của mỗi homestay** để không bị trùng.

- Ảnh lớn hơn. **Điểm sao của phòng đặt trên ảnh** dạng huy hiệu ("★ 4,8", hoặc "Mới" nếu chưa có đánh giá).
- Dòng 1: **tên phòng** (đậm, một dòng).
- Dòng 2: tên homestay · tỉnh · tối đa N khách (màu chữ phụ).
- Dòng 3: **giá/đêm nổi bật** (giá thường). Khi có ngày thì thêm "· tổng X".
- Bỏ khỏi thẻ: tên phòng dài riêng một dòng, số lượt đánh giá, danh sách tiện ích, district. **Không** có nút ♡ (chưa có tính năng lưu).

### 4. Trang chi tiết homestay

**Khung đặt phòng bên phải (sticky):**
- Giá/đêm to, ★ điểm · số đánh giá, tên phòng đang chọn · tối đa N khách.
- Ô ngày/khách gộp thành một khối (Nhận phòng | Trả phòng / Số khách).
- Dòng trạng thái "✓ Còn phòng những ngày này", hoặc báo lỗi/hết phòng như hiện tại.
- Nút **Đặt phòng**, dưới nút có dòng nhỏ "Chưa trừ tiền, chủ nhà xác nhận đơn".
- Bảng tiền: "N đêm" và **Tổng** (lấy `totalPrice` từ API availability). Không ghi "giá × N", vì backend tính giá cuối tuần riêng cho đêm thứ Sáu và thứ Bảy (`backend/src/utils/pricing.ts`). Nếu phòng có `weekendPrice` thì thêm một dòng nhỏ "Cuối tuần (T6, T7): X/đêm". *(Claude quyết định.)*
- Điểm ★ trong khung là điểm của homestay (`Room` không có rating riêng).
- Hai nhãn: chính sách hủy (lấy đúng từ `POLICY_LABELS` của homestay, ví dụ "Hủy miễn phí trước 5 ngày") và "Nhận HH:MM · Trả HH:MM".
- "Ghi chú cho chủ nhà" thu gọn thành link nhỏ, bấm vào mới hiện ô nhập.
- **Ai cũng chọn được ngày/khách, xem "Còn phòng" và Tổng.** Khi đó `BookingForm` tách thành phần xem giá/phòng trống (dùng chung) và phần gửi đơn (chỉ khách đã đăng nhập). *(Claude quyết định.)*
  - Khách chưa đăng nhập thấy nút "Đăng nhập để đặt". Link này mang theo ngày đã chọn qua `/login?next=/homestays/:id?checkIn=…&checkOut=…#room-…`, nên đăng nhập xong vẫn giữ ngày.
  - Tài khoản host/admin thấy nút bị khóa kèm dòng "Chỉ tài khoản khách mới đặt phòng được".
  - API availability hiện đã gọi được khi chưa đăng nhập hay chưa: người xây dựng kiểm tra. Nếu cần đăng nhập thì bỏ phần "Còn phòng/Tổng" với khách chưa đăng nhập, không sửa backend.

**Phần còn lại, theo thứ tự:** tên + ★ + vị trí → ảnh → hàng tiện ích chính (5–6 icon) → Giới thiệu (khoảng 3 dòng + "Xem thêm") → **Chọn phòng** (thẻ gọn: ảnh, tên, khách, giá, nút chọn; mô tả dài ẩn sau "Chi tiết") → Nội quy & chính sách (gập lại) → Vị trí (địa chỉ dạng chữ, không có bản đồ).

### 5. Font

Dùng **Be Vietnam Pro cho toàn trang**. Tiêu đề dùng đậm 700–800, giãn chữ hơi âm. Bỏ Playfair Display (gói `@fontsource/playfair-display`, các import trong `main.tsx`, và `--font-display` chuyển sang Be Vietnam Pro hoặc xóa luôn token). Bỏ thẻ `<link>` Google Fonts trùng trong `index.html`, chỉ giữ `@fontsource`. Thêm weight 800 nếu dùng.

## Ràng buộc

- React 19 + Tailwind 4 + React Router 7 + TanStack Query, icon Lucide. Không thêm thư viện animation.
- Giữ bảng màu và các token trong `index.css`. Giữ Đức (avatar, drawer, `useDuc().ask`).
- Các test hiện có (vitest + Testing Library) phải chạy qua. Test nào gắn với `/` là trang tìm phòng (`SearchPage.test.tsx`) phải chuyển sang route mới.
- Chạy tốt trên điện thoại (thanh tìm kiếm trên hero xếp dọc ở màn nhỏ).

## Để cho người xây dựng tự quyết

Các quyết định Claude đề xuất, người dùng có thể sửa:
- Đường dẫn trang Tìm phòng (đề xuất `/tim-phong`) và có tương thích link cũ `/?province=` hay không. Gợi ý: nếu `/` có query lọc thì chuyển hướng sang trang tìm.
- Nguồn "Được yêu thích": lấy từ `/rooms/search?limit=30`, sắp xếp phía client theo `rating` rồi `reviewCount`, lấy 6 phòng. Backend chưa có tham số sắp xếp và spec này không đổi backend.
- Câu chữ, số liệu trên hero và các câu hỏi mẫu cho Đức. Không dùng con số không có thật: đếm số homestay từ dữ liệu, hoặc chỉ ghi "8 điểm đến".
- Thời lượng/easing animation (gợi ý 500–700ms, `cubic-bezier(.2,.7,.2,1)`, mỗi thẻ trễ hơn thẻ trước 60–80ms).
- Bộ icon cho hàng tiện ích chính trên trang chi tiết.
