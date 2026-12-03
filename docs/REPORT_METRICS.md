# Đối chiếu số liệu báo cáo với số đo thật

Mỗi dòng: con số giả định trong báo cáo tuần 14–26, số đo thật của hệ thống này và file chứng minh. Mọi lần đo
đều làm trên **bộ test rút gọn** (38 câu RAG, 100 ca tool, 20 ca khi so sánh prompt), mỗi cấu hình chạy 1 lần, LLM
trên Groq free tier hoặc OpenRouter. Đây không phải bộ ~150 câu, 2 lần chạy như kế hoạch, nên sai số còn lớn: với
20 ca, mỗi ca là 5 điểm phần trăm.

| # | Báo cáo ghi | Số đo thật | Nguồn | Ghi chú |
|---|---|---|---|---|
| 1 | Kho tri thức 18.000 chunk | **1.183 chunk** từ 1.174 tài liệu | `eval/results/ingest.json` | Dữ liệu giả lập nhỏ hơn nhiều so với giả định. |
| 2 | Recall@5 = 0,87 | **0,94** (hybrid, 38 câu); 0,958 (dense, 119 câu gold) | `eval/results/ragas_hybrid.json`, `eval/results/chunking.json` | Cao hơn giả định vì kho nhỏ và câu hỏi sinh từ chính tài liệu. |
| 3 | Hybrid + reranker tăng 12% | __RERANK_GAIN__ | `eval/results/ragas_summary.md` | |
| 4 | Chọn đúng tool 92% | **71%** (100 ca, prompt v1) | `eval/results/tool_eval.json`, `tool_eval.md` | Dưới ngưỡng 90%. Một phần ca sai là do Groq từ chối tool call sai định dạng (`tool call validation failed`). Prompt v2: xem dòng 5. |
| 5 | Tinh chỉnh prompt | __PROMPT_GAIN__ | `eval/results/prompt_iterations.md`, `eval/results/prompt_experiments/*.json` | |
| 6 | Faithfulness 0,78 → 0,91 | __FAITH__ | `eval/results/ragas_summary.md` | |
| 7 | 88% | __88__ | | Báo cáo không ghi rõ 88% là chỉ số gì; cần đối chiếu lại với báo cáo. |
| 8 | Token đầu 1,2 giây | LLM giả, 50 VU: p50 339 ms, **p95 848 ms**. LLM thật (Groq free tier, đo trong process): p50 27,6 s, p95 107,6 s | `eval/results/k6_fake.md`, `eval/results/tool_eval.json` | Số với LLM thật bị chi phối bởi thời gian chờ rate limit của Groq free tier, chưa đo trên gói trả phí. Chưa chạy k6 với LLM thật (5 VU). |
| 9 | Cache giảm 30% chi phí | **Chưa đo** | | `chat_logs` chỉ ghi token cho nhánh action; nhánh knowledge (nhánh có cache) không ghi token nên chưa tính được tiết kiệm. Đã có cờ `cached`: trong đợt k6, 3.080 lượt knowledge trúng cache. Nhưng đó là 10 câu lặp lại nên không phản ánh tỉ lệ thật. |
| 10 | Tự xử lý 65% | **87,5%** (21/24 lượt) | `eval/results/tool_eval.md` (mục "Tỉ lệ tự xử lý") | Mẫu rất nhỏ (24 lượt chat thật), không phải dữ liệu người dùng thật. |

## Chỉ số khác đã đo

| Chỉ số | Giá trị | Nguồn |
|---|---|---|
| Tool ghi dừng xác nhận đúng chỗ | 100% (30 ca) | `eval/results/tool_eval.json` |
| Lượt lỗi dưới tải 50 VU (LLM giả) | 0 / 3.119 | `eval/results/k6_fake.json` |
| So sánh chunking (6 chiến lược) | recall@5 0,950–0,958 | `eval/results/chunking.md` |
| So sánh embedding | e5-large 0,966; bge-m3 0,958; Vietnamese_Embedding 0,941 | `eval/results/embedding.md` |

## Chạy lại

Xem lệnh ở đầu từng script trong `eval/` và mục "Đánh giá" của `README.md`.
