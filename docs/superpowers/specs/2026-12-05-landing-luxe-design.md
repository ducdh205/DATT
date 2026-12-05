# Trang chủ "sang" kiểu Nesta + đổi tên thương hiệu thành HST

Ngày: 2026-12-05 · Nhánh: feat/landing-ux · Bản mẫu đã duyệt: [2026-12-05-landing-luxe-mockup.html](2026-12-05-landing-luxe-mockup.html)

## Ý định

Người dùng thấy trang chủ "quá đơn giản", thiếu vẻ sang trọng như trang khách sạn Nesta
(nestahotel.com.vn). Vẻ sang đó đến từ nhịp bố cục, ảnh lớn và chi tiết trang trí mảnh, nên
ta làm lại phần trình bày của trang chủ, không đổi nội dung hay luồng. Kèm theo: tên thương hiệu
"Homestay Việt" đổi thành **HST**.

## Mục tiêu / không làm / tránh

- Mục tiêu: trang chủ trông như bản mẫu đã duyệt (hướng B); tên HST ở mọi chỗ hiển thị.
- Không làm: trang khác ngoài trang chủ (trừ header/footer dùng chung và logo); backend; dữ liệu.
- Tránh (thất bại dù chạy được): đổi bảng màu "Biển sâu" (mệnh Thủy, không nâu/cam/xanh lá);
  thêm font có chân hay thư viện mới; làm mất thanh tìm kiếm, kiểm tra lỗi ngày/khách, nút hỏi Đức;
  chuyển động không tắt được với `prefers-reduced-motion`.

## Các hướng đã cân nhắc

- A. Chỉ trang trí, giữ bố cục: rẻ, nhưng nhịp trang vẫn phẳng.
- **B. A + bố cục kiểu tạp chí (đã chọn)**: header trong suốt trên hero, ô điểm đến lớn nhỏ xen kẽ,
  dải ảnh tràn có câu chữ, dải cam kết. Giữ được font Be Vietnam Pro đã chọn trước đây.
- C. B + font có chân cho tiêu đề: gần Nesta nhất nhưng ngược quyết định "chỉ Be Vietnam Pro".

## Thiết kế (theo bản mẫu)

1. **Dòng nhãn (eyebrow)**: thành phần dùng chung — chữ hoa nhỏ, giãn 0.3em, màu `ocean-500`
   (bản sáng `mist-300`), có vạch bạc `silver-200` hai bên (hoặc chỉ bên trái khi căn trái).
   Đặt trên mọi tiêu đề phần.
2. **Header**: ở `/`, header trong suốt, chữ trắng, đè lên hero; khi cuộn qua hero thì trở lại nền
   trắng mờ như hiện tại. Các trang khác giữ nguyên.
3. **Hero**: thêm khung viền trắng mảnh lồng trong ảnh; dòng nhãn "Homestay chọn lọc · Việt Nam";
   thanh tìm kiếm nền kính mờ (trắng 14%, blur, viền trắng 35%), nhãn ô màu `mist-300`, nút trắng
   chữ navy "Tìm phòng"; gợi ý "Cuộn xuống" ở đáy. Giữ nguyên logic form và thông báo lỗi.
4. **Dải cam kết** (mới, ngay dưới hero): 4 ô có vạch ngăn — 8 điểm đến · 100% chủ nhà xác thực ·
   0đ phí đặt phòng · 24/7 trợ lý Đức.
5. **Điểm đến**: tiêu đề căn giữa; mảng ô lớn nhỏ xen kẽ (ô lớn chiếm 2 hàng, ô ngang chiếm 2 cột),
   bo góc nhỏ, viền trắng mảnh lồng trong ảnh; vẫn đủ 8 tỉnh và đều là link. Trên di động về lưới 2 cột.
6. **Vạch sóng nước** (SVG mảnh màu bạc) ngăn giữa các phần.
7. **Gặp Đức**: ảnh lớn bên trái có khung viền lệch phía sau, avatar Đức gắn ở góc ảnh; câu hỏi mẫu giữ nguyên.
8. **Dải ảnh tràn** (mới): ảnh Đà Lạt, lớp navy 55%, câu "Một căn nhà ấm, một chủ nhà hiếu khách,
   và cả một vùng đất để khám phá." chữ mảnh cỡ lớn.
9. **3 bước**: bỏ khung thẻ, dùng cột có vạch ngăn, số 01/02/03 lớn màu `mist-100` phía sau, icon trong vòng tròn viền.
10. **Được yêu thích**: nền trắng, tiêu đề căn giữa có nhãn; vẫn dùng dữ liệu thật và `RoomTile`.
11. **Lời mời cuối**: nền navy có hoa văn sóng mờ (8%), nút viền trắng chữ hoa giãn.
12. **Footer**: nền tối hơn, tiêu đề cột chữ hoa giãn, thêm cột "Hỗ trợ", dòng © căn giữa có vạch trên.
13. **Đổi tên**: logo thành "HST", nhãn đọc màn hình "Trang chủ HST", dòng © "HST", `<title>` "HST — đặt phòng với trợ lý AI".

## Quyết định của người xây (Claude tự chọn, người dùng có thể sửa)

- Logo "HST": chữ đậm 800, chữ "T" màu nhấn (`ocean-500`, bản sáng `mist-300`), như cách tô chữ "Việt" hiện tại.
- Dải ảnh tràn: `background-attachment: fixed` chỉ trên màn hình lớn; di động dùng ảnh thường.
- "Được yêu thích" giữ `RoomTile` dùng chung (cũng dùng ở /tim-phong) thay cho thẻ trong bản mẫu, để không lệch hai trang.
- Cột "Hỗ trợ" ở footer chỉ dẫn tới chỗ đã có (Tìm phòng, Đơn của tôi, mở Đức); không tạo trang chính sách mới.
- Chuyển động mới đi qua `Reveal`/CSS sẵn có và tắt theo `prefers-reduced-motion`.
- Test hiện có phải qua; thêm test cho header đổi nền khi cuộn và cho tên HST.
