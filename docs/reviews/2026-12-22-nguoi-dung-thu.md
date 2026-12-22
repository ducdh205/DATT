# Người dùng thử web HST, 22/12/2026

Sáu vai dùng web bằng trình duyệt thật, trên code `e79dd40` và một database sao chép riêng:

| Vai | Thiết bị |
|---|---|
| Lan, khách mới chưa có tài khoản | điện thoại |
| Minh, khách quen | máy tính |
| Tuấn, khách hỏi trợ lý Đức | máy tính |
| Hạnh, chủ nhà lâu năm | máy tính |
| Mới, chủ nhà vừa đăng ký | điện thoại |
| Quân, admin | máy tính |

Dấu ✔ là lỗi đã được kiểm tra lại lần nữa ngoài báo cáo của vai đó (chạy lại, hoặc đọc code). Các mục khác dựa trên báo cáo của vai.

## A. Nặng: sai đơn, sai dữ liệu hoặc không làm được việc chính

Cả 10 mục đã sửa trên nhánh `fix/loi-nang-nguoi-dung-thu`. Các nhóm sau chưa sửa.

1. ✔ **Hai tab, hai tài khoản: đơn vào nhầm người.** Tab A đang là khách X, tab B đăng xuất rồi đăng nhập khách Y. Tab A vẫn hiện tên X nhưng bấm Đặt phòng thì đơn thuộc về Y. Nên đồng bộ các tab (sự kiện `storage`) và xử lý lỗi 401. `frontend/src/auth/AuthContext.tsx`, `lib/api.ts`
    - **Đã sửa:** Các tab tự đổi theo tài khoản mới đăng nhập; gặp 401 thì yêu cầu đăng nhập lại. (`a0f9144`)
2. ✔ **Khách đổi ngày đơn đã xác nhận, chủ nhà từ chối thì khách mất luôn chỗ cũ.** Ngày cũ bị ghi đè ngay. Chủ nhà thấy như đơn mới, không biết đó là đơn đổi ngày. Khách không được cảnh báo. `backend/src/services/booking.service.ts` (`updateBooking`), `EditStayForm.tsx`, `BookingCard.tsx`
    - **Đã sửa:** Đổi ngày đơn đã xác nhận giờ là một yêu cầu gửi chủ nhà. Đơn giữ ngày cũ tới khi được đồng ý. Tài liệu của Đức cũng sửa theo. (`4024825`, `a0f9144`)
3. ✔ **Yêu cầu hủy sát ngày bị treo.** Tổng quan và Đơn đặt không báo khách đã xin hủy. Nếu chủ nhà bấm Nhận phòng hoặc Không đến thì yêu cầu nằm mãi ở "Đang chờ", bấm Đồng ý báo "đơn đang ở trạng thái checked_in". `approval.service.ts`, `booking-host.service.ts`
    - **Đã sửa:** Tổng quan và Đơn đặt báo khách đang xin hủy, duyệt được ngay ở đó. Nhận phòng, Không đến tự đóng yêu cầu. (`4024825`, `a0f9144`)
4. ✔ **Homestay bị admin từ chối vẫn ghi "Chờ duyệt" mãi,** không thấy lý do ở trang homestay, không gửi duyệt lại được. `approval.service.ts` (`reject`)
    - **Đã sửa:** Có trạng thái "Bị từ chối", admin phải ghi lý do, chủ nhà xem được lý do, sửa rồi gửi duyệt lại. (`4024825`, `a0f9144`)
5. ✔ **Đức hiện thẻ "Đặt ngay" cho sai phòng.** Khách ghi "Phòng Đôi Vách Kính Bình Minh", thẻ ra "Căn nhà gỗ Đồi Thông (#259)" ở Mộc Châu, ngày đã qua, không có giá, không có tên homestay. Lần này server chặn vì ngày đã qua. `ai-service/app/agent/tools/summaries.py`
    - **Đã sửa:** Trước khi hiện thẻ, code kiểm tra phòng có trong cuộc trò chuyện, ngày hợp lệ và còn trống. Thẻ ghi tên homestay và tỉnh. (`4d00e1a`)
6. ✔ **Đức nói sai số phòng và sai phòng rẻ nhất.** Đà Lạt thứ Bảy: Đức nói rẻ nhất 650.000đ, thật là 400.000đ. Đức chỉ nhận 5 phòng đầu, không có tổng số, không sắp theo giá (API đã có sẵn `sort` và `meta.total`). `ai-service/app/agent/tools/common.py`
    - **Đã sửa:** Công cụ tìm phòng trả tổng số phòng và sắp được theo giá. (`4d00e1a`)
