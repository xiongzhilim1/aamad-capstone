"""FastAPI entrypoint (SAD §4). Routes live in `app/api/routes`; the contract is `openapi.json`."""

import logging
import uuid
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.routing import APIRoute

from app import crypto
from app.api.errors import error_responses, install_error_handlers, internal_error
from app.api.routes import admin, circles, connections, discovery, events, journal, profile, session
from app.crews.runtime import validate_config
from app.settings import get_settings

log = logging.getLogger("app.api")

DESCRIPTION = """
REST over JSON for the Peers & Circles capstone (synthetic data only).

* **Auth**: `POST /session/demo-access`, then `POST /session/persona`. The server sets an
  HttpOnly cookie; the actor always comes from it, never from request input.
* **Errors**: every non-2xx response is `{"error": {code, message, fallback, trace_id}}`.
  Resources whose existence is private return `404`.
* **AI**: `POST /suggestions` and `POST /me/profile/draft` return HTTP 200 with
  `status: "fallback"` when the model path is unavailable. No streaming.
"""


def _operation_id(route: APIRoute) -> str:
    """Use the handler name so generated clients get readable method names."""
    return route.name


def _is_journal(request: Request) -> bool:
    """By the matched route's tag, so it also covers error responses and new journal routes."""
    return "journal" in getattr(request.scope.get("route"), "tags", ())


def create_app() -> FastAPI:
    settings = get_settings()
    crypto.validate_keys()  # CR-019: refuse to boot without a valid JOURNAL_KEYS
    validate_config()  # CR-008: refuse to boot if a tool is bound or the crew YAML is off-contract
    app = FastAPI(
        title="Peers & Circles API",
        version="0.2.0",
        description=DESCRIPTION,
        responses=error_responses(422),
        generate_unique_id_function=_operation_id,
        # SEC-011: no public docs or schema routes unless API_DOCS_ENABLED=true.
        docs_url="/docs" if settings.api_docs_enabled else None,
        redoc_url="/redoc" if settings.api_docs_enabled else None,
        openapi_url="/openapi.json" if settings.api_docs_enabled else None,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["content-type"],
    )

    @app.middleware("http")
    async def _trace(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        request.state.trace_id = uuid.uuid4().hex
        try:
            response = await call_next(request)
        except Exception as exc:
            if not _is_journal(request):
                raise
            # CR-026: an exception message or traceback can carry note text, so on journal
            # paths only its class and the trace id are logged, and it stops here (re-raising
            # would let the server log the traceback).
            log.error("journal path failed error=%s trace_id=%s",
                      type(exc).__name__, request.state.trace_id)  # fmt: skip
            response = internal_error(request)
        if _is_journal(request):
            response.headers["cache-control"] = "no-store"
        response.headers["x-trace-id"] = request.state.trace_id
        return response

    install_error_handlers(app)

    @app.get("/healthz", tags=["ops"], summary="Liveness check")
    def healthz() -> dict[str, str]:
        """Unauthenticated; used by the container host and CI (SAD §5)."""
        return {"status": "ok"}

    for module in (session, profile, discovery, connections, journal, circles, events, admin):
        app.include_router(module.router)
    return app


app = create_app()
