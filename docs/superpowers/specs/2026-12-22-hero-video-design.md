# Video nền lặp lại cho màn hình đầu trang chủ

Ngày: 2026-12-22 · Nhánh: feat/hero-video · Bổ sung cho [trang chủ HST](2026-12-05-landing-luxe-design.md)

## Ý định

Người dùng muốn trang chủ "đẹp, mượt, animation ấn tượng", "như video nhưng ngắn". Đã chốt:
**video nền lặp lại** sau tiêu đề và ô tìm phòng, mở đầu bằng logo HST ngắn.

## Mục tiêu / không làm / tránh

- Mục tiêu: vào trang là thấy phim khoảng 15 giây về các vùng đất, không tiếng, lặp không lộ vết nối.
- Không làm: cảnh cuộn ngang 8 vùng đất; đổi các phần bên dưới; đổi luồng tìm phòng; thư viện animation.
- Tránh: chữ khó đọc trên phim; phim làm chậm lần tải đầu; mở màn cản khách tìm phòng;
  chuyển động không tắt được; dùng cảnh quay không rõ quyền; đổi tông "Biển sâu".

## Các hướng đã cân nhắc

- **Video nền lặp lại (đã chọn)**: ấn tượng ngay khi mở, trang vẫn ngắn.
- Chỉ đoạn mở màn: xem xong là hết. Lấy một nét của hướng này: logo khoảng 1,5 giây.
- Video chạy theo tay cuộn: trang dài, file nặng.

## Nguồn phim

Không có cảnh quay Việt Nam dùng được: clip Hạ Long của Mixkit chỉ cho dùng cá nhân; Pexels, Pixabay và
Videvo chặn tải tự động; Wikimedia không có cảnh phù hợp. Dùng phương án dự phòng đã báo trước: dựng phim từ
ảnh Unsplash sẵn có trong dự án. Bản đồ độ sâu cho máy quay lướt qua cảnh, mặt nước gợn, sương trôi.
Thứ tự: Hạ Long → Hà Giang → Ninh Bình → Hội An → Phú Quốc → lặp lại.
Khi có cảnh quay thật, chỉ cần thay file trong `frontend/public/media/`.

## Hành vi

1. **Phim nền**: ảnh tĩnh (khung đầu của phim) hiện trước; phim tải sau khi trang tải xong và hiện dần khi
   đã chạy. Điện thoại dùng bản nhỏ hơn.
2. **Chỉ ảnh tĩnh** khi máy bật giảm chuyển động, bật tiết kiệm dữ liệu, mạng 2G/3G, hoặc phim lỗi.
3. **Nút tạm dừng/chạy** ở góc dưới trái, vì góc phải là nút chat của Đức (chuyển động lặp trên 5 giây phải dừng được).
4. **Mở màn**: logo HST trên nền navy, sóng rút xuống để lộ phim, khoảng 1,5 giây. Mỗi phiên trình duyệt
   chỉ hiện một lần; bấm, gõ phím hay cuộn là bỏ qua. Không hiện khi giảm chuyển động.
5. **Tiêu đề** hiện từng chữ, rồi ô tìm phòng trượt lên. Trình đọc màn hình vẫn đọc nguyên câu.

## Quyết định của người xây

- H.264 MP4, bản máy tính tối đa khoảng 5 MB, bản điện thoại tối đa khoảng 2 MB.
- Script dựng phim nằm trong repo để làm lại được; không chạy khi build.
