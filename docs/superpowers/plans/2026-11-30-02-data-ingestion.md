# Kế hoạch 2: Dữ liệu giả lập, khung ai-service và ingestion

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sinh khoảng 1.200 tài liệu homestay tiếng Việt đã làm sạch và seed vào MySQL. Dựng khung ai-service và đưa tài liệu vào Qdrant (dense bge-m3 + sparse BM25). Có script thí nghiệm chunking và embedding ra số liệu thật.

**Architecture:** Script sinh dữ liệu trong `ai-service/scripts/datagen/` ghi JSON ra `data/generated/`, seeder Prisma nạp vào MySQL. ai-service lấy tài liệu qua `GET /internal/docs` của backend, chunk, embed rồi upsert vào một collection Qdrant có hai loại vector `dense` và `bm25`.

**Tech Stack:** Python 3.11, uv, FastAPI, pydantic-settings, LangChain (`langchain`, `langchain-groq`, `langchain-text-splitters`, `langchain-experimental`), sentence-transformers, transformers (tokenizer), qdrant-client, mmh3, datasketch, httpx, pytest, respx.

**Spec:** `docs/superpowers/specs/2026-11-30-homestay-ai-chatbot-design.md` (mục 7, 8.1, 8.2)

## Global Constraints

- Mọi embedding đều miễn phí và chạy local; không có khóa OpenAI.
- Model so sánh: `BAAI/bge-m3`, `intfloat/multilingual-e5-large`, `AITeamVN/Vietnamese_Embedding`; mặc định chọn `BAAI/bge-m3` (1024 chiều).
- Chunk mặc định: recursive, 512 token, overlap 64, đếm bằng tokenizer của bge-m3.
- Một collection Qdrant `homestay_kb`, vector có tên `dense` (cosine) và `bm25` (sparse, modifier IDF).
- Số lượng dữ liệu: 8 tỉnh (Đà Lạt, Sa Pa, Hội An, Hà Giang, Phú Quốc, Ninh Bình, Mộc Châu, Vũng Tàu), 100 homestay, khoảng 300 phòng, 30 user (1 admin, 9 host, 20 guest), khoảng 600 booking, khoảng 500 review, 150 FAQ, 320 cẩm nang địa phương (40 mỗi tỉnh), 30 chính sách sàn. Tổng tài liệu RAG khoảng 1.200.
- Sinh dữ liệu phải tái tạo được: seed RNG cố định, cache mọi lần gọi LLM, commit JSON kết quả.
- `SourceDoc` có đúng hình dạng do Kế hoạch 1, Task 8 định nghĩa.
- LLM được cấu hình bằng chuỗi `provider:model` (`init_chat_model`). Riêng tiền tố `fake:` dành cho test.

## Review Focus

- Văn bản tiếng Việt ở dạng Unicode tổ hợp (NFD, thường gặp khi copy từ macOS) → phải chuẩn hóa sang NFC trước khi chunk, sparse-encode và lọc theo tỉnh. Nếu không, "Đà Lạt" NFD sẽ không khớp với "Đà Lạt" NFC (Task 3, Task 6).
- Re-index một homestay → chunk cũ của homestay đó bị xóa hết, kể cả khi số chunk giảm, không để lại chunk mồ côi (Task 7).
- Backend không chạy khi ai-service gọi `/internal/docs` → `/ingest/sync` trả 502, collection giữ nguyên (Task 7).
- Tài liệu ngắn hơn một chunk vẫn ra đúng 1 chunk, tài liệu rỗng ra 0 chunk (Task 5).
- Gọi lại `/ingest/full` hai lần → số point không đổi, nhờ id point xác định theo `chunk_id` (Task 7).

---

### Task 1: Khung ai-service (config, LLM factory, health)

**Files:**
- Create: `ai-service/pyproject.toml`, `ai-service/app/__init__.py`, `ai-service/app/config.py`, `ai-service/app/llm.py`, `ai-service/app/main.py`, `ai-service/app/security.py`, `ai-service/tests/conftest.py`
- Test: `ai-service/tests/test_llm.py`, `ai-service/tests/test_health.py`

