"""LLM output schemas and prompt builders for synthetic Vietnamese homestay data.

Only free text comes from the LLM; every number, date and status is decided by the seeded RNG
and passed *into* the prompt, so the text stays consistent with the structured records.
"""

from pydantic import BaseModel, Field

PLATFORM = "HST"

SYSTEM_RULES = f"""Bạn viết dữ liệu mẫu tiếng Việt cho sàn đặt phòng homestay "{PLATFORM}".
Viết tự nhiên như người Việt thật, có dấu đầy đủ, không dùng tiếng Anh trừ tên riêng.
Không bịa số điện thoại, email, website hay mã giảm giá. Không nhắc tới AI hay việc đây là dữ liệu mẫu."""

# ---------------------------------------------------------------- output schemas


class HomestayText(BaseModel):
    name: str = Field(description="Tên homestay ngắn gọn, dễ nhớ (không kèm tên tỉnh)")
    district: str = Field(description="Phường/xã hoặc khu vực trong địa phương")
    address: str = Field(description="Địa chỉ dạng số nhà + tên đường hoặc thôn/xóm, không gồm tỉnh")
    description: str = Field(description="Mô tả 120-200 từ: không gian, view, vị trí, điểm nổi bật, phù hợp với ai")
    house_rules: str = Field(description="Nội quy 5-8 gạch đầu dòng (giờ yên lặng, hút thuốc, thú cưng, khách thăm, ...)")


class RoomText(BaseModel):
    name: str = Field(description="Tên phòng, ví dụ 'Phòng Đồi Thông'")
    description: str = Field(description="Mô tả 50-90 từ: giường, view, nội thất, tiện ích")


class RoomTexts(BaseModel):
    rooms: list[RoomText]


class ReviewTexts(BaseModel):
    reviews: list[str] = Field(description="Mỗi phần tử là một đánh giá 20-60 từ, đúng thứ tự số sao đã cho")


class QAItem(BaseModel):
    question: str
    answer: str = Field(description="Câu trả lời 50-120 từ, cụ thể, đúng với quy định đã cho")


class FaqBatch(BaseModel):
    items: list[QAItem]


class Article(BaseModel):
    title: str
    content: str = Field(description="Nội dung 150-300 từ, có thể có tiêu đề phụ dạng '## ...'")


class ArticleBatch(BaseModel):
    items: list[Article]


# ---------------------------------------------------------------- fixed vocabularies

STYLES = [
    "nhà gỗ ấm cúng giữa rừng thông",
    "villa có hồ bơi riêng",
    "nhà sàn truyền thống",
    "căn hộ studio hiện đại gần trung tâm",
    "homestay vườn hoa cho gia đình",
    "bungalow sát biển",
    "nhà cổ được phục dựng",
    "homestay giá rẻ cho dân phượt",
    "farmstay có vườn rau và vật nuôi",
    "nhà kính view thung lũng",
]

ROOM_TYPES = {1: "single", 2: "double", 3: "triple", 4: "family", 6: "dorm", 8: "villa"}

FAQ_TOPICS = [
    "đặt phòng và xác nhận đơn",
    "thanh toán và hóa đơn",
    "hủy phòng và hoàn tiền",
    "đổi ngày hoặc số khách",
    "nhận phòng, trả phòng",
    "trẻ em và giường phụ",
    "thú cưng",
    "tài khoản và đăng nhập",
    "đánh giá sau khi ở",
    "an toàn và bảo mật thông tin",
    "liên hệ chủ nhà và nhờ trợ giúp",
    "trợ lý AI của sàn làm được gì",
    "chủ nhà đăng homestay",
    "giá cuối tuần và lễ Tết",
    "tiện ích và dịch vụ thêm",
]

