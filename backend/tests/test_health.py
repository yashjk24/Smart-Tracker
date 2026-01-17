import os
import importlib
from fastapi.testclient import TestClient

def make_client(tmp_path):
    os.environ["SQLITE_PATH"] = str(tmp_path / "test.db")
    # Ensure we import after setting env var (SQLITE_PATH is read at import time)
    import app.main
    importlib.reload(app.main)
    return TestClient(app.main.app)

def test_healthz(tmp_path):
    os.environ["SQLITE_PATH"] = str(tmp_path / "test.db")

    import app.main
    importlib.reload(app.main)

    with TestClient(app.main.app) as client:
        r = client.get("/healthz")
        assert r.status_code == 200
        assert r.json()["ok"] is True