7. ✔ **Chat dài thì Đức hỏng, "Thử lại" vẫn hỏng.** Groq trả 413 (giới hạn 7.000 token, gửi 9.024) vì gửi lại nguyên kết quả công cụ cũ. `ai-service/app/agent/messages.py`
    - **Đã sửa:** Chỉ gửi lại phần gần nhất của cuộc trò chuyện, vừa giới hạn của Groq. Chưa thử với một cuộc chat dài thật, mới có test tự động. (`4d00e1a`)
8. ✔ **Chủ nhà không hủy được đơn đã xác nhận trước ngày đến.** Phòng hỏng hay bấm nhầm Xác nhận đều không gỡ được. `StayActions.tsx`, `booking-host.service.ts`
    - **Đã sửa:** Chủ nhà hủy được đơn đã xác nhận, phải ghi lý do, khách xem được lý do. (`4024825`, `a0f9144`)
9. ✔ **Không có màn hình đăng homestay.** Chủ nhà mới chỉ có một câu gợi ý nhờ trợ lý ảo, không có nút. Tên, mô tả, nội quy, địa chỉ, chính sách hủy cũng không sửa được. API đã có sẵn. `App.tsx`, `HomestayList.tsx`
    - **Đã sửa:** Có trang đăng và sửa homestay: `/host/homestays/new`, `/host/homestays/:id`. (`a0f9144`)
10. **Admin duyệt homestay mà chỉ thấy tên nhà,** tên chủ và giờ gửi: không địa chỉ, mô tả, ảnh, số phòng hay link xem. (Hai vai cùng gặp.) `ApprovalsPage.tsx`
    - **Đã sửa:** Trang duyệt hiện địa chỉ, mô tả, nội quy, chính sách hủy và các phòng kèm ảnh, giá. (`4024825`, `a0f9144`)

## B. Vừa: làm được nhưng sai hoặc dễ nhầm

### Khách
11. ✔ **Lọc giá làm mất phòng khi ở cuối tuần.** Giá tối đa so cả giá cuối tuần, giá tối thiểu chỉ so giá ngày thường. Đà Lạt 15–17/01: có 35 phòng, cộng ba mức giá chỉ ra 31. `room-search.service.ts` (`buildWhere`)
12. ✔ (đọc code) **Mạng chập chờn hoặc server lỗi lúc mở trang là bị đăng xuất.** (Hai vai cùng gặp.) Chỉ nên xóa phiên khi server trả 401. `AuthContext.tsx`
13. **Không gõ được năm trong ô ngày bằng bàn phím:** gõ 2027 thành 0027 (trang chi tiết, form Sửa đơn). `DateInput` trong `components/ui.tsx`
14. **Bấm đúp "Đặt phòng":** cú thứ hai trúng "Xem đơn của tôi" nên nhảy trang; bấm rất nhanh thì báo đỏ "Phòng đã có người đặt" dù đã đặt được. `useBookRoom.ts`
15. **Đặt xong tải lại trang thì báo "Phòng đã có người đặt",** thật ra là đơn của chính mình. `AvailabilityNote.tsx`
16. ✔ (đọc code) **Trên 50 đơn thì chuyến cũ biến mất,** số đếm sai: trang chỉ tải 50 đơn. `MyBookingsPage.tsx`
17. **Trang chi tiết tự điền ngày khách chưa chọn** (hôm nay + 7), bấm một lần là đặt thật. `detail/stayUrl.ts`
18. **Bấm phòng ở trang tìm kiếm thì rơi xuống giữa trang chi tiết,** bỏ qua ảnh và tên homestay. `HomestayDetailPage.tsx`
19. **Trang Đăng nhập, Đăng ký mở ra ở giữa trang** trên điện thoại, khuất ô đầu tiên. `LoginPage.tsx`, `RegisterPage.tsx`
20. **Form Sửa đơn không báo ngày đã kín,** và giữ lỗi cũ khi đã đổi sang ngày còn trống. `EditStayForm.tsx`
21. **Hủy sát ngày không nói về tiền,** không nói nếu chủ nhà từ chối hoặc im lặng thì sao; không rút lại được. `CancelForm.tsx`
22. **Đơn cũ thiếu mã đơn, SĐT chủ nhà, ghi chú, ai hủy.** Ghi chú gửi lúc đặt không xem lại được ở đâu. `PastRow.tsx`, `TripCard.tsx`
23. **Không giới hạn đặt trước và số đơn chờ:** đặt được tới 2030, 17 đơn cùng lúc, trùng ngày nhau. `utils/pricing.ts`
24. **Không có quên mật khẩu, đổi mật khẩu, sửa hồ sơ.** (Ba vai cùng nêu ít nhất một phần.) `auth.routes.ts`