GUIDE_TOPICS = [
    "món ăn đặc sản nên thử",
    "điểm tham quan nổi bật",
    "di chuyển từ sân bay/bến xe và đi lại tại chỗ",
    "thời tiết theo mùa và thời điểm đẹp nhất",
    "lịch trình gợi ý 2-3 ngày",
    "chợ, mua sắm và quà mang về",
    "lễ hội và sự kiện trong năm",
    "kinh nghiệm an toàn và chi phí",
]

POLICY_TOPICS = [
    "Điều khoản sử dụng chung",
    "Chính sách hủy phòng linh hoạt (flexible)",
    "Chính sách hủy phòng vừa phải (moderate)",
    "Chính sách hủy phòng nghiêm ngặt (strict)",
    "Quy trình hủy muộn cần chủ nhà duyệt",
    "Chính sách hoàn tiền",
    "Phương thức thanh toán",
    "Quy định về giá cuối tuần",
    "Quy định đổi ngày lưu trú",
    "Quy định số khách tối đa",
    "Quy định cho khách mang thú cưng",
    "Quy định về trẻ em",
    "Quy định giờ nhận và trả phòng",
    "Bảo vệ dữ liệu cá nhân",
    "Quy tắc ứng xử của khách",
    "Quy tắc dành cho chủ nhà",
    "Quy trình duyệt homestay mới",
    "Quy định đánh giá và nhận xét",
    "Xử lý tranh chấp giữa khách và chủ nhà",
    "Quy định về bồi thường hư hỏng",
    "Chính sách chống phân biệt đối xử",
    "An toàn phòng cháy chữa cháy",
    "Quy định về khách đặt hộ người khác",
    "Chính sách cho đoàn đông người",
    "Quy định về hút thuốc và chất cấm",
    "Quy định khi có thiên tai, dịch bệnh",
    "Liên hệ với chủ nhà và nhờ trợ giúp",
    "Sử dụng trợ lý AI và giới hạn trách nhiệm",
    "Quyền và nghĩa vụ của sàn",
    "Thay đổi điều khoản",
]

# Business rules the backend actually enforces; policy/FAQ text must agree with them.
BUSINESS_FACTS = """Quy định thật của sàn (bắt buộc viết đúng, không thêm con số khác):
- Hủy miễn phí nếu hủy trước ngày nhận phòng ít nhất: linh hoạt (flexible) 1 ngày, vừa phải (moderate) 5 ngày, nghiêm ngặt (strict) 14 ngày, tính từ 0 giờ ngày nhận phòng theo giờ Việt Nam.
- Đơn đang chờ xác nhận có thể hủy ngay bất cứ lúc nào.
- Hủy đơn đã xác nhận sau thời hạn miễn phí: yêu cầu được gửi cho chủ nhà duyệt; đơn giữ nguyên tới khi chủ nhà quyết định.
- Đơn mới ở trạng thái chờ xác nhận; chủ nhà xác nhận hoặc từ chối.
- Đổi ngày của đơn đã xác nhận: chỉ gửi được khi còn trong hạn hủy miễn phí; yêu cầu được gửi cho chủ nhà duyệt, đơn giữ nguyên ngày và giá cũ tới khi chủ nhà đồng ý; giá được tính lại theo ngày mới.
- Giá đêm thứ Sáu và thứ Bảy có thể cao hơn ngày thường (giá cuối tuần).
- Mỗi đơn tối đa 30 đêm; số khách không vượt sức chứa phòng.
- Giờ nhận phòng mặc định 14:00, trả phòng 12:00 (từng homestay có thể khác).
- Thanh toán trên sàn hiện là trạng thái mô phỏng; không có cổng thanh toán thật.
- Homestay mới đăng phải được quản trị viên duyệt trước khi hiển thị.
- Chỉ khách đã hoàn thành kỳ lưu trú mới được viết đánh giá.
- Sàn KHÔNG có: nhắn tin với chủ nhà, thông báo qua ứng dụng hay thư điện tử, mục gửi yêu cầu hỗ trợ hoặc khiếu nại. Khách viết ghi chú khi đặt phòng; đơn được xác nhận thì hai bên thấy số điện thoại của nhau trong đơn. Khách theo dõi đơn ở trang Đơn của tôi.
- Quên mật khẩu: bấm Quên mật khẩu ở trang đăng nhập, quản trị viên gọi xác minh rồi cấp mật khẩu tạm.
- Trợ lý AI đặt, sửa, hủy đơn được, nhưng chỉ sau khi người dùng bấm đồng ý trên thẻ xác nhận."""

