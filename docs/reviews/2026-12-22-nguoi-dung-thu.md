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

Cả 10 mục đã sửa trên nhánh `fix/loi-nang-nguoi-dung-thu`.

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

Cả 48 mục đã sửa trên nhánh `fix/loi-vua-nguoi-dung-thu`. Nhóm C và D chưa sửa.

### Khách
11. ✔ **Lọc giá làm mất phòng khi ở cuối tuần.** Giá tối đa so cả giá cuối tuần, giá tối thiểu chỉ so giá ngày thường. Đà Lạt 15–17/01: có 35 phòng, cộng ba mức giá chỉ ra 31. `room-search.service.ts` (`buildWhere`)
    - **Đã sửa:** Giá lọc là giá trung bình mỗi đêm của đúng những đêm đang chọn. (`2c09fba`)
12. ✔ (đọc code) **Mạng chập chờn hoặc server lỗi lúc mở trang là bị đăng xuất.** (Hai vai cùng gặp.) Chỉ nên xóa phiên khi server trả 401. `AuthContext.tsx`
    - **Đã sửa:** Chỉ xóa phiên khi server trả 401; server lỗi hay mất mạng thì giữ đăng nhập. (`1756473`)
13. **Không gõ được năm trong ô ngày bằng bàn phím:** gõ 2027 thành 0027 (trang chi tiết, form Sửa đơn). `DateInput` trong `components/ui.tsx`
    - **Đã sửa:** Gõ được năm bằng bàn phím. (`1756473`)
14. **Bấm đúp "Đặt phòng":** cú thứ hai trúng "Xem đơn của tôi" nên nhảy trang; bấm rất nhanh thì báo đỏ "Phòng đã có người đặt" dù đã đặt được. `useBookRoom.ts`
    - **Đã sửa:** Bấm bao nhiêu lần cũng chỉ gửi một đơn, không nhảy trang. (`1756473`)
15. **Đặt xong tải lại trang thì báo "Phòng đã có người đặt",** thật ra là đơn của chính mình. `AvailabilityNote.tsx`
    - **Đã sửa:** Phòng do chính khách đặt thì báo là đơn của khách, không báo có người khác đặt. (`2c09fba`, `1756473`)
16. ✔ (đọc code) **Trên 50 đơn thì chuyến cũ biến mất,** số đếm sai: trang chỉ tải 50 đơn. `MyBookingsPage.tsx`
    - **Đã sửa:** Tải hết mọi trang đơn. (`1756473`)
17. **Trang chi tiết tự điền ngày khách chưa chọn** (hôm nay + 7), bấm một lần là đặt thật. `detail/stayUrl.ts`
    - **Đã sửa:** Ngày để trống cho tới khi khách tự chọn. (`1756473`)
18. **Bấm phòng ở trang tìm kiếm thì rơi xuống giữa trang chi tiết,** bỏ qua ảnh và tên homestay. `HomestayDetailPage.tsx`
    - **Đã sửa:** Mở trang chi tiết từ đầu trang. (`1756473`)
19. **Trang Đăng nhập, Đăng ký mở ra ở giữa trang** trên điện thoại, khuất ô đầu tiên. `LoginPage.tsx`, `RegisterPage.tsx`
    - **Đã sửa:** Mở trang từ đầu trang. (`1756473`)
20. **Form Sửa đơn không báo ngày đã kín,** và giữ lỗi cũ khi đã đổi sang ngày còn trống. `EditStayForm.tsx`
    - **Đã sửa:** Xem trước giá và báo ngày kín trước khi lưu. (`2c09fba`, `1756473`)
21. **Hủy sát ngày không nói về tiền,** không nói nếu chủ nhà từ chối hoặc im lặng thì sao; không rút lại được. `CancelForm.tsx`
    - **Đã sửa:** Nói rõ HST chưa thu tiền và đơn vẫn còn nếu chủ nhà chưa đồng ý; rút lại yêu cầu được. (`2c09fba`, `1756473`)
