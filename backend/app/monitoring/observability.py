import json
import logging
import os
import time
from uuid import uuid4

from fastapi import FastAPI, Request

from app.core.config import get_settings

logger = logging.getLogger("voicepilot.http")


def configure_monitoring(app: FastAPI) -> None:
    """Configures structured redacted logging plus optional LangSmith / OpenTelemetry hooks."""
    settings = get_settings()

    if not logging.getLogger().handlers:
        logging.basicConfig(level=logging.INFO, format="%(message)s")

    # Optional LangSmith tracing env wiring (never logs raw user audio).
    if settings.langsmith_tracing and settings.langsmith_api_key:
        os.environ.setdefault("LANGCHAIN_TRACING_V2", "true")
        os.environ.setdefault("LANGCHAIN_API_KEY", settings.langsmith_api_key)
        os.environ.setdefault("LANGCHAIN_PROJECT", "voicepilot-jobs-portal")

    # Optional OpenTelemetry hook (enabled only when collector endpoint + package exist).
    if settings.otel_exporter_otlp_endpoint:
        try:
            from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor

            FastAPIInstrumentor.instrument_app(app)
            logger.info(
                json.dumps(
                    {
                        "event": "otel_enabled",
                        "endpoint": settings.otel_exporter_otlp_endpoint,
                    }
                )
            )
        except Exception as exc:
            logger.warning(json.dumps({"event": "otel_skipped", "reason": str(exc)}))

    @app.middleware("http")
    async def request_context_middleware(request: Request, call_next):
        request_id = request.headers.get("X-Request-ID") or str(uuid4())
        start = time.perf_counter()
        response = await call_next(request)
        duration_ms = round((time.perf_counter() - start) * 1000, 2)

        response.headers["X-Request-ID"] = request_id
        # Security-hardened structured log: never logs cookies, tokens, audio, or bodies.
        if request.url.path != "/api/v1/healthz":
            logger.info(
                json.dumps(
                    {
                        "event": "http_request",
                        "request_id": request_id,
                        "method": request.method,
                        "path": request.url.path,
                        "status_code": response.status_code,
                        "duration_ms": duration_ms,
                    }
                )
            )
        return response