### Trợ lý Đức
25. ✔ (đọc code) **Bấm thẻ phòng thì mất ngày:** Đức báo 700.000đ cho 26–27/12, trang mở ra 29–30/12 và 550.000đ. `chat/RoomCard.tsx`
26. **Đăng nhập xong Đức quên hết** dù hứa "đăng nhập rồi nhắn lại là mình đặt ngay"; nút Đăng nhập ở đầu trang còn đưa về trang chủ. `useChat.ts`, `AccountArea.tsx`
27. **Thẻ sửa/hủy thiếu thông tin:** chỉ ghi "#758", không có mã HS…, giá cũ → giá mới, có mất phí không. `summaries.py`
28. **Tải lại trang mất thẻ phòng và nút thích;** tải lại khi câu đầu đang trả lời thì mất cả câu hỏi. `useChat.ts`
29. **Đặt qua Đức xong không có mã đơn, không link;** trang Đơn của tôi đang mở không tự cập nhật; câu "bạn xác nhận nhé" sai vì người xác nhận là chủ nhà.
30. **Chờ 20–47 giây không lời giải thích,** không có nút Dừng. Bấm "Để sau" cũng gọi model.
31. **Có số [1] mà không có danh sách nguồn** khi Đức tra bằng công cụ. Gặp 1 lần. `api/events.py`
32. **Sai thứ trong tuần** ("Thứ Bảy 27/12", thật là Chủ nhật) và **liệt kê sai đơn sắp tới.** Mỗi lỗi gặp 1 lần, chủ yếu do model.
33. **Tài liệu AI mô tả tính năng không có** (nhắn tin với chủ nhà, mục thông báo, yêu cầu hỗ trợ) và còn tên cũ "Homestay AI".

### Chủ nhà
34. **Có đơn mới mà không biết:** không huy hiệu ở Đơn đặt, Tổng quan không tự cập nhật. `layout/Header.tsx`
35. ✔ **Ô tìm ở Đơn đặt nhảy con trỏ:** gõ "thanh " trước "binh" ra "tbinhhanh ". Giả lập bộ gõ tiếng Việt cũng bị mất dấu (chưa thử UniKey thật). `HostBookingsPage.tsx`
36. ✔ (đọc code) **Nhận cả giờ vô lý:** nhận 02:00, trả 23:30. `homestay.validator.ts`
37. **Nhận phòng, Trả phòng, Không đến không hoàn tác được,** hộp hỏi không nói điều đó. `StayActions.tsx`
38. **Đơn ở phòng tạm ngưng nhìn như "Đã hoàn thành"** trên lịch. `RoomCalendar.tsx`
39. **Ghi chú có link dài làm vỡ trang Đơn đặt.** `BookingCard.tsx`
40. **Ô "đơn chờ" bỏ mất homestay đang lọc;** trang Đơn đặt không lọc được theo homestay hay ngày. `TodayBoard.tsx`
41. **Báo lỗi tiếng Anh kỹ thuật** ở form phòng và tài liệu AI, ví dụ "body.name: String must contain…". `RoomForm.tsx`, `DocForm.tsx`
42. **Quên chọn homestay khi thêm phòng: bấm nút như không có gì,** lỗi hiện ở đầu trang ngoài màn hình. `HostRoomEditPage.tsx`
43. **Rời form đang điền dở thì mất hết,** không hỏi. (Hai vai cùng gặp.)
44. **Mở được form sửa phòng của chủ khác,** bấm Lưu mới bị chặn (dữ liệu an toàn).
45. **Một ảnh quá 5 MB làm hỏng cả lượt tải.** `RoomPhotos.tsx`
46. **Thiếu cách liên hệ:** số điện thoại không bắt buộc, nên có đơn mà hai bên không gọi được cho nhau. Trang Duyệt không có SĐT, số tiền, link đơn.
47. **Chủ nhà không thấy đánh giá** trong khu quản lý, không trả lời được.
48. **Tài khoản chủ nhà mới chỉ thấy toàn số 0,** không có bước tiếp theo; được duyệt cũng không báo.
49. **Trang chủ không có lời mời cho người muốn cho thuê nhà.**

### Admin
50. ✔ **Tìm không dấu không ra tên có "Đ":** "do thi binh" ra 0, "đỗ thị bình" ra 1. `admin-*.service.ts`
51. **Số ở Tổng quan không khớp danh sách mở ra:** "Đơn mới tháng này 144" mở ra cả 754 đơn; không lọc được theo ngày đặt. `AdminOverviewPage.tsx`
52. **Doanh thu gồm cả đơn chưa ở** (51 trong 56 triệu) và đơn đã qua ngày mà chưa chốt; không giải thích. `booking.model.ts`
53. **Khóa hoặc ẩn không cho biết còn bao nhiêu đơn sắp tới,** khách cũng không được báo.
54. **Không tìm được đơn theo homestay hay chủ nhà;** trang Đánh giá không có ô tìm.
55. **Chữ mâu thuẫn khi homestay bị ẩn:** "Đang hiển thị" cạnh "Bị admin ẩn". `HomestayList.tsx`

