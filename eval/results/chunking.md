# So sánh chiến lược chunking (bge-m3, dense)

Câu hỏi: 119, tài liệu: 1174. recall@5 và MRR tính ở mức tài liệu.

| config | recall@5 | mrr | n_chunks | index_seconds |
|---|---|---|---|---|
| fixed-512/64 | 0.958 | 0.886 | 1183 | 1013.7 |
| recursive-256/32 | 0.9496 | 0.888 | 1705 | 1024.0 |
| recursive-512/64 | 0.958 | 0.886 | 1183 | 981.7 |
| recursive-1024/128 | 0.958 | 0.8804 | 1174 | 1022.6 |
| heading | 0.9496 | 0.9009 | 2321 | 1115.2 |
| semantic | 0.9496 | 0.9013 | 2354 | 4414.8 |
