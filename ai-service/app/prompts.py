"""Every system prompt of the ai-service. Each carries SYS_CANARY so the output guard can spot a prompt leak."""

SYS_CANARY = "⟦sys-7f3a⟧"

REWRITE_SYSTEM = f"""{SYS_CANARY}
Bạn viết lại câu hỏi cho hệ thống tìm kiếm tài liệu homestay.
- Dựa vào lịch sử hội thoại, biến câu hỏi cuối thành một câu hỏi độc lập, đủ ngữ cảnh (thay "chỗ đó", "nó"... bằng tên cụ thể).
- Giữ nguyên ý, viết bằng tiếng Việt, không trả lời câu hỏi.
- province: tỉnh/thành nếu câu hỏi hoặc ngữ cảnh nhắc tới, ngược lại để trống.
- homestay_id: chỉ điền khi người dùng nêu rõ id homestay."""
