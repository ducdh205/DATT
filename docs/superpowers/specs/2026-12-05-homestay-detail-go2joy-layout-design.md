# Trang chi tiết homestay theo bố cục Go2Joy — thiết kế

Ngày: 2026-12-05 · Trạng thái: chờ duyệt

## Mục đích

Người dùng muốn trang chi tiết homestay (`/homestays/:id`, [HomestayDetailPage.tsx](../../../frontend/src/pages/HomestayDetailPage.tsx)) được sắp xếp giống trang khách sạn của Go2Joy (họ gửi 6 ảnh chụp màn hình): khách lướt một trang là thấy đủ ảnh, phòng, đánh giá, tiện ích, giới thiệu, chính sách và gợi ý chỗ khác, có thanh mục để nhảy nhanh giữa các phần, và xem ảnh lớn được.

Chỉ học **bố cục và cách tổ chức thông tin**; giữ nguyên nhận diện HST (bảng màu "Biển sâu", font Be Vietnam Pro, các component trong `components/ui.tsx`). Không sao chép màu cam, logo hay chữ của Go2Joy.

## Mục tiêu

1. Lưới ảnh 1 lớn + 4 nhỏ có nhãn tổng số ảnh; bấm ảnh mở hộp xem ảnh lớn.
2. Đầu trang: tên, địa chỉ đầy đủ + "Xem bản đồ", điểm đánh giá.
3. Thanh mục dính khi cuộn, tự gạch chân mục đang xem, kèm nút chat.
4. Các phần theo thứ tự: Danh sách phòng → Đánh giá → Tiện ích → Giới thiệu → Nhận–trả phòng → Chính sách homestay → ô hỏi đáp → Mọi người cũng xem.
5. Phần Đánh giá dùng dữ liệu thật qua một API công khai mới.

## Không làm

- Không giá theo giờ / qua đêm / theo ngày, không "Flash Sale", "Còn N phòng", "Nổi bật", nút yêu thích (không có dữ liệu hay tính năng tương ứng).
- Không điểm con Sạch sẽ / Tiện nghi / Dịch vụ (bảng `reviews` chỉ có `rating` + `comment`).
- Không chat trực tiếp với chủ nhà (hệ thống chưa có).
- Không đổi luồng đặt phòng, không đổi trang tìm kiếm hay thanh tìm kiếm trên đầu trang.
- Không bản đồ nhúng (chưa có toạ độ).

## Điều sẽ làm hỏng việc này dù chạy được

- Khung đặt phòng bên phải biến mất hoặc mất ngày khách đã chọn khi đổi phòng.
- Trang trông như bản sao Go2Joy (màu cam, chữ của họ).
- Hộp xem ảnh không dùng được bằng bàn phím, hoặc kẹt cuộn trang sau khi đóng.
- Lộ email hay họ tên đầy đủ của khách trong phần đánh giá công khai.

## Các cách đã cân nhắc

| Quyết định | Phương án | Đánh đổi | Chọn |
|---|---|---|---|
| Bố cục tổng | **A. Giữ khung đặt phòng dính cột phải**, cột trái sắp lại theo Go2Joy | Luồng đặt phòng và test giữ nguyên; trang hẹp hơn Go2Joy | ✅ người dùng chọn |
| | B. Toàn chiều ngang, "Đặt phòng" trên từng phòng mở cửa sổ nổi | Giống Go2Joy hơn; phải làm lại luồng đặt + test | |
| Dữ liệu đánh giá | **API riêng `GET /homestays/:id/reviews?page=`** | Thêm một route; "Hiển thị thêm" tải tiếp được | ✅ người dùng chọn |
| | Nhét 6 đánh giá mới nhất vào `GET /homestays/:id` | Ít code; không tải thêm được, trang chi tiết nặng hơn | |
| Hộp xem ảnh | **Tự viết bằng `<dialog>` gốc** | Esc, giữ focus, nền tối có sẵn; không thêm thư viện; dễ tô theo HST | ✅ người dùng chọn |
| | Thư viện (yet-another-react-lightbox) | Có vuốt/phóng to; thêm phụ thuộc, phải chỉnh giao diện | |

## Bố cục trang

```
[ Gallery: 1 lớn | 2×2 nhỏ, nhãn "🖼 N" ở ảnh cuối ]        (toàn chiều rộng)
Tên homestay                                    ★ 4,9 (12 đánh giá)
Địa chỉ, quận, tỉnh   Xem bản đồ ↗
──────────────────────────────────────────────────────────────────
Thanh mục (dính top): Phòng · Đánh giá · Tiện ích · Giới thiệu ·
                      Nhận–trả phòng · Chính sách        [Hỏi về chỗ này]
──────────────────────────────────────────────────────────────────
┌ cột trái (2/3) ─────────────────────────┐ ┌ cột phải (1/3) ─────┐
│ Danh sách phòng (n)                     │ │ BookingPanel dính   │
│ Đánh giá                                │ │ (giữ nguyên)        │
│ Tiện ích                                │ │                     │
│ Giới thiệu                              │ │                     │
│ Nhận–trả phòng                          │ │                     │
│ Chính sách homestay                     │ │                     │
│ Ô "Bạn có thắc mắc? Hỏi Đức"            │ │                     │
└─────────────────────────────────────────┘ └─────────────────────┘
Mọi người cũng xem  (toàn chiều rộng, hàng ngang 4 thẻ, cuộn ngang trên điện thoại)
```