**Interfaces:**
- Produces:
  - `class Settings(BaseSettings)`, các trường và giá trị mặc định:

    | Trường | Mặc định |
    |---|---|
    | `main_model` | `"groq:llama-3.3-70b-versatile"` |
    | `fast_model` | `"groq:llama-3.1-8b-instant"` |
    | `fallback_model` | `None` |
    | `backend_url` | `"http://localhost:4000"` |
    | `service_key` | — |
    | `qdrant_url` | `"http://localhost:6333"` |
    | `redis_url` | `"redis://localhost:6379"` |
    | `collection` | `"homestay_kb"` |
    | `embed_model` | `"bge-m3"` |
    | `rerank_model` | `"BAAI/bge-reranker-v2-m3"` |
    | `chunk_size` | `512` |
    | `chunk_overlap` | `64` |
    | `jwt_secret` | — (dùng chung với backend, Kế hoạch 4 cần để kiểm tra JWT) |

    Đọc qua `get_settings()` (lru_cache).
  - `get_chat_model(role: Literal["main","fast"]) -> BaseChatModel`:
    - chuỗi `fake:<text>` → `FakeListChatModel(responses=[text])`;
    - chuỗi khác → `init_chat_model(model_str, temperature=0)`;
    - nếu có `fallback_model` → trả `model.with_fallbacks([fallback])`.
  - `require_service_key`: dependency FastAPI, kiểm header `X-Service-Key`, sai thì 401.
  - `create_app() -> FastAPI`; `GET /health` trả `{"status":"ok"}`.

- [ ] **Step 1: Viết test hỏng**: `MAIN_MODEL="fake:xin chào"` → `get_chat_model("main").invoke("hi").content == "xin chào"`; có `FALLBACK_MODEL` → đối tượng trả về là `RunnableWithFallbacks`; `GET /health` → 200.
- [ ] **Step 2:** `cd ai-service && uv run pytest tests/test_llm.py tests/test_health.py -v`. Kỳ vọng FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy lại test. Kỳ vọng PASS.
- [ ] **Step 5:** Commit `feat(ai): service skeleton, settings, llm factory`.

### Task 2: Sinh dữ liệu giả lập

**Files:**
- Create: `data/generate_config.yaml`, `ai-service/scripts/datagen/models.py`, `ai-service/scripts/datagen/generate.py`, `ai-service/scripts/datagen/llm_cache.py`, `ai-service/scripts/datagen/prompts.py`
- Test: `ai-service/tests/datagen/test_generate.py`

**Interfaces:**
- Produces:
  - Pydantic model `UserRec, HomestayRec, RoomRec, BookingRec, ReviewRec, KnowledgeDocRec`, khớp các cột Prisma (Kế hoạch 1, Task 2).
  - File đầu ra: `data/generated/{users,homestays,rooms,bookings,reviews,knowledge_docs}.json`.
  - `generate_all(config: GenConfig, llm: BaseChatModel, out_dir: Path, seed: int = 42) -> GenSummary` (số bản ghi theo từng loại).
  - `CachedLLM(llm, cache_dir=Path("data/raw/cache"))`: khóa cache là sha256 của prompt, giá trị lưu thành JSON.
- Phân chia việc sinh:
  - Trường có cấu trúc (giá 250.000–3.000.000đ làm tròn 50.000, sức chứa 1–8, ngày đặt trong khoảng 2026-06-01 đến 2027-03-31, chính sách hủy, tiện ích) sinh bằng `random.Random(seed)`.
  - Chỉ phần văn bản dùng LLM, qua `with_structured_output`: mô tả, nội quy, nội dung review, FAQ, cẩm nang, chính sách sàn.
  - Review chỉ gắn với booking đã `completed`.

