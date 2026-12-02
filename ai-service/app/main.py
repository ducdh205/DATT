from fastapi import FastAPI


def create_app() -> FastAPI:
    app = FastAPI(title="Homestay AI service", version="0.1.0")

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    from app.api.ingest import router as ingest_router

    app.include_router(ingest_router)
    return app


app = create_app()
