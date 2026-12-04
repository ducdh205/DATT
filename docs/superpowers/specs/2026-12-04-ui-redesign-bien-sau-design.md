# Thiết kế lại giao diện "Biển sâu" và trợ lý Đức

Ngày: 2026-12-04 · Trạng thái: đã duyệt

## 1. Mục đích và lý do

Sản phẩm có thể được đem bán, nên người dùng chính là **khách xem và đặt homestay**. Giao diện hiện tại chưa có ảnh và chỉ dùng thẻ chữ, nhìn giống công cụ nội bộ. Mục tiêu là làm lại giao diện để nó **đẹp, ấn tượng và dễ dùng** khi demo hoặc chào bán. Trợ lý AI là điểm bán hàng chính, nên được đổi thành nhân vật có tên **Đức**.

Tham khảo từ 5 trang đặt chỗ lớn:
- Airbnb: ảnh là chính, chip danh mục.
- Booking.com: điểm đánh giá nổi bật, hiện rõ giá tổng.
- Traveloka: giao diện bản địa hóa.
- Agoda: nhãn thúc khách đặt sớm. Không áp dụng đợt này.
- Luxstay: ô điểm đến theo tỉnh, giọng văn thuần Việt.

## 2. Mục tiêu, ngoài phạm vi, điều cấm

**Mục tiêu**
- Áp dụng bộ nhận diện "Biển sâu" (màu hợp mệnh Thủy) cho mọi trang, đồng bộ font và icon.
- Thiết kế lại hoàn toàn các trang dành cho khách: trang chủ/tìm kiếm, chi tiết homestay, đặt phòng, Đơn của tôi, đăng nhập/đăng ký, trang 404.
- Trợ lý Đức có nhân vật SVG tự vẽ với 4 biểu cảm, khung chat dạng ngăn kéo bên phải, và ô "Hỏi Đức" trên ảnh lớn ở trang chủ.
- Phòng có ảnh thật và có điểm sao trung bình kèm số đánh giá, ở cả trang web lẫn thẻ phòng trong chat.

**Ngoài phạm vi (để đợt sau)**
- Nút yêu thích ♥, xem trên bản đồ, chủ nhà tải ảnh lên, giao diện nhiều ngôn ngữ, chế độ tối.
- Thiết kế lại bố cục trang của chủ nhà và admin. Các trang này chỉ đổi theo component mới.

**Điều cấm (dù chạy được vẫn coi là thất bại)**
- Dùng màu thuộc hành Thổ (vàng đất, nâu, cam đất) hoặc Mộc (xanh lá) làm màu chủ đạo hay màu nhấn.
- Dùng hình nhân vật, icon hoặc font không được phép dùng thương mại.
- Font không hiển thị đúng dấu tiếng Việt.
- Làm hỏng luồng chat hoặc đặt phòng hiện có, hay làm hỏng test hiện tại mà không cập nhật.
- Khung chat che mất nút đặt phòng mà không có cách đóng rõ ràng trên điện thoại.

## 3. Ràng buộc

- Frontend: React 19, Vite 8, Tailwind 4 (`@theme` trong `index.css`), React Router 7, TanStack Query, Vitest. Giữ nguyên stack, không thêm thư viện UI lớn.
- Backend: Express, Prisma, MySQL. Bảng `RoomImage` và `Review` đã có. Seed hiện **không tạo ảnh nào**, và API tìm kiếm **không trả về** ảnh hay điểm đánh giá.
- Dữ liệu: 96 homestay, chia đều 8 tỉnh (Đà Lạt, Vũng Tàu, Sa Pa, Phú Quốc, Ninh Bình, Mộc Châu, Hội An, Hà Giang), và 291 phòng.
- Thẻ phòng trong chat lấy dữ liệu từ tool `search_rooms` của ai-service. Tool này gọi API tìm kiếm của backend rồi chuyển JSON qua sự kiện SSE `rooms`, frontend hiển thị bằng kiểu `RoomSearchItem`. Vì vậy, khi API tìm kiếm có thêm trường mới thì chat cũng nhận được.
- Môi trường dev chạy trong WSL.

## 4. Các cách đã cân nhắc

| Cách | Nội dung | Đánh đổi |
|---|---|---|
| 1. Chỉ sửa frontend | Không đụng backend. Chỗ ảnh dùng nền gradient theo tỉnh, không có điểm sao. | Nhanh, nhưng mất phần lớn độ ấn tượng, không giống mockup. |
| **2. Frontend kèm bổ sung nhỏ cho backend (đã chọn)** | Seed ảnh, API tìm kiếm trả thêm ảnh bìa và điểm sao, chat có ảnh. | Giao diện đúng như mockup, phần việc thêm ở mức vừa phải. |
| 3. Cách 2 cộng tính năng mới | Thêm yêu thích, bản đồ, tải ảnh lên. | Khối lượng khoảng gấp đôi. Để thành đợt sau. |

Người dùng chọn cách 2.

## 5. Các quyết định người dùng đã chốt