- [ ] **Step 1: Viết test hỏng**: với `GenConfig` nhỏ (1 tỉnh, 2 homestay, FAQ 2, cẩm nang 2, chính sách 1) và LLM giả trả JSON hợp lệ:
  - mọi file đều validate đúng model;
  - mỗi review trỏ tới một booking `completed`;
  - chạy hai lần cùng seed → các file giống hệt nhau;
  - lần chạy thứ hai không gọi LLM (đếm số lần gọi bằng 0 nhờ cache).
- [ ] **Step 2:** Chạy test. Kỳ vọng FAIL.
- [ ] **Step 3:** Cài đặt; CLI `uv run python -m scripts.datagen.generate --config ../data/generate_config.yaml`.
- [ ] **Step 4:** Chạy test, kỳ vọng PASS. Sau đó chạy thật với Groq và kiểm tra `GenSummary` gần đúng các con số trong Global Constraints.
- [ ] **Step 5:** Commit `feat(data): synthetic homestay data generator` kèm `data/generated/*.json`.

### Task 3: Làm sạch dữ liệu và chuẩn hóa metadata

**Files:**
- Create: `ai-service/app/ingest/textnorm.py`, `ai-service/scripts/datagen/clean.py`
- Test: `ai-service/tests/test_textnorm.py`, `ai-service/tests/datagen/test_clean.py`

**Interfaces:**
- Produces:
  - `normalize_text(s: str) -> str`: chuyển NFC, bỏ thẻ HTML, bỏ ký hiệu markdown thừa (`**`, `#` ở đầu dòng giữ nguyên làm tiêu đề), gộp khoảng trắng, giữ xuống dòng đôi.
  - `canonical_province(name: str) -> str | None`: dùng bảng alias, ví dụ `"Da Lat"`, `"TP. Đà Lạt"`, `"đà lạt"` → `"Đà Lạt"`; không khớp → `None`.
  - `clean_dataset(in_dir: Path, out_dir: Path) -> CleanReport{total, dropped_short, dropped_duplicate, fixed_province}`. Luật làm sạch:
    - bỏ tài liệu có nội dung dưới 80 ký tự;
    - bỏ trùng gần giống bằng MinHash (shingle 5 ký tự, 128 hoán vị) với Jaccard ≥ 0,9, giữ bản đầu tiên;
    - ghi báo cáo ra `data/generated/clean_report.json`.

- [ ] **Step 1: Viết test hỏng**:
  - `normalize_text(unicodedata.normalize("NFD","Đà Lạt"))` trả về đúng chuỗi NFC `"Đà Lạt"`;
  - `normalize_text("<p>A</p>   B")` trả về `"A B"`;
  - `canonical_province("TP. Đà Lạt")` trả về `"Đà Lạt"`;
  - hai FAQ chỉ khác nhau một dấu chấm → còn lại 1;
  - tài liệu 50 ký tự bị bỏ;
  - các số trong `CleanReport` khớp.
- [ ] **Step 2:** Chạy test. Kỳ vọng FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy test, kỳ vọng PASS. Chạy `clean` trên dữ liệu thật rồi commit `data/generated` đã làm sạch.
- [ ] **Step 5:** Commit `feat(data): cleaning and metadata normalization`.

### Task 4: Seeder MySQL

**Files:**
- Create: `backend/prisma/seed.ts`, `data/fixtures/mini/*.json` (bộ dữ liệu nhỏ dùng cho test)
- Test: `backend/tests/seed.test.ts`

**Interfaces:**
- Consumes: các file JSON của Task 2 và Task 3.
- Produces:
  - `seed(dataDir: string): Promise<SeedSummary>`, gọi được bằng `npx prisma db seed`; thư mục mặc định là `../data/generated`.
  - Tài khoản demo cố định:
    - `admin@homestay.local` / env `SEED_ADMIN_PASSWORD`;
    - `host1@homestay.local`, `guest1@homestay.local`, mật khẩu `Demo@123`.
  - Seed tạo bảng tiện ích theo danh sách mã cố định ở Kế hoạch 1, Task 4.
  - Seed **không** gọi webhook; ingestion chạy riêng ở Task 7.