22. **Đơn cũ thiếu mã đơn, SĐT chủ nhà, ghi chú, ai hủy.** Ghi chú gửi lúc đặt không xem lại được ở đâu. `PastRow.tsx`, `TripCard.tsx`
    - **Đã sửa:** Đơn cũ hiện mã đơn, số điện thoại chủ nhà, ghi chú, ai hủy và lý do. (`1756473`)
23. **Không giới hạn đặt trước và số đơn chờ:** đặt được tới 2030, 17 đơn cùng lúc, trùng ngày nhau. `utils/pricing.ts`
    - **Đã sửa:** Đặt trước tối đa một năm, tối đa 5 đơn chờ cùng lúc. (`2c09fba`)
24. **Không có quên mật khẩu, đổi mật khẩu, sửa hồ sơ.** (Ba vai cùng nêu ít nhất một phần.) `auth.routes.ts`
    - **Đã sửa:** Có trang Tài khoản (sửa tên, SĐT, đổi mật khẩu). Quên mật khẩu thì gửi yêu cầu, admin cấp mật khẩu tạm, vì dự án chưa có dịch vụ gửi email. (`2c09fba`, `1756473`)

### Trợ lý Đức
25. ✔ (đọc code) **Bấm thẻ phòng thì mất ngày:** Đức báo 700.000đ cho 26–27/12, trang mở ra 29–30/12 và 550.000đ. `chat/RoomCard.tsx`
    - **Đã sửa:** Thẻ phòng giữ đúng ngày đã hỏi. (`1458614`)
26. **Đăng nhập xong Đức quên hết** dù hứa "đăng nhập rồi nhắn lại là mình đặt ngay"; nút Đăng nhập ở đầu trang còn đưa về trang chủ. `useChat.ts`, `AccountArea.tsx`
    - **Đã sửa:** Đăng nhập xong cuộc trò chuyện vẫn còn; nút Đăng nhập đưa về trang đang xem. (`3de3b10`, `1458614`)
27. **Thẻ sửa/hủy thiếu thông tin:** chỉ ghi "#758", không có mã HS…, giá cũ → giá mới, có mất phí không. `summaries.py`
    - **Đã sửa:** Thẻ ghi mã HS…, giá cũ → giá mới, hủy có miễn phí không. (`63256a5`, `3de3b10`)
28. **Tải lại trang mất thẻ phòng và nút thích;** tải lại khi câu đầu đang trả lời thì mất cả câu hỏi. `useChat.ts`
    - **Đã sửa:** Tải lại trang vẫn còn thẻ phòng, nút thích và câu hỏi đang chờ. (`63256a5`, `1458614`)
29. **Đặt qua Đức xong không có mã đơn, không link;** trang Đơn của tôi đang mở không tự cập nhật; câu "bạn xác nhận nhé" sai vì người xác nhận là chủ nhà.
    - **Đã sửa:** Đặt xong có mã đơn và link, trang đang mở tự cập nhật, câu báo nói đúng là chờ chủ nhà xác nhận. (`3de3b10`, `1458614`)
30. **Chờ 20–47 giây không lời giải thích,** không có nút Dừng. Bấm "Để sau" cũng gọi model.
    - **Đã sửa:** Có lời giải thích khi chờ lâu và nút Dừng; "Để sau" không gọi model nữa. Thời gian model trả lời thì không đổi. (`3de3b10`, `1458614`)
31. **Có số [1] mà không có danh sách nguồn** khi Đức tra bằng công cụ. Gặp 1 lần. `api/events.py`
    - **Đã sửa:** Luôn gửi kèm danh sách nguồn khi câu trả lời có số [1]. (`3de3b10`)
32. **Sai thứ trong tuần** ("Thứ Bảy 27/12", thật là Chủ nhật) và **liệt kê sai đơn sắp tới.** Mỗi lỗi gặp 1 lần, chủ yếu do model.
    - **Đã sửa:** Code tính sẵn thứ trong tuần và tách đơn sắp tới, đơn đã qua cho model. Mới có test tự động, chưa hỏi thử model thật. (`3de3b10`)