### Chi tiết từng phần

**Gallery** ([Gallery.tsx](../../../frontend/src/components/Gallery.tsx), [gallery.ts](../../../frontend/src/lib/gallery.ts))
- `galleryImages` bỏ giới hạn 5 (lưới vẫn chỉ vẽ 5 ô); thứ tự giữ nguyên (ảnh bìa từng phòng trước).
- Ô cuối có nhãn "🖼 N" (N = tổng số ảnh) khi N > 5. Mỗi ô là nút bấm mở hộp xem ảnh ở đúng ảnh đó. Điện thoại: chỉ ảnh đầu, kèm nhãn N.

**Hộp xem ảnh (component mới `Lightbox`)**
- `<dialog>` mở bằng `showModal()`; ảnh lớn `object-contain`, nút ‹ › hai bên, nút ✕ góc trên, dải ảnh nhỏ cuộn ngang bên dưới, ảnh đang xem có viền `ocean-500` và được cuộn vào tầm nhìn.
- Bàn phím: ← → đổi ảnh, Esc đóng (có sẵn của dialog). Bấm nền tối đóng. Khoá cuộn trang khi mở, trả lại khi đóng. Có nhãn "3 / 23" cho trình đọc màn hình (`aria-live`).
- Dùng lại cho ảnh phòng: bấm ảnh trong thẻ phòng mở hộp với ảnh của riêng phòng đó.

**Đầu trang**: tên (`font-display`), dòng địa chỉ đầy đủ `[address, district, province]` + liên kết "Xem bản đồ" mở Google Maps tìm theo địa chỉ ở tab mới (`https://www.google.com/maps/search/?api=1&query=…`). Điểm sao ở bên phải (hoặc "Mới"). Phần "Vị trí" cuối trang cũ bỏ.

**Thanh mục**: `sticky` ngay dưới header site (cùng mức `top` với header hiện có), nền trắng, viền dưới. Mỗi mục là liên kết `#section-id`, cuộn mượt (tắt khi `prefers-reduced-motion`), có `scroll-margin-top` để tiêu đề không bị che. Mục đang xem được gạch chân `ocean-500`, xác định bằng `IntersectionObserver`. Điện thoại: cuộn ngang. Nút "Hỏi về chỗ này" ở bên phải gọi `useDuc().ask("Cho mình hỏi về homestay <tên>")`. Bỏ mục nào không có nội dung (vd. Đánh giá khi 0 đánh giá vẫn giữ, xem dưới).

**Danh sách phòng**: giữ `RoomOption` (chọn phòng → BookingPanel). Thay đổi: ảnh bấm được mở Lightbox ảnh phòng, có nhãn số ảnh phòng nếu > 1. Phần còn lại giữ nguyên.

**Đánh giá**
- Trái: ô vuông nền `mist-100` chứa điểm lớn (`4,9`), cạnh đó nhãn chữ và "12 đánh giá từ khách đã ở".
  Nhãn: ≥ 4,5 "Tuyệt vời"; ≥ 4,0 "Rất tốt"; ≥ 3,5 "Tốt"; còn lại "Khá".
- Phải (thay cho điểm con): 5 thanh phân bố số sao 5→1 với số lượng, lấy từ API.
- Dưới: lưới 3 cột thẻ đánh giá (tên khách rút gọn, tên phòng, ngày, sao, bình luận cắt 4 dòng). "Hiển thị thêm" tải trang kế (6/trang); ẩn khi hết.
- 0 đánh giá: mục vẫn hiện với dòng "Chưa có đánh giá — hãy là người đầu tiên sau khi ở."

**Tiện ích**: toàn bộ tiện ích hợp nhất từ các phòng đang mở (`roomAmenityCodes`), lưới 4 cột (2 cột điện thoại) icon từ `AMENITY_ICONS` + nhãn `AMENITY_LABELS`. Hiện 12, "Hiển thị thêm" mở hết. Dải "Tiện ích chính" 6 mục hiện tại bỏ (trùng).

**Giới thiệu**: giữ component `Intro` (cắt 3 dòng, "Xem thêm").

**Nhận–trả phòng**: hai cột "Nhận phòng từ 14:00" / "Trả phòng trước 12:00" kèm dòng chính sách huỷ (`POLICY_LABELS`). Bày thẳng ra, không còn `<details>`.

