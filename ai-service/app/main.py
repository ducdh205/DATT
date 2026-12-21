"""FastAPI entry point: builds the models, retriever, cache and LangGraph agent once at startup (lifespan)."""

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI

log = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Build the heavy objects once: Qdrant client, embedder, reranker (warmed up), Redis checkpointer/store, graph."""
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

    s = get_settings()
    embedder = make_embedder(s.embed_model)  # type: ignore[arg-type]
    retriever = HybridRetriever(QdrantClient(url=s.qdrant_url), s.collection, embedder)
    reranker: Reranker
    if s.use_rerank:
        reranker = CrossEncoderReranker(s.rerank_model)
        reranker.rerank("khởi động", [RetrievedChunk(chunk_id="w#0", doc_id="w", text="khởi động", score=0.0)], top_n=1)  # load model now
    else:
        reranker = IdentityReranker()  # keep the hybrid search order, no model to load
    embedder.embed_query("khởi động")
    checkpointer, store = await asyncio.gather(make_checkpointer(s.redis_url), make_store(s.redis_url))  # independent Redis setups
    cache = RedisSemanticCache(s.redis_url, embedder)
    deps = GraphDeps(
        main_llm=get_chat_model("main"),
        fast_llm=get_chat_model("fast"),
        retriever=retriever,
        reranker=reranker,
        backend_url=s.backend_url,
        cache=cache,
    )
    app.state.graph = build_graph(deps, checkpointer, store)
    app.state.cache = cache
    app.state.embedder = embedder
    app.state.http = httpx.AsyncClient(base_url=s.backend_url, headers={"X-Service-Key": s.service_key}, timeout=10)
    log.info("ai-service ready")
    try:
        yield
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