33. **Tài liệu AI mô tả tính năng không có** (nhắn tin với chủ nhà, mục thông báo, yêu cầu hỗ trợ) và còn tên cũ "Homestay AI".
    - **Đã sửa:** Sửa 76 tài liệu. Phải nạp lại tài liệu cho Đức thì mới có tác dụng. (`2e5c9b1`)

### Chủ nhà
34. **Có đơn mới mà không biết:** không huy hiệu ở Đơn đặt, Tổng quan không tự cập nhật. `layout/Header.tsx`
    - **Đã sửa:** Có huy hiệu ở Đơn đặt, tự cập nhật mỗi phút. (`1494921`)
35. ✔ **Ô tìm ở Đơn đặt nhảy con trỏ:** gõ "thanh " trước "binh" ra "tbinhhanh ". Giả lập bộ gõ tiếng Việt cũng bị mất dấu (chưa thử UniKey thật). `HostBookingsPage.tsx`
    - **Đã sửa:** Ô tìm giữ đúng con trỏ. (`1494921`)
36. ✔ (đọc code) **Nhận cả giờ vô lý:** nhận 02:00, trả 23:30. `homestay.validator.ts`
    - **Đã sửa:** Nhận phòng 08:00–22:00, trả phòng 06:00–18:00, giờ trả không muộn hơn giờ nhận. (`73cf739`, `da6a042`)
37. **Nhận phòng, Trả phòng, Không đến không hoàn tác được,** hộp hỏi không nói điều đó. `StayActions.tsx`
    - **Đã sửa:** Hoàn tác được trong 24 giờ, hộp hỏi có nói. (`73cf739`, `1494921`)
38. **Đơn ở phòng tạm ngưng nhìn như "Đã hoàn thành"** trên lịch. `RoomCalendar.tsx`
    - **Đã sửa:** Đơn ở phòng tạm ngưng giữ đúng màu. (`1494921`)
39. **Ghi chú có link dài làm vỡ trang Đơn đặt.** `BookingCard.tsx`
    - **Đã sửa:** Link dài tự xuống dòng. (`1494921`)
40. **Ô "đơn chờ" bỏ mất homestay đang lọc;** trang Đơn đặt không lọc được theo homestay hay ngày. `TodayBoard.tsx`
    - **Đã sửa:** Lọc được theo homestay và ngày; ô "đơn chờ" giữ homestay đang chọn. (`1494921`)
41. **Báo lỗi tiếng Anh kỹ thuật** ở form phòng và tài liệu AI, ví dụ "body.name: String must contain…". `RoomForm.tsx`, `DocForm.tsx`
    - **Đã sửa:** Lỗi nhập liệu bằng tiếng Việt, ví dụ "Tên: không được để trống". (`73cf739`)
42. **Quên chọn homestay khi thêm phòng: bấm nút như không có gì,** lỗi hiện ở đầu trang ngoài màn hình. `HostRoomEditPage.tsx`
    - **Đã sửa:** Chọn homestay là một ô bắt buộc nằm trong form. (`da6a042`)
43. **Rời form đang điền dở thì mất hết,** không hỏi. (Hai vai cùng gặp.)
    - **Đã sửa:** Hỏi trước khi rời form chưa lưu. (`da6a042`)
44. **Mở được form sửa phòng của chủ khác,** bấm Lưu mới bị chặn (dữ liệu an toàn).
    - **Đã sửa:** Không mở được form phòng của chủ khác. (`da6a042`)
45. **Một ảnh quá 5 MB làm hỏng cả lượt tải.** `RoomPhotos.tsx`
    - **Đã sửa:** Ảnh hỏng bị bỏ qua và báo tên, các ảnh còn lại vẫn tải lên. (`da6a042`)
