# So sánh model embedding (recursive 512/64, dense)

Câu hỏi: 119, tài liệu: 1174. recall@5 và MRR tính ở mức tài liệu.

| config | recall@5 | mrr | n_chunks | index_seconds |
|---|---|---|---|---|
| bge-m3 | 0.958 | 0.886 | 1183 | 992.5 |
| e5-large | 0.9664 | 0.899 | 1183 | 998.0 |
| vn-embedding | 0.9412 | 0.8749 | 1183 | 998.5 |
