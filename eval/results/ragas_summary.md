# RAGAS và retrieval theo cấu hình

Bộ câu hỏi: `eval/datasets/rag_testset.jsonl` (bản rút gọn). recall@5/MRR tính trên mọi câu trả lời được; chỉ số RAGAS chỉ tính trên
`ragas_n` câu (tập con cố định, do hạn mức token/ngày của giám khảo trên Groq free tier); ô trống = không đo.
refusal_ok là tỉ lệ câu `unanswerable` mà trợ lý nói là chưa có thông tin. p50/p95: thời gian chạy chain (giây).

| config | n | recall@5 | mrr | ragas_n | faithfulness | answer_relevancy | context_precision | context_recall | refusal_ok | p50_s | p95_s |
|---|---|---|---|---|---|---|---|---|---|---|---|
| dense_only | 38 | 0.9219 | 0.9219 | 15 | 0.8833 | 0.7904 |  |  | 0.8333 | 6.26 | 697.99 |
| hybrid | 38 | 0.9375 | 0.8812 | 0 |  |  |  |  |  | 0.48 | 1.05 |
| hybrid_rerank | 38 | 0.9531 | 0.9375 | 15 | 0.9267 | 0.7325 |  |  | 1.0 | 73.82 | 928.88 |
| hybrid_rerank_rewrite | 38 | 0.9062 | 0.875 | 0 |  |  |  |  |  | 28.47 | 38.83 |

Chain: main `groq:qwen/qwen3.8-27b`, fast `groq:openai/gpt-oss-20b`; giám khảo RAGAS `groq:openai/gpt-oss-120b`; embedding `bge-m3`.