- [ ] **Step 1: Viết test hỏng**: `seed('data/fixtures/mini')` trên DB test → số bản ghi bằng số trong JSON; đăng nhập được bằng `guest1@homestay.local`; chạy seed lần hai không lỗi (xóa sạch rồi nạp lại).
- [ ] **Step 2:** Chạy test. Kỳ vọng FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy test, kỳ vọng PASS. Chạy `npx prisma db seed` vào DB dev.
- [ ] **Step 5:** Commit `feat(backend): seeder from generated data`.

### Task 5: Các chiến lược chunking

**Files:**
- Create: `ai-service/app/ingest/models.py`, `ai-service/app/ingest/chunking.py`
- Test: `ai-service/tests/test_chunking.py`

**Interfaces:**
- Produces:
  - `class SourceDoc(BaseModel)`: giống hệt kiểu TS của Kế hoạch 1, Task 8, trường viết kiểu snake_case (`doc_id, doc_type, title, content, metadata`); dùng alias để nhận camelCase từ backend.
  - `class Chunk(BaseModel)`:
    - `chunk_id = f"{doc_id}#{index}"`;
    - `doc_id`, `text` = `f"{title}\n{chunk_body}"` (chèn tiêu đề làm ngữ cảnh);
    - `metadata` = metadata của doc + `doc_type`, `title`, `chunk_index`.
  - `chunk_document(doc: SourceDoc, strategy: Literal["fixed","recursive","heading","semantic"] = "recursive", size: int = 512, overlap: int = 64, length_fn: Callable[[str], int] | None = None, embeddings: Embeddings | None = None) -> list[Chunk]`:
    - mặc định `length_fn` = số token theo tokenizer bge-m3 (`AutoTokenizer`, nạp lười);
    - `semantic` bắt buộc truyền `embeddings` (dùng `SemanticChunker`, breakpoint percentile 95);
    - `heading` tách theo tiêu đề markdown `#`/`##`; mục nào dài hơn `size` thì cắt tiếp bằng recursive.

- [ ] **Step 1: Viết test hỏng** (dùng `length_fn=lambda s: len(s.split())`):
  - văn bản 1.200 từ, recursive 512/64 → mọi chunk ≤ 512 + số từ của tiêu đề, và có ít nhất 3 chunk;
  - hai chunk liền kề có phần chồng nhau khác rỗng;
  - tài liệu 20 từ → 1 chunk; nội dung rỗng → `[]`;
  - `heading` với 3 mục `##` → 3 chunk, mỗi chunk bắt đầu bằng tiêu đề doc;
  - `chunk_id` là `"room:5#0"`, `"room:5#1"`, ...;
  - `semantic` không truyền embeddings → `ValueError`.
- [ ] **Step 2:** Chạy test. Kỳ vọng FAIL.
- [ ] **Step 3:** Cài đặt; gọi `normalize_text` trước khi chunk.
- [ ] **Step 4:** Chạy test. Kỳ vọng PASS.
- [ ] **Step 5:** Commit `feat(ai): chunking strategies`.

### Task 6: Embedding dense và sparse BM25 cho tiếng Việt

**Files:**
- Create: `ai-service/app/ingest/embeddings.py`, `ai-service/app/ingest/sparse.py`
- Test: `ai-service/tests/test_embeddings.py`, `ai-service/tests/test_sparse.py`

