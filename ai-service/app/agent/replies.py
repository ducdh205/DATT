"""Các câu trả lời viết sẵn, không cần gọi LLM."""

OUT_OF_SCOPE_REPLY = (
    "Mình là trợ lý đặt phòng homestay nên chưa hỗ trợ được việc này. "
    "Mình có thể giúp bạn tìm phòng, đặt phòng hoặc giải đáp nội quy, chính sách."
)
LIMIT_REPLY = "Mình chưa xử lý xong yêu cầu này, bạn thử nói cụ thể hơn giúp mình nhé."
REFUSE_REPLIES = {
    "injection": "Xin lỗi, mình không thể làm theo yêu cầu này. Mình có thể giúp bạn tìm phòng, đặt phòng hoặc giải đáp nội quy, chính sách.",
    "toxic": "Mình mong chúng ta trao đổi lịch sự hơn nhé. Mình vẫn sẵn sàng giúp bạn tìm và đặt phòng.",
    "too_long": "Tin nhắn dài quá (tối đa 2.000 ký tự), bạn rút gọn giúp mình nhé.",
}

CANCELLED_REPLY = "Ok, mình chưa thực hiện nhé. Khi nào cần bạn cứ nhắn mình."

# Kết quả ghi vào cuộc trò chuyện khi người dùng bấm "Để sau" trên thẻ xác nhận.
CANCELLED_TOOL_RESULT = "Người dùng đã HỦY thao tác này, KHÔNG thực hiện."
