import os
import importlib
from fastapi.testclient import TestClient

def make_client(tmp_path):
    os.environ["SQLITE_PATH"] = str(tmp_path / "test.db")
    import app.main
    importlib.reload(app.main)
    return TestClient(app.main.app)

def test_happy_path_project_task_flow(tmp_path):
    os.environ["SQLITE_PATH"] = str(tmp_path / "test.db")

    import app.main
    importlib.reload(app.main)

    with TestClient(app.main.app) as client:
        # Create project
        r = client.post("/api/projects", json={"name": "Default Project"})
        assert r.status_code == 200
        project_id = r.json()["id"]

        # Create task
        r = client.post(
            f"/api/projects/{project_id}/tasks",
            json={"title": "Buy groceries", "priority": "High"},
        )
        assert r.status_code == 200
        task_id = r.json()["id"]
        assert r.json()["status"] == "Todo"

        # List tasks (filter)
        r = client.get(f"/api/projects/{project_id}/tasks?status=Todo")
        assert r.status_code == 200
        tasks = r.json()
        assert len(tasks) == 1
        assert tasks[0]["id"] == task_id

        # Patch task
        r = client.patch(f"/api/tasks/{task_id}", json={"status": "Done"})
        assert r.status_code == 200
        assert r.json()["status"] == "Done"



def test_error_path_nonexistent_project_tasks(tmp_path):
    os.environ["SQLITE_PATH"] = str(tmp_path / "test.db")

    import app.main
    importlib.reload(app.main)

    with TestClient(app.main.app) as client:
        r = client.get("/api/projects/999/tasks")
        assert r.status_code == 404
        assert r.json()["detail"] == "Project not found"