**Chính sách homestay**: `houseRules` hiển thị `whitespace-pre-line`.

**Ô hỏi đáp**: khung viền mảnh "Bạn có thắc mắc? Hỏi trợ lý Đức về homestay này." + nút phụ gọi cùng `ask()` như thanh mục.

**Mọi người cũng xem**: `GET /homestays/:id/similar` (API mới, xem phần Backend). *(Quyết định của Claude: ban đầu định dùng `/rooms/search`, nhưng API đó trả điểm theo từng phòng và 30 phòng id nhỏ nhất, nên điểm và giá "Chỉ từ" sẽ sai; một API nhỏ cho số đúng.)* Thẻ: ảnh bìa, tên homestay, ★ điểm (n) · quận/tỉnh, "Chỉ từ X đ / đêm"; bấm → `/homestays/:id`. Nếu không còn homestay nào thì ẩn cả mục. Desktop 4 thẻ một hàng + nút cuộn ›; điện thoại cuộn ngang snap.

## Backend: API đánh giá

`GET /api/v1/homestays/:id/reviews?page=1&limit=6` — công khai (`optionalAuth`, cùng điều kiện hiển thị như `getHomestay`: homestay chưa publish thì 404 với người ngoài).

Trả về theo dạng phân trang sẵn có (`{ data, meta }` với `pageArgs`/`pageMeta`), trong `meta` có thêm `distribution` (vì `apiFetch` ở frontend chỉ giữ `data` và `meta`):

```json
{
  "data": [
    { "id": 1, "rating": 5, "comment": "...", "createdAt": "2026-12-04T...", "roomName": "Phòng Đôi Hướng Biển", "guestName": "H. P. Thảo" }
  ],
  "meta": { "page": 1, "limit": 6, "total": 12, "distribution": { "5": 9, "4": 2, "3": 1, "2": 0, "1": 0 } }
}
```

- Sắp xếp mới nhất trước. Join `reviews → bookings → rooms (homestay_id) → users`.
- `guestName` rút gọn ở server: từ cuối giữ nguyên, các từ trước viết tắt chữ đầu + "." ("Hoàng Phương Thảo" → "H. P. Thảo"). Không trả email/id khách.
- Đặt trong `review.service.ts`, route gắn vào `homestay.routes.ts`, có validator query dùng `paginationShape`, cập nhật `openapi.ts`.
- Test (theo cách test backend hiện có): phân trang, phân bố, rút gọn tên, homestay chưa publish → 404, homestay không có đánh giá → `data: []` và phân bố toàn 0.

## Backend: API gợi ý homestay cùng tỉnh

`GET /api/v1/homestays/:id/similar` — công khai. Trả tối đa 8 homestay `published` cùng `province`, khác homestay hiện tại, mỗi cái có ít nhất một phòng `active`:

```json
{ "data": [ { "id": 7, "name": "...", "province": "Hà Nội", "district": "Ba Đình", "coverImage": "https://...", "minPrice": 450000, "rating": 4.8, "reviewCount": 24 } ] }
```

- `minPrice` = `pricePerNight` nhỏ nhất trong các phòng `active`; `coverImage` = ảnh `sortOrder` nhỏ nhất của phòng rẻ nhất (null nếu không có); `rating`/`reviewCount` cấp homestay (cùng cách tính `homestayRating`, nên gộp một truy vấn cho cả danh sách thay vì gọi lặp).
- Thứ tự: điểm cao trước (homestay chưa có đánh giá xếp sau), rồi `id`.
- Homestay gốc không tồn tại/chưa publish với người ngoài → 404 như `getHomestay`.
- Test: loại homestay hiện tại, loại tỉnh khác, loại homestay không có phòng active, `minPrice` đúng, tối đa 8. Cập nhật `openapi.ts`.

## Ràng buộc

- React 19 + React Query + Tailwind 4 + lucide; theo quy ước file hiện có (component nhỏ trong trang, `cx`, `SafeImage`, `apiFetch`).
- Test frontend bằng Vitest + Testing Library + `mockApi` như `HomestayDetailPage.test.tsx`; các test cũ của trang phải vẫn qua (cập nhật nếu chỉ đổi cấu trúc DOM).
- Tôn trọng `prefers-reduced-motion`.
- Mọi chữ hiển thị bằng tiếng Việt.

## Để người làm tự quyết

- Chia component thành file nào (gợi ý: `Lightbox.tsx`, `SectionNav.tsx`, `ReviewsSection.tsx`, `SimilarHomestays.tsx`).
- Khoảng cách, cỡ chữ cụ thể, miễn hợp với các trang đã có.
- Cách đo `top` cho thanh mục dính.
- Có thêm vuốt trên điện thoại cho Lightbox hay không (không bắt buộc).
