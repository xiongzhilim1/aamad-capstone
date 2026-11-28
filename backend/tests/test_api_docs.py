"""SEC-011: the docs and schema routes are off unless API_DOCS_ENABLED=true."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.settings import get_settings

DOC_PATHS = ("/docs", "/redoc", "/openapi.json")


@pytest.fixture
def fresh_settings() -> Iterator[None]:
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


@pytest.mark.usefixtures("fresh_settings")
def test_docs_routes_return_404_when_disabled(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("API_DOCS_ENABLED", "false")
    app = create_app()
    client = TestClient(app)
    for path in DOC_PATHS:
        assert client.get(path).status_code == 404, path
    assert client.get("/healthz").status_code == 200
    assert "/healthz" in app.openapi()["paths"]  # export_openapi.py still works


def test_docs_disabled_by_default(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("API_DOCS_ENABLED", raising=False)
    field = type(get_settings()).model_fields["api_docs_enabled"]
    assert field.default is False


@pytest.mark.usefixtures("fresh_settings")
def test_docs_routes_served_when_enabled(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("API_DOCS_ENABLED", "true")
    client = TestClient(create_app())
    for path in DOC_PATHS:
        assert client.get(path).status_code == 200, path