POLICY_LABEL = {"flexible": "linh hoạt (hủy miễn phí trước 1 ngày)", "moderate": "vừa phải (hủy miễn phí trước 5 ngày)", "strict": "nghiêm ngặt (hủy miễn phí trước 14 ngày)"}

# ---------------------------------------------------------------- prompt builders


def homestay_prompt(province: str, style: str, policy: str, index: int) -> str:
    return f"""{SYSTEM_RULES}

Tạo thông tin cho homestay thứ {index + 1} tại {province}, phong cách: {style}.
Chính sách hủy của homestay là {POLICY_LABEL[policy]}; nội quy không được mâu thuẫn với điều này.
Tên phải khác biệt, không trùng các homestay phổ biến khác ở {province}."""


def rooms_prompt(homestay_name: str, province: str, style: str, specs: list[dict]) -> str:
    lines = "\n".join(
        f"{i + 1}. loại {s['room_type']}, tối đa {s['capacity']} khách, {s['area_m2']} m², tiện ích: {', '.join(s['amenity_codes']) or 'cơ bản'}"
        for i, s in enumerate(specs)
    )
    return f"""{SYSTEM_RULES}

Homestay "{homestay_name}" ở {province} ({style}) có {len(specs)} phòng theo đúng thứ tự sau:
{lines}
Viết tên và mô tả cho từng phòng, đúng {len(specs)} phòng, đúng thứ tự, khớp sức chứa và tiện ích. Không ghi giá."""


def reviews_prompt(homestay_name: str, province: str, ratings: list[int]) -> str:
    stars = ", ".join(f"{r} sao" for r in ratings)
    return f"""{SYSTEM_RULES}

Viết {len(ratings)} đánh giá của các khách khác nhau đã ở homestay "{homestay_name}" ({province}).
Số sao theo đúng thứ tự: {stars}. Nội dung phải khớp số sao (1-2 sao: phàn nàn cụ thể; 3 sao: khen chê lẫn lộn; 4-5 sao: hài lòng).
Mỗi đánh giá nhắc chi tiết khác nhau (sạch sẽ, chủ nhà, view, đồ ăn, vị trí, tiếng ồn, giá...)."""


def faq_prompt(topic: str, n: int, batch: int) -> str:
    return f"""{SYSTEM_RULES}

{BUSINESS_FACTS}

Viết {n} câu hỏi thường gặp (FAQ) khác nhau của khách hoặc chủ nhà trên sàn {PLATFORM} về chủ đề: {topic} (lô {batch + 1}).
Câu hỏi viết như người dùng thật hỏi; câu trả lời đúng với quy định ở trên."""


def guide_prompt(province: str, topic: str, n: int, batch: int) -> str:
    return f"""{SYSTEM_RULES}

Viết {n} bài cẩm nang du lịch khác nhau về {province}, chủ đề: {topic} (lô {batch + 1}).
Mỗi bài có tiêu đề riêng, thông tin thực tế, hữu ích cho khách thuê homestay. Không ghi giá vé cụ thể nếu không chắc."""


def policy_prompt(topics: list[str]) -> str:
    listing = "\n".join(f"- {t}" for t in topics)
    return f"""{SYSTEM_RULES}

{BUSINESS_FACTS}

Viết văn bản chính sách chính thức của sàn {PLATFORM} cho từng tiêu đề sau (giữ nguyên tiêu đề, đúng thứ tự):
{listing}
Văn phong rõ ràng như điều khoản dịch vụ, chia mục bằng '## '."""