**Interfaces:**
- Produces:
  - `class DenseEmbedder(Protocol)`: thuộc tính `name: str`, `dim: int`; phương thức `embed_documents(texts: list[str]) -> list[list[float]]`, `embed_query(text: str) -> list[float]`.
  - `SentenceTransformerEmbedder(model_id, dim, query_prefix="", doc_prefix="")`: `normalize_embeddings=True`, batch 16.
  - `HashEmbedder(dim=64)`: tất định, chỉ dùng cho test.
  - `make_embedder(name: Literal["bge-m3","e5-large","vn-embedding","hash"]) -> DenseEmbedder`:
    - `e5-large` dùng tiền tố `"query: "` cho câu hỏi và `"passage: "` cho tài liệu;
    - `vn-embedding` trỏ tới `AITeamVN/Vietnamese_Embedding`.
  - `as_langchain(e: DenseEmbedder) -> Embeddings`: adapter để dùng với `SemanticChunker`.
  - `tokenize_vi(text: str) -> list[str]`: NFC, chữ thường, tách âm tiết bằng regex `\w+` (Unicode), trả về unigram + bigram nối bằng `_`. Ví dụ `"hồ bơi"` → `["hồ","bơi","hồ_bơi"]`.
  - `encode_sparse_doc(text) -> SparseVector`: `indices = mmh3.hash(token, signed=False)`, giá trị là tần suất xuất hiện.
  - `encode_sparse_query(text) -> SparseVector`: mỗi token duy nhất có giá trị 1.0. IDF do Qdrant tính qua modifier.

- [ ] **Step 1: Viết test hỏng**:
  - `tokenize_vi("Phòng có Hồ Bơi")` chứa `"hồ_bơi"` và `"phòng"`;
  - chuỗi NFD và NFC cho cùng kết quả;
  - `encode_sparse_doc("a a b")` ra giá trị `{a:2, b:1, a_a:1, a_b:1}` (so qua index đã hash);
  - mọi giá trị của sparse query đều bằng 1.0;
  - `HashEmbedder` ra vector độ dài 64, tất định, chuẩn L2 ≈ 1;
  - `make_embedder("e5-large")` có `query_prefix == "query: "` (chỉ khởi tạo cấu hình, không tải model, nhờ nạp lười).
- [ ] **Step 2:** Chạy test. Kỳ vọng FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy test. Kỳ vọng PASS.
- [ ] **Step 5:** Commit `feat(ai): dense embedders and vietnamese bm25 sparse encoder`.

### Task 7: Qdrant store, pipeline ingestion và endpoint `/ingest`

**Files:**
- Create: `ai-service/app/ingest/store.py`, `ai-service/app/ingest/source.py`, `ai-service/app/ingest/pipeline.py`, `ai-service/app/api/ingest.py`; Modify: `ai-service/app/main.py`; Modify: `backend/src/modules/internal/internal.routes.ts` (thêm tham số `docIds`)
- Test: `ai-service/tests/test_store.py`, `ai-service/tests/test_pipeline.py`, `ai-service/tests/test_ingest_api.py`

**Interfaces:**
- Consumes: `chunk_document`, `DenseEmbedder`, `encode_sparse_doc`; backend `GET /internal/docs?homestayId=&docIds=` (backend cần nhận thêm `docIds`, phân tách bằng dấu phẩy).
- Produces:
  - `ensure_collection(client: QdrantClient, name: str, dense_dim: int) -> None`: tạo vector `dense` (COSINE) và sparse `bm25` (`Modifier.IDF`); tạo payload index cho `doc_id`, `doc_type`, `province` (keyword) và `homestay_id` (integer); đã có collection thì bỏ qua.
  - `point_id(chunk_id: str) -> str`: `uuid5(NAMESPACE_URL, chunk_id)`.
  - `upsert_chunks(client, name, chunks, dense: list[list[float]], sparse: list[SparseVector]) -> int`: payload gồm `chunk_id, doc_id, text` và mọi trường metadata, viết kiểu snake_case.
  - `delete_where(client, name, *, doc_ids: list[str] | None = None, homestay_id: int | None = None) -> None`.
  - `class DocSource(Protocol)`: `fetch(homestay_id: int | None = None, doc_ids: list[str] | None = None) -> list[SourceDoc]`. Hai bản cài đặt: `BackendDocSource(base_url, service_key)` (httpx, timeout 10s) và `StaticDocSource(docs)`.
  - `class Ingestor(client, collection, embedder, source, size=512, overlap=64, strategy="recursive")`:
    - `ingest_all() -> IngestReport{docs: int, chunks: int}`;
    - `sync(homestay_id: int | None, doc_ids: list[str] | None, deleted: bool = False) -> IngestReport`: xóa chunk cũ trước (theo `homestay_id` hoặc `doc_ids`), rồi nếu không phải `deleted` thì fetch và upsert lại.
  - `POST /ingest/full` (service key): 202 `{"status":"started"}`, chạy bằng BackgroundTasks.
  - `POST /ingest/sync {homestayId?, docIds?, deleted?}` (service key): 200 `{"docs":n,"chunks":m}`; backend lỗi → 502 `{"detail":"backend_unavailable"}`.
  - Script CLI `uv run python -m app.ingest.pipeline --full`.