Mockup đã duyệt nằm ở `.superpowers/brainstorm/1460-1796389815/content/` (thư mục bị gitignore, chỉ dùng tham khảo khi làm):
- `palette-font.html`: bản 1 "Biển sâu"
- `duc-chat.html`: bản B, ngăn kéo
- `duc-character.html`: nhân vật Đức

### 5.1 Bộ nhận diện "Biển sâu"
- **Phong cách:** bố cục B, "ấm áp, đậm chất Việt" (ảnh lớn, ô điểm đến theo tỉnh, chip danh mục, tiêu đề chữ có chân), nhưng dùng màu mệnh Thủy.
- **Màu (token Tailwind `@theme`):**

  | Token | Mã màu | Dùng cho |
  |---|---|---|
  | `navy-900` | `#0b2a5b` | màu chủ đạo, nút chính, tiêu đề |
  | `navy-700` | `#1d4ea3` | gradient |
  | `ocean-500` | `#2f6fd6` | màu nhấn, link, viền nón |
  | `mist-300` | `#9db8e6` | màu nhạt phụ trợ |
  | `silver-200` | `#c9d3e0` | đường viền, các chi tiết màu bạc |
  | `line` | `#e3e9f2` | đường kẻ mảnh |
  | `canvas` | `#f7f9fc` | nền trang |
  | `ink` | `#0f1f3a` | chữ chính |
  | `muted` | `#51627e` | chữ phụ |
  | `faint` | `#8592a8` | chữ phụ nhạt |

  Màu trạng thái (thành công, cảnh báo, lỗi) được dùng nhỏ, chỉ để báo chức năng.
- **Font:**
  - Playfair Display (600/700, có bộ ký tự tiếng Việt) cho tiêu đề, logo và tên "Đức".
  - Be Vietnam Pro (400–700) cho nội dung.
- **Icon:** bộ Lucide (`lucide-react`, giấy phép ISC), nét 1.8, thay toàn bộ emoji hiện có.

### 5.2 Trang chủ / tìm kiếm (`/`)
- Ảnh lớn đầu trang, phủ gradient navy, tiêu đề "Ở như người bản địa" và dòng phụ có số lượng homestay.
- **Ô "Hỏi Đức"** nằm trên ảnh lớn, kiểu kính mờ. Gửi câu hỏi thì ngăn kéo chat mở ra và gửi luôn câu đó.
- Ô điểm đến theo 8 tỉnh, mỗi ô có ảnh. Bấm vào thì lọc theo tỉnh.
- Chip danh mục có icon (Biển, Núi, Phố cổ, Hồ bơi…), gắn với bộ lọc tiện ích hiện có.
- Bộ lọc chi tiết (ngày, số khách, giá) giữ nguyên chức năng, chỉ đổi giao diện.
- Lưới thẻ phòng gồm ảnh bìa, tỉnh, tên, ★ điểm trung bình kèm số đánh giá, sức chứa và giá. Có ngày ở thì hiện giá tổng.

### 5.3 Trợ lý Đức
- **Nhân vật:** SVG tự vẽ, là chàng hướng dẫn viên trẻ đội nón lá bạc viền xanh, mặc áo navy, quàng khăn xanh biển, nền xanh biển sâu có sóng. Có 4 biểu cảm:
  - *chào hỏi*: mặc định, chớp mắt và nhún nhẹ;
  - *đang tìm*: bong bóng "…" nhấp nháy;
  - *vui*: đặt phòng thành công;
  - *xin lỗi*: lỗi hoặc không tìm thấy.

  Hiệu ứng chuyển động tắt khi người dùng bật `prefers-reduced-motion`.
- **Nút mở:** viên thuốc navy ở góc phải dưới, có ảnh đại diện Đức, chữ "Hỏi Đức" và dòng phụ "Tìm & đặt phòng giúp bạn".
- **Khung chat dạng ngăn kéo bên phải**, cao hết màn hình:
  - Phần đầu dùng gradient navy, có tên "Đức" bằng font Playfair, chấm trực tuyến, dòng "Hướng dẫn viên du lịch của bạn", nút cuộc trò chuyện mới và nút đóng.
  - Câu chào mở đầu kèm chip gợi ý có icon.
  - Tin của khách nằm bên phải, nền navy. Tin của Đức nằm bên trái, nền trắng, có ảnh đại diện nhỏ đổi theo biểu cảm.
  - Thẻ phòng có ảnh, xếp lưới 2 cột.
  - Thẻ xác nhận đặt phòng nền xanh nhạt, có nút "Đặt ngay" và "Để sau".
  - Nguồn trích dẫn và nút đánh giá câu trả lời giữ nguyên chức năng.
  - Trong lúc chờ có dòng "Đức đang tìm phòng trống…" và ba chấm.
  - Cuối khung có dòng "Đức có thể nhầm, hãy kiểm tra lại trước khi đặt."
