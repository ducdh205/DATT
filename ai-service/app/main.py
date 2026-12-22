"""Điểm khởi động của ai-service."""

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI

log = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Tạo các thành phần nặng (model, kết nối, graph) một lần khi khởi động và đóng lại khi tắt.

    Import đặt trong hàm vì các thư viện này nạp chậm: test không chạy lifespan thì không phải chờ.
    """
    import httpx
    from qdrant_client import QdrantClient

    from app.agent.graph import GraphDeps, build_graph
    from app.agent.persistence import close_persistence, make_checkpointer, make_store
    from app.cache import RedisSemanticCache
    from app.config import get_settings
    from app.ingest.embeddings import make_embedder
    from app.llm import get_chat_model
    from app.rag.models import RetrievedChunk
    from app.rag.reranker import CrossEncoderReranker, IdentityReranker, Reranker
    from app.rag.retriever import HybridRetriever

    settings = get_settings()
    embedder = make_embedder(settings.embed_model)  # type: ignore[arg-type]
    reranker: Reranker = CrossEncoderReranker(settings.rerank_model) if settings.use_rerank else IdentityReranker()

    # Chạy thử một lần để model được nạp ngay bây giờ, người dùng đầu tiên không phải chờ.
    embedder.embed_query("khởi động")
    reranker.rerank("khởi động", [RetrievedChunk(chunk_id="w#0", doc_id="w", text="khởi động", score=0.0)], top_n=1)

    checkpointer, store = await asyncio.gather(make_checkpointer(settings.redis_url), make_store(settings.redis_url))
    cache = RedisSemanticCache(settings.redis_url, embedder)
    deps = GraphDeps(
        main_llm=get_chat_model("main"),
        fast_llm=get_chat_model("fast"),
        retriever=HybridRetriever(QdrantClient(url=settings.qdrant_url), settings.collection, embedder),
        reranker=reranker,
        backend_url=settings.backend_url,
        cache=cache,
    )
    app.state.graph = build_graph(deps, checkpointer, store)
    app.state.cache = cache
    app.state.embedder = embedder
    app.state.http = httpx.AsyncClient(base_url=settings.backend_url, headers={"X-Service-Key": settings.service_key}, timeout=10)
    log.info("ai-service ready")
    try:
        yield  # ai-service phục vụ ở đây, tới khi được yêu cầu tắt
    finally:
        await app.state.http.aclose()
        await close_persistence(checkpointer, store)


def create_app() -> FastAPI:
    app = FastAPI(title="Homestay AI service", version="0.1.0", lifespan=lifespan)

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    from app.api.chat import router as chat_router
    from app.api.feedback import router as feedback_router
    from app.api.ingest import router as ingest_router
    from app.metrics import router as metrics_router

    app.include_router(ingest_router)
    app.include_router(chat_router)
    app.include_router(feedback_router)
    app.include_router(metrics_router)
    return app


app = create_app()