- [ ] **Step 1: Viết test hỏng** (`QdrantClient(":memory:")`, `HashEmbedder`, `StaticDocSource`):
  - ingest 3 doc → số point bằng tổng số chunk;
  - `ingest_all()` lần hai → số point không đổi;
  - đổi nội dung homestay 1 cho ngắn lại rồi `sync(homestay_id=1)` → không còn point nào có `chunk_id` cũ dư ra;
  - `sync(doc_ids=["kb:1"], deleted=True)` → point của `kb:1` biến mất;
  - API: không có key → 401; mock `BackendDocSource` ném `httpx.ConnectError` → 502.
- [ ] **Step 2:** Chạy test. Kỳ vọng FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy test, kỳ vọng PASS. Sau đó chạy ingest thật với bge-m3 vào Qdrant trong Docker; ghi lại số chunk và thời gian vào `eval/results/ingest.json`.
- [ ] **Step 5:** Commit `feat(ai): qdrant hybrid store and ingestion pipeline`.

### Task 8: Bộ câu hỏi chuẩn và thí nghiệm chunking, embedding [P1]

**Files:**
- Create: `ai-service/app/evaluation/metrics.py`, `eval/experiments/build_retrieval_gold.py`, `eval/experiments/chunking_compare.py`, `eval/experiments/embedding_compare.py`, `eval/datasets/retrieval_gold.jsonl`
- Test: `ai-service/tests/test_metrics.py`

**Interfaces:**
- Produces:
  - `dedupe_docs(ranked_chunk_doc_ids: list[str]) -> list[str]`: bỏ doc trùng, giữ thứ tự.
  - `recall_at_k(ranked_doc_ids: list[str], gold: set[str], k: int) -> float`; `mrr(ranked_doc_ids: list[str], gold: set[str]) -> float`.
  - `retrieval_gold.jsonl`: mỗi dòng `{"question": str, "gold_doc_ids": [str]}`, khoảng 120 câu. Sinh bằng LLM từ các chunk ngẫu nhiên (seed 7), đánh giá ở mức doc để so sánh được giữa các cách chunk.
  - Kết quả ra `eval/results/chunking.{json,md}` và `eval/results/embedding.{json,md}`, cột `config, recall@5, mrr, n_chunks, index_seconds`.
  - Cấu hình thí nghiệm:
    - chunking: `fixed-512/64`, `recursive-256/32`, `recursive-512/64`, `recursive-1024/128`, `heading`, `semantic`, đều dùng bge-m3 dense;
    - embedding: 3 model, cùng recursive-512/64;
    - mỗi cấu hình dùng một collection tạm `exp_<config>`, xóa sau khi chạy.

- [ ] **Step 1: Viết test hỏng**: `recall_at_k(["a","b","c"], {"c"}, 2) == 0.0`; `recall_at_k(["a","b","c"], {"c"}, 3) == 1.0`; `mrr(["a","b","c"], {"b"}) == 0.5`; `dedupe_docs(["a","a","b"]) == ["a","b"]`.
- [ ] **Step 2:** Chạy test. Kỳ vọng FAIL.
- [ ] **Step 3:** Cài đặt metrics và 3 script. Có cờ `--limit N` để chạy thử trên mẫu nhỏ.
- [ ] **Step 4:** Chạy test, kỳ vọng PASS. Chạy cả 3 script thật và kiểm tra đã sinh 2 bảng `.md`.
- [ ] **Step 5:** Commit `feat(eval): retrieval gold set and chunking/embedding experiments`.
