# Backend container (SAD §5): FastAPI + CrewAI, Python 3.12, dependencies locked by uv.
# Deploy target: Railway, Singapore (deploy.md §2; config in backend/railway.json).
FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.13.7 /uv /usr/local/bin/uv
WORKDIR /srv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy
COPY pyproject.toml uv.lock .python-version ./
RUN uv sync --frozen --no-dev
COPY alembic.ini ./
COPY migrations ./migrations
COPY app ./app
# SEC-009: run as an unprivileged user. It owns only the trace-log directory (TRACE_LOG_DIR).
RUN useradd --create-home --uid 10001 app && mkdir -p /srv/logs && chown app:app /srv/logs
# The venv is first on PATH so `uvicorn` and `alembic` (pre-deploy command) run without uv.
ENV PATH="/srv/.venv/bin:$PATH" TRACE_LOG_DIR=/srv/logs
USER app
EXPOSE 8000
HEALTHCHECK CMD python -c "import os, urllib.request as u; u.urlopen('http://localhost:%s/healthz' % os.environ.get('PORT', '8000'))"
# The host may inject PORT (Railway does); local runs default to 8000.
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