46. **Thiếu cách liên hệ:** số điện thoại không bắt buộc, nên có đơn mà hai bên không gọi được cho nhau. Trang Duyệt không có SĐT, số tiền, link đơn.
    - **Đã sửa:** Trang Duyệt có SĐT, số tiền, link đơn. Khách chưa có SĐT được nhắc bổ sung lúc đặt; đăng ký mới thì bắt buộc. (`73cf739`, `1494921`)
47. **Chủ nhà không thấy đánh giá** trong khu quản lý, không trả lời được.
    - **Đã sửa:** Có trang Đánh giá, chủ nhà trả lời được và khách thấy câu trả lời. (`73cf739`, `1771994`)
48. **Tài khoản chủ nhà mới chỉ thấy toàn số 0,** không có bước tiếp theo; được duyệt cũng không báo.
    - **Đã sửa:** Chủ nhà mới thấy các bước cần làm; có báo khi được duyệt, bị từ chối hoặc bị ẩn. (`1771994`, `03c62a8`)
49. **Trang chủ không có lời mời cho người muốn cho thuê nhà.**
    - **Đã sửa:** Trang chủ và chân trang có lời mời đăng homestay. (`1771994`)

### Admin
50. ✔ **Tìm không dấu không ra tên có "Đ":** "do thi binh" ra 0, "đỗ thị bình" ra 1. `admin-*.service.ts`
    - **Đã sửa:** Tìm không cần dấu ở người dùng, homestay, đơn và đánh giá. (`7acaa67`)
51. **Số ở Tổng quan không khớp danh sách mở ra:** "Đơn mới tháng này 144" mở ra cả 754 đơn; không lọc được theo ngày đặt. `AdminOverviewPage.tsx`
    - **Đã sửa:** Mỗi số mở ra đúng bấy nhiêu dòng; lọc được theo ngày đặt. (`7acaa67`, `03c62a8`)
52. **Doanh thu gồm cả đơn chưa ở** (51 trong 56 triệu) và đơn đã qua ngày mà chưa chốt; không giải thích. `booking.model.ts`
    - **Đã sửa:** Doanh thu chỉ tính đơn khách đã đến ở; tiền sắp tới và tiền chưa chốt ghi riêng, bấm vào là ra các đơn đó. (`7acaa67`, `03c62a8`)
53. **Khóa hoặc ẩn không cho biết còn bao nhiêu đơn sắp tới,** khách cũng không được báo.
    - **Đã sửa:** Hộp thoại ghi số đơn sắp tới kèm link. Khách thấy báo ở "Đơn của tôi" và hủy được ngay, không phải chờ chủ nhà. (`7acaa67`, `03c62a8`)
54. **Không tìm được đơn theo homestay hay chủ nhà;** trang Đánh giá không có ô tìm.
    - **Đã sửa:** Tìm được đơn theo homestay, chủ nhà; trang Đánh giá có ô tìm. (`7acaa67`, `03c62a8`)
55. **Chữ mâu thuẫn khi homestay bị ẩn:** "Đang hiển thị" cạnh "Bị admin ẩn". `HomestayList.tsx`
    - **Đã sửa:** Chỉ còn một nhãn "Bị admin ẩn" kèm lý do. (`03c62a8`)

### Điện thoại
56. ✔ **Cuộn trang chủ thì tiêu đề lớn đè lên thanh đầu trang.** `layout/Header.tsx`, `useScrolledPast.ts`
    - **Đã sửa:** Thanh đầu trang có nền ngay khi cuộn. (`1771994`)
57. ✔ **Ở 360px ảnh đại diện che số yêu cầu chờ duyệt;** ở 320px đè cả biểu tượng. `layout/Header.tsx`
    - **Đã sửa:** Đã xem lại ở 320, 360, 768 và 1024px: không còn đè nhau. (`1771994`, `4cb1bbe`)
58. **Menu chỉ có biểu tượng, không chữ;** vùng bấm 36×28px. (Ba vai cùng nêu.)
    - **Đã sửa:** Chữ nằm dưới biểu tượng, vùng bấm cao ít nhất 44px. (`1771994`, `4cb1bbe`)