- **Tên Đức trong lời trả lời (người dùng chọn đổi nhẹ):** prompt v4 = v3 thêm đúng một dòng nhân vật vào các system prompt trả lời khách: "Bạn tên là Đức, xưng 'mình', là hướng dẫn viên du lịch thân thiện của nền tảng". Các quy tắc khác giữ nguyên. Sau khi sửa, chạy lại test của ai-service và sửa các test kiểm tra nội dung prompt nếu có. **Không** chạy lại RAGAS. Ghi chú trong `docs/REPORT_METRICS.md`: số liệu RAGAS đo trên v3, v4 chỉ đổi phần giới thiệu bản thân.

### 5.4 Phạm vi trang
- **Thiết kế lại:**
  - Trang chủ/tìm kiếm.
  - Chi tiết homestay: bộ ảnh, mô tả, danh sách phòng có ảnh, khung đặt phòng ghim bên phải khi cuộn, điểm đánh giá.
  - Form đặt phòng.
  - Đơn của tôi: thẻ có ảnh, trạng thái có màu.
  - Đăng nhập/đăng ký: chia đôi màn hình, một nửa là ảnh.
  - Trang 404.
  - Header và footer.
- **Chỉ đổi theo component mới:** các trang chủ nhà (phòng, đơn đặt, yêu cầu duyệt) và các trang admin (duyệt, log hội thoại, tài liệu).

### 5.5 Backend và dữ liệu
- **Ảnh seed:** một danh sách cố định các URL ảnh Unsplash (giấy phép Unsplash cho phép dùng thương mại miễn phí), chia theo loại phòng và theo tỉnh. Seed gán cho mỗi phòng 3–5 ảnh theo cách xác định, nên chạy lại vẫn ra kết quả giống nhau, và ghi vào `room_images`. Kèm theo là một ảnh đại diện cho mỗi tỉnh để dùng ở ô điểm đến.
- **API tìm kiếm phòng:** mỗi phòng trả thêm `coverImage` (ảnh có `sortOrder` nhỏ nhất, hoặc `null`), `rating` (điểm trung bình làm tròn 1 chữ số, hoặc `null`) và `reviewCount`.
- **API chi tiết homestay:** trả thêm điểm trung bình và số đánh giá của homestay. Ảnh của từng phòng đã có sẵn trong API này.
- Cập nhật OpenAPI và test của backend tương ứng.

## 5.6 Các quyết định do Claude tự chốt (người dùng kiểm tra lại)

1. **Chip danh mục** chỉ gắn với các tiện ích đã có, không thêm trường mới:
   - Biển → `sea_view`, Núi → `mountain_view`, Hồ bơi → `pool`;
   - Ăn sáng → `breakfast`, Nướng BBQ → `bbq`, Thú cưng → `pet_friendly`.

   Bỏ chip "Phố cổ" vì ô điểm đến Hội An đã thay vai trò này.
2. **Ảnh của 8 tỉnh và ảnh lớn đầu trang** là hằng số URL Unsplash đặt trong frontend (`lib/destinations.ts`). Không thêm bảng hay API mới.
3. **API danh sách đơn** (của khách và của chủ nhà) trả thêm `coverImage` của phòng, để trang "Đơn của tôi" hiện được ảnh.
4. **Bộ ảnh ở trang chi tiết homestay** ghép từ ảnh các phòng: mỗi phòng lấy ảnh đầu, sau đó lấy tiếp các ảnh còn lại, tối đa 5 ảnh. Bố cục là 1 ảnh lớn kèm 4 ảnh nhỏ. Không thêm ảnh ở cấp homestay.
5. **Dòng phụ ở ảnh lớn đầu trang** không ghi số lượng cụ thể. Nội dung là "Homestay chọn lọc tại 8 điểm đến, từ Hà Giang đến Phú Quốc", và danh sách tỉnh lấy từ hằng số ở mục 2.
6. **Biểu cảm của Đức** được suy ra từ sự kiện SSE đang có, không cần sửa giao thức:
   - đang stream → *đang tìm*;
   - có lỗi, hoặc sự kiện `rooms` trả danh sách rỗng → *xin lỗi*;
   - thẻ xác nhận chuyển sang `approved` → *vui*;
   - các trường hợp còn lại → *chào hỏi*.
7. **Ngăn kéo chat** vẫn nằm trong `Layout` như widget hiện tại, nên hội thoại vẫn giữ nguyên khi chuyển trang. Ô "Hỏi Đức" chỉ có ở trang chủ. Ô này gọi việc mở ngăn kéo và gửi câu hỏi qua một context nhỏ (ví dụ `DucContext`) đặt trong `Layout`.

## 6. Phần để người làm tự quyết

- Chia component (ví dụ `DucAvatar`, `ChatDrawer`, `RoomTile`, `DestinationTile`), hiệu ứng chi tiết và khoảng cách.
- Cách tính điểm sao: Review gắn với Booking rồi mới tới Room, nên dùng aggregate hay raw SQL là tùy người làm.
- Cách tải font (self-host qua `@fontsource` hay Google Fonts) và hành vi responsive chi tiết (trên điện thoại ngăn kéo chiếm toàn màn hình).
- Chọn URL ảnh Unsplash cụ thể, cần kiểm tra là link còn sống.
