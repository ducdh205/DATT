# Đối chiếu số liệu báo cáo với số đo thật

Mỗi dòng: con số giả định trong báo cáo tuần 14–26, số đo thật của hệ thống này và file chứng minh. Mọi lần đo
đều làm trên **bộ test rút gọn** (38 câu RAG, 100 ca tool, 20 ca khi so sánh prompt), mỗi cấu hình chạy 1 lần, LLM
trên Groq free tier hoặc OpenRouter. Đây không phải bộ ~150 câu, 2 lần chạy như kế hoạch, nên sai số còn lớn: với
20 ca, mỗi ca là 5 điểm phần trăm.

## Số đo thuộc phiên bản nào

Các số dưới đây đo ngày 01–04/12/2026. Sau đó hệ thống còn thay đổi và **chưa đo lại**, nên khi trích số vào báo cáo phải ghi kèm phiên bản.

| Phép đo | Lúc đo | Bản hiện tại |
|---|---|---|
| Gọi tool, 100 ca (dòng 4) | prompt v1 | prompt v8 |
| So sánh prompt, 20 ca (dòng 5) | prompt v1, v2, v3 | prompt v8 |
| RAGAS: faithfulness, answer_relevancy (dòng 6) | prompt v3 | prompt v8 |
| Tìm kiếm có rerank (dòng 3, 6) | bật rerank | rerank **tắt** mặc định (`USE_RERANK=false`, từ 21/12/2026) |
| k6 với LLM giả (dòng 8) | bật rerank, cache đã làm ấm | rerank tắt |
| Kho tri thức (dòng 1, 2, 3, 6) | dữ liệu ngày 01/12 | 98/500 tài liệu trong `knowledge_docs.json` đã sửa ngày 22/12 |

Bản đang chạy là hybrid + viết lại câu hỏi, không rerank. Cấu hình này chưa được đo riêng. Gần nhất là `hybrid` (Recall@5 0,938;
MRR 0,881), và faithfulness của `hybrid` cũng chưa đo. Vì vậy **0,927 là kết quả khi bật rerank, không phải của bản mặc định**.

## Đối chiếu từng con số

| # | Báo cáo ghi | Số đo thật | Nguồn | Ghi chú |
|---|---|---|---|---|
| 1 | Kho tri thức 18.000 chunk | **1.183 chunk** từ 1.174 tài liệu | `eval/results/ingest.json` | Dữ liệu giả lập nhỏ hơn nhiều so với giả định. |
| 2 | Recall@5 = 0,87 | **0,94** (hybrid, 38 câu); 0,958 (dense, 119 câu gold) | `eval/results/ragas_hybrid.json`, `eval/results/chunking.json` | Cao hơn giả định vì kho nhỏ và câu hỏi sinh từ chính tài liệu. |
| 3 | Hybrid + reranker tăng 12% | Recall@5: dense 0,922 → hybrid 0,938 → hybrid + rerank **0,953** (+3,4%). MRR: 0,922 → 0,881 → **0,938**. Thêm viết lại câu hỏi: 0,906 / 0,875 (giảm) | `eval/results/ragas_summary.md`, `ragas_<config>.json` | Mức tăng nhỏ hơn 12% vì dense đã đạt 0,92 trên kho nhỏ. Rerank chạy CPU nên p50 tăng từ 0,5 s lên 28,7 s (xem `k6_fake.md`). Viết lại câu hỏi không có lợi trên bộ câu hỏi một lượt này. |
| 4 | Chọn đúng tool 92% | **71%** (100 ca, prompt v1) | `eval/results/tool_eval.json`, `tool_eval.md` | Dưới ngưỡng 90%. Một phần ca sai là do Groq từ chối tool call sai định dạng (`tool call validation failed`). Prompt v2: xem dòng 5. |
| 5 | Tinh chỉnh prompt | 2 vòng (v1 → v2 → v3) trên 20 ca: chọn đúng tool 45% → 55% → **75%**, đúng tham số 25% → 40% → **60%** | `eval/results/prompt_iterations.md`, `eval/results/prompt_experiments/*.json` | v2 sửa quy tắc cho agent, v3 sửa quy tắc cho router. 4/5 ca sai còn lại ở v3 là do Groq từ chối tool call sai định dạng. Mẫu 20 ca nên mỗi ca là 5 điểm phần trăm. Số liệu RAGAS đo trên prompt v3. Từ v4 tới v8 (bản hiện tại) không đo lại; các thay đổi được ghi trong `prompt_iterations.md`. |
| 6 | Faithfulness 0,78 → 0,91 | dense 0,883 → hybrid + rerank **0,927** (cùng 15 câu). answer_relevancy 0,790 → 0,733; từ chối đúng câu ngoài tài liệu 0,83 → 1,0 | `eval/results/ragas_summary.md`, `ragas_dense_only.json`, `ragas_hybrid_rerank.json` | Chỉ chấm faithfulness và answer_relevancy trên 15 câu cố định (hạn mức Groq free tier), giám khảo `gpt-oss-120b`, prompt v3. Mức tăng chủ yếu từ 2 câu single-hop (rq-008: 0 → 0,6; rq-015: 0,75 → 0,8). p50/p95 trong `ragas_summary.md` của 2 lượt này gồm cả thời gian chờ rate limit nên không dùng làm số độ trễ; độ trễ rerank lấy từ lượt chỉ đo retrieval (`ragas_hybrid_rerank.retrieval_only.jsonl`). |
| 7 | 88% | **Không đối chiếu được** | | Báo cáo không ghi rõ 88% là chỉ số gì nên không có số đo tương ứng. |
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
