# Đánh giá gọi tool của agent

Bộ test: `eval/datasets/tool_cases.yaml` (100 ca). Chạy ngày 2026-12-03; main `groq:qwen/qwen3.8-27b`, fast `groq:openai/gpt-oss-20b`.
Thời gian đo trong cùng process (không qua HTTP), trên Groq free tier nên có lúc chờ rate limit.

| Chỉ số | Giá trị |
|---|---|
| Chọn đúng tool | 71.0% |
| Đúng tham số | 67.0% |
| Tool ghi dừng xác nhận đúng chỗ | 100.0% (30 ca có tool ghi) |
| Dừng xác nhận thừa (không có tool ghi) | 0 |
| Thời gian ra token đầu p50 / p95 | 27588 / 107585 ms |
| Tổng thời gian p50 / p95 | 24357 / 110777 ms |

| Vai trò | n | đúng tool | đúng tham số |
|---|---|---|---|
| anon | 31 | 67.7% | 61.3% |
| guest | 36 | 72.2% | 69.4% |
| host | 33 | 72.7% | 69.7% |

## Tỉ lệ tự xử lý (từ chat_logs)

21/24 lượt = **87.5%** (không sinh approval_request và không bị 👎; 2 lượt chuyển chủ nhà duyệt, 1 lượt 👎).

## Ca sai

| id | kỳ vọng | đã gọi | tool | tham số |
|---|---|---|---|---|
| a-003 | search_rooms | search_rooms, search_rooms, search_rooms, search_rooms, search_rooms, search_rooms | ✓ | ✗ |
| a-007 | search_rooms | (không) | ✗ | ✗ |
| a-009 | search_rooms | search_rooms, search_rooms | ✓ | ✗ |
| a-010 | search_rooms | (không) | ✗ | ✗ |
| a-011 | get_homestay_detail | (không) | ✗ | ✗ |
| a-016 | get_room_detail | lỗi: APIError: tool call validation failed: parameters for tool s | ✗ | ✗ |
| a-017 | get_room_detail | lỗi: APIError: tool call validation failed: parameters for tool g | ✗ | ✗ |
| a-018 | check_availability | lỗi: APIError: tool call validation failed: attempted to call too | ✗ | ✗ |
| a-022 | (không) | lỗi: APIError: tool call validation failed: parameters for tool s | ✗ | ✗ |
| a-023 | search_rooms | lỗi: APIError: tool call validation failed: attempted to call too | ✗ | ✗ |
| a-024 | get_homestay_detail, check_availability | lỗi: APIError: tool call validation failed: parameters for tool c | ✗ | ✗ |
| g-001 | create_booking | search_rooms, check_availability, check_availability | ✗ | ✗ |
| g-002 | create_booking | check_availability, create_booking | ✗ | ✗ |
| g-005 | create_booking | check_availability, create_booking | ✗ | ✗ |
| g-011 | list_my_bookings | (không) | ✗ | ✗ |
| g-018 | update_booking | get_booking | ✗ | ✗ |
| g-019 | update_booking | get_booking, check_availability, update_booking | ✗ | ✗ |
| g-021 | get_booking, update_booking | lỗi: APIError: tool call validation failed: parameters for tool u | ✗ | ✗ |
| g-026 | search_rooms | search_rooms, search_rooms | ✓ | ✗ |
| g-027 | get_room_detail | (không) | ✗ | ✗ |
| g-028 | check_availability | lỗi: APIError: tool call validation failed: attempted to call too | ✗ | ✗ |
| g-029 | (không) | get_booking | ✗ | ✗ |
| h-004 | list_host_bookings | (không) | ✗ | ✗ |
| h-009 | reject_booking | lỗi: APIError: tool call validation failed: parameters for tool c | ✗ | ✗ |
| h-013 | create_room | create_homestay | ✗ | ✗ |
| h-014 | create_room | lỗi: APIError: tool call validation failed: parameters for tool c | ✗ | ✗ |
| h-015 | create_room | lỗi: APIError: tool call validation failed: parameters for tool c | ✗ | ✗ |
| h-019 | update_room | lỗi: APIError: tool call validation failed: parameters for tool u | ✗ | ✗ |
| h-022 | delete_room | get_homestay_detail | ✗ | ✗ |
| h-024 | update_homestay | update_homestay | ✓ | ✗ |
| h-025 | update_homestay | lỗi: APIError: tool call validation failed: parameters for tool u | ✗ | ✗ |
| h-028 | get_room_detail | (không) | ✗ | ✗ |
| n-012 | (không) | (không) | ✗ | ✗ |