### Điện thoại
56. ✔ **Cuộn trang chủ thì tiêu đề lớn đè lên thanh đầu trang.** `layout/Header.tsx`, `useScrolledPast.ts`
57. ✔ **Ở 360px ảnh đại diện che số yêu cầu chờ duyệt;** ở 320px đè cả biểu tượng. `layout/Header.tsx`
58. **Menu chỉ có biểu tượng, không chữ;** vùng bấm 36×28px. (Ba vai cùng nêu.)

## C. Nhẹ

- ✔ `maxPrice` cực lớn trên URL làm server trả 500.
- Thẻ đơn và trang Đơn đặt không ghi năm.
- Nhãn "Tên đăng nhập" nhưng phải nhập email.
- Form đánh giá chọn sẵn 5 sao, gửi rồi không sửa được.
- Hạn "trước 5 ngày" dễ đếm nhầm, nên ghi ngày cụ thể ở mục Chính sách.
- Khung đặt in to giá ngày thường khi đang chọn cuối tuần.
- Mở ảnh lớn trên điện thoại lại nhỏ hơn ảnh trên trang.
- Bấm "Giới thiệu" thì thanh mục tô "Chính sách"; dải "Mọi người cũng xem" dính mép trái.
- Trang "không có quyền" không có nút quay về.
- Màn 320px bị cắt chữ ở ô ngày và bộ lọc.
- Khung chat cuộn xuống cuối, che đầu câu trả lời có thẻ phòng.
- "Cuối tuần này" ở trang chủ là 2 đêm, với Đức là 1 đêm.
- Hỏi gặp người thật thì Đức chỉ sang kênh hỗ trợ không có trên web.
- Log chat AI không xem được cả cuộc trò chuyện.
- Lịch cắt đơn dài mà vẫn bo tròn như kết thúc ở đó.

## D. Tính năng người dùng thật cần mà chưa có

- Chủ nhà: chặn vài ngày, nhập đơn khách gọi điện, xem doanh thu, trả lời đánh giá.
- Admin: kênh khiếu nại, nhật ký thao tác, doanh thu theo chủ nhà/tỉnh/tháng, xuất Excel, trang hồ sơ người dùng.

## Phần chạy tốt

- Tiền: tự cộng từng đêm, qua cuối tuần, sang năm mới đều khớp ở mọi màn hình.
- Phân quyền: không sửa được phòng người khác, không xem được đơn người khác kể cả khi hỏi Đức; khóa tài khoản có hiệu lực ngay.
- Không sinh đơn trùng, không đặt được ngày đã kín, không lách được hạn hủy.
- Bộ lọc nằm trên địa chỉ trang nên tải lại và Quay lại không mất.
- Đặt, đổi ngày, hủy qua Đức chạy trọn vẹn và luôn hỏi xác nhận trước.

## Chưa thử

- "Học lại toàn bộ" tài liệu AI, tạo homestay bằng Đức, UniKey thật, bảng lịch bật lên của trình duyệt, Safari/iPhone thật.

## Ghi chú cũ: 9 lỗi nhỏ từ đợt review giao diện 04/12/2026

Các lỗi này được để lại từ lúc làm lại giao diện. Chưa kiểm tra lại, có thể một số đã được sửa.

- Bấm hỏi Đức khi Đức đang trả lời thì ghi đè tin nhắn đang gõ dở (`ask()`, `setDraft` trong ChatWidget).
- Đóng khung chat thì con trỏ bàn phím không quay về nút mở; trên điện thoại khung chat thiếu `aria-modal` và không giữ focus bên trong.
- Chấm báo trực tuyến có `aria-label` trên thẻ `span` thường nên trình đọc màn hình không đọc.
- Bộ sưu tập ảnh (Gallery) bị ô trống khi phòng có 2–4 ảnh.
- Ảnh ở trang đăng nhập/đăng ký (AuthShell) không có nền màu thay thế khi ảnh lỗi.
- Bộ lọc đang chỉnh dở bị xóa khi bấm vào ô gợi ý (`key` của SearchFilters).
- RoomTile dùng `h2` nằm dưới `h2` của mục, đúng ra là `h3`.
- Chú thích của `formatDate` bị đặt nhầm lên trên `formatRating`.
- Đường dẫn ảnh (`coverImage`, `images`) bị đưa vào ngữ cảnh của mô hình AI, tốn token.