## C. Nhẹ

Cả 15 mục đã sửa: 2 mục ở nhóm B, 13 mục trên nhánh `fix/loi-nhe-nguoi-dung-thu`.

- ✔ `maxPrice` cực lớn trên URL làm server trả 500.
  - **Đã sửa:** cùng nhóm B, số tiền tối đa 1 tỷ, lớn hơn thì trả 400.
- Thẻ đơn và trang Đơn đặt không ghi năm.
  - **Đã sửa:** ghi "25/11 → 26/11/2026"; qua năm mới thì ghi năm ở cả hai ngày. (`29cda8b`, `6b25543`)
- Nhãn "Tên đăng nhập" nhưng phải nhập email.
  - **Đã sửa:** nhãn là "Email". (`29cda8b`)
- Form đánh giá chọn sẵn 5 sao, gửi rồi không sửa được.
  - **Đã sửa:** không chọn sẵn sao; khách sửa được số sao và nhận xét tới khi chủ nhà trả lời hoặc admin ẩn (`PATCH /reviews/:id`). (`c532c44`)
- Hạn "trước 5 ngày" dễ đếm nhầm, nên ghi ngày cụ thể ở mục Chính sách.
  - **Đã sửa:** ghi ngày cuối được hủy miễn phí theo ngày đang chọn, chưa chọn thì lấy ví dụ. (`29cda8b`)
- Khung đặt in to giá ngày thường khi đang chọn cuối tuần.
  - **Đã sửa:** toàn đêm cuối tuần thì in giá cuối tuần, lẫn cả hai loại thì ghi "Từ …". (`29cda8b`)
- Mở ảnh lớn trên điện thoại lại nhỏ hơn ảnh trên trang.
  - **Đã sửa:** ảnh chiếm cả màn hình điện thoại. (`0941481`)
- Bấm "Giới thiệu" thì thanh mục tô "Chính sách"; dải "Mọi người cũng xem" dính mép trái.
  - **Đã sửa:** tô mục đứng trên cùng thay vì mục ở giữa màn hình; dải giữ khoảng cách lề. (`29cda8b`)
- Trang "không có quyền" không có nút quay về.
  - **Đã sửa:** có nút về trang chủ hoặc trang quản lý của người đó. (`29cda8b`)
- Màn 320px bị cắt chữ ở ô ngày và bộ lọc.
  - **Đã sửa:** ô ngày bỏ biểu tượng, số khách và giá chiếm cả hàng. (`6b25543`)
- Khung chat cuộn xuống cuối, che đầu câu trả lời có thẻ phòng.
  - **Đã sửa:** câu trả lời dài hơn khung thì dừng ở dòng đầu của nó. (`0941481`)
- "Cuối tuần này" ở trang chủ là 2 đêm, với Đức là 1 đêm.
  - **Đã sửa:** ngày cuối tuần được tính sẵn bằng code rồi đưa cho Đức, giống hệt trang chủ (prompt v8). Đã thử hai câu với model thật, chọn đúng ngày. (`3aaf505`)
- Hỏi gặp người thật thì Đức chỉ sang kênh hỗ trợ không có trên web.
  - **Đã sửa:** cùng nhóm B, tài liệu không còn nhắc các kênh đó.
- Log chat AI không xem được cả cuộc trò chuyện.
  - **Đã sửa:** nút "Xem cả cuộc trò chuyện" trong cửa sổ chi tiết. (`237ed65`)
- Lịch cắt đơn dài mà vẫn bo tròn như kết thúc ở đó.
  - **Đã sửa:** phía còn tiếp thì cạnh thẳng, có mũi tên. (`4c681b5`)

## D. Tính năng người dùng thật cần mà chưa có

- ✔ Chủ nhà: chặn vài ngày, nhập đơn khách gọi điện, xem doanh thu. Đã làm ngày 23/12/2026.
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
