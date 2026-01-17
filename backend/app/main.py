import os
import re
import sqlite3
from contextlib import contextmanager
from typing import Any, Dict, Iterator, List, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from . import schemas

app = FastAPI(title="Smart Task Tracker API", version="0.1.0")

# If you set SQLITE_PATH in docker-compose, it will use that.
# Otherwise it will write a file in the current working directory.
SQLITE_PATH = os.getenv("SQLITE_PATH", "smart_task_tracker.db")

CORS_ORIGINS = os.getenv("CORS_ORIGINS", "http://localhost:3000")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in CORS_ORIGINS.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/healthz")
def healthz():
    return {"ok": True}


# -----------------------------
# SQLite helpers
# -----------------------------
def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(SQLITE_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


@contextmanager
def db() -> Iterator[sqlite3.Connection]:
    conn = _connect()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with db() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS projects (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              name TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS tasks (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              title TEXT NOT NULL,
              description TEXT,
              status TEXT NOT NULL,
              priority TEXT NOT NULL,
              project_id INTEGER NOT NULL,
              FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE
            )
            """
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_tasks_project_status ON tasks(project_id, status)"
        )


@app.on_event("startup")
def _startup() -> None:
    init_db()


def _row_to_project(row: sqlite3.Row) -> schemas.ProjectRead:
    return schemas.ProjectRead(id=int(row["id"]), name=str(row["name"]))


def _row_to_task(row: sqlite3.Row) -> schemas.TaskRead:
    return schemas.TaskRead(
        id=int(row["id"]),
        title=str(row["title"]),
        description=row["description"],
        status=row["status"],
        priority=row["priority"],
        project_id=int(row["project_id"]),
    )


def _ensure_project_exists(conn: sqlite3.Connection, project_id: int) -> None:
    row = conn.execute("SELECT id FROM projects WHERE id = ?", (project_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Project not found")


# -----------------------------
# Required API: Projects
# -----------------------------
@app.get("/api/projects", response_model=List[schemas.ProjectRead])
def list_projects():
    with db() as conn:
        rows = conn.execute("SELECT id, name FROM projects ORDER BY id ASC").fetchall()
        return [_row_to_project(r) for r in rows]


@app.post("/api/projects", response_model=schemas.ProjectRead)
def create_project(body: schemas.ProjectCreate):
    name = body.name.strip()
    with db() as conn:
        cur = conn.execute("INSERT INTO projects(name) VALUES (?)", (name,))
        pid = int(cur.lastrowid)
        row = conn.execute("SELECT id, name FROM projects WHERE id = ?", (pid,)).fetchone()
        return _row_to_project(row)


# -----------------------------
# Required API: Tasks under Projects
# -----------------------------
@app.get("/api/projects/{project_id}/tasks", response_model=List[schemas.TaskRead])
def list_tasks(
    project_id: int,
    status: Optional[schemas.Status] = Query(None),
):
    with db() as conn:
        _ensure_project_exists(conn, project_id)

        if status is None:
            rows = conn.execute(
                """
                SELECT id, title, description, status, priority, project_id
                FROM tasks
                WHERE project_id = ?
                ORDER BY id ASC
                """,
                (project_id,),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT id, title, description, status, priority, project_id
                FROM tasks
                WHERE project_id = ? AND status = ?
                ORDER BY id ASC
                """,
                (project_id, status),
            ).fetchall()

        return [_row_to_task(r) for r in rows]


@app.post("/api/projects/{project_id}/tasks", response_model=schemas.TaskRead)
def create_task(project_id: int, body: schemas.TaskCreate):
    title = body.title.strip()

    with db() as conn:
        _ensure_project_exists(conn, project_id)

        cur = conn.execute(
            """
            INSERT INTO tasks(title, description, status, priority, project_id)
            VALUES (?, ?, ?, ?, ?)
            """,
            (title, body.description, body.status, body.priority, project_id),
        )
        task_id = int(cur.lastrowid)
        row = conn.execute(
            """
            SELECT id, title, description, status, priority, project_id
            FROM tasks
            WHERE id = ?
            """,
            (task_id,),
        ).fetchone()
        return _row_to_task(row)


# -----------------------------
# Required API: PATCH Task
# -----------------------------
@app.patch("/api/tasks/{task_id}", response_model=schemas.TaskRead)
def update_task(task_id: int, body: schemas.TaskUpdate):
    updates: Dict[str, Any] = body.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(status_code=400, detail="No fields to update")

    allowed = {"title", "description", "status", "priority"}
    unknown = set(updates.keys()) - allowed
    if unknown:
        raise HTTPException(status_code=400, detail=f"Unknown fields: {sorted(unknown)}")

    if "title" in updates and updates["title"] is not None:
        updates["title"] = str(updates["title"]).strip()

    set_clause = ", ".join([f"{k} = ?" for k in updates.keys()])
    params = list(updates.values()) + [task_id]

    with db() as conn:
        exists = conn.execute("SELECT id FROM tasks WHERE id = ?", (task_id,)).fetchone()
        if exists is None:
            raise HTTPException(status_code=404, detail="Task not found")

        conn.execute(f"UPDATE tasks SET {set_clause} WHERE id = ?", params)

        row = conn.execute(
            """
            SELECT id, title, description, status, priority, project_id
            FROM tasks
            WHERE id = ?
            """,
            (task_id,),
        ).fetchone()
        return _row_to_task(row)


# -----------------------------
# Required API: Fake AI Intake
# -----------------------------
@app.post("/api/ai/intake", response_model=schemas.AIIntakeResponse)
def ai_intake(body: schemas.AIIntakeRequest):
    text = body.input.strip()
    lowered = text.lower()

    # Deterministic priority rules (must return: Low/Med/High)
    if any(k in lowered for k in ["urgent", "asap", "immediately", "today", "now"]):
        priority: schemas.Priority = "High"
    elif any(k in lowered for k in ["tomorrow", "this week", "soon"]):
        priority = "Med"
    else:
        priority = "Low"

    # Deterministic title: first line/sentence-ish (<= 120 chars)
    first = re.split(r"[\n\r\.\!\?]", text, maxsplit=1)[0].strip()
    first = re.sub(r"\s+", " ", first)
    title = first[:120] if first else "New task"

    return schemas.AIIntakeResponse(title=title, priority=priority)
