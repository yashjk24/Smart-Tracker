"use client";

import React, { useEffect, useMemo, useState } from "react";

type Priority = "Low" | "Med" | "High";
type Status = "Todo" | "In-Progress" | "Done";

type ProjectRead = { id: number; name: string };
type TaskRead = {
  id: number;
  title: string;
  description?: string | null;
  status: Status;
  priority: Priority;
  project_id: number;
};

function apiBase(): string {
  const base = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000";
  return base.replace(/\/+$/, "");
}

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${apiBase()}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });

  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      const data = await res.json();
      detail = data?.detail ? String(data.detail) : JSON.stringify(data);
    } catch {
      // ignore
    }
    throw new Error(detail);
  }

  return res.json() as Promise<T>;
}

export default function Page() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [projects, setProjects] = useState<ProjectRead[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);

  const [statusFilter, setStatusFilter] = useState<"All" | Status>("All");
  const [tasks, setTasks] = useState<TaskRead[]>([]);

  // Create form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<Priority>("Med");

  // Smart intake state
  const [intakeText, setIntakeText] = useState("");
  const [intakeResult, setIntakeResult] = useState<{ title: string; priority: Priority } | null>(null);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || null,
    [projects, selectedProjectId]
  );

  async function loadProjectsEnsureDefault() {
    const ps = await http<ProjectRead[]>("/api/projects");
    if (ps.length > 0) {
      setProjects(ps);
      setSelectedProjectId((prev) => prev ?? ps[0].id);
      return;
    }
    // Auto-create default project for convenience
    const created = await http<ProjectRead>("/api/projects", {
      method: "POST",
      body: JSON.stringify({ name: "Default Project" }),
    });
    setProjects([created]);
    setSelectedProjectId(created.id);
  }

  async function loadTasks(projectId: number, filter: "All" | Status) {
    const qs = filter === "All" ? "" : `?status=${encodeURIComponent(filter)}`;
    const ts = await http<TaskRead[]>(`/api/projects/${projectId}/tasks${qs}`);
    setTasks(ts);
  }

  async function refresh() {
    setError(null);
    setLoading(true);
    try {
      await loadProjectsEnsureDefault();
    } catch (e: any) {
      setError(e?.message || "Failed to load projects");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedProjectId) return;
    setError(null);
    loadTasks(selectedProjectId, statusFilter).catch((e: any) => setError(e?.message || "Failed to load tasks"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProjectId, statusFilter]);

  async function onCreateTask(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProjectId) return;

    setBusy("create-task");
    setError(null);
    try {
      await http<TaskRead>(`/api/projects/${selectedProjectId}/tasks`, {
        method: "POST",
        body: JSON.stringify({
          title,
          description: description.trim() ? description : null,
          priority,
          status: "Todo",
        }),
      });

      setTitle("");
      setDescription("");
      setPriority("Med");
      setIntakeResult(null);
      setIntakeText("");

      await loadTasks(selectedProjectId, statusFilter);
    } catch (e: any) {
      setError(e?.message || "Failed to create task");
    } finally {
      setBusy(null);
    }
  }

  async function onSmartIntake() {
    if (!intakeText.trim()) return;

    setBusy("intake");
    setError(null);
    try {
      const result = await http<{ title: string; priority: Priority }>("/api/ai/intake", {
        method: "POST",
        body: JSON.stringify({ input: intakeText }),
      });
      setIntakeResult(result);
      // Prefill create form
      setTitle(result.title);
      setPriority(result.priority);
    } catch (e: any) {
      setError(e?.message || "Smart Intake failed");
    } finally {
      setBusy(null);
    }
  }

  async function patchTask(taskId: number, patch: Partial<{ status: Status; priority: Priority }>) {
    if (!selectedProjectId) return;

    setBusy(`patch-${taskId}`);
    setError(null);
    try {
      await http<TaskRead>(`/api/tasks/${taskId}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      await loadTasks(selectedProjectId, statusFilter);
    } catch (e: any) {
      setError(e?.message || "Failed to update task");
    } finally {
      setBusy(null);
    }
  }

  async function createProject(name: string) {
    setBusy("create-project");
    setError(null);
    try {
      const created = await http<ProjectRead>("/api/projects", {
        method: "POST",
        body: JSON.stringify({ name }),
      });
      const next = [...projects, created];
      setProjects(next);
      setSelectedProjectId(created.id);
    } catch (e: any) {
      setError(e?.message || "Failed to create project");
    } finally {
      setBusy(null);
    }
  }

  const [newProjectName, setNewProjectName] = useState("");

  return (
    <div style={{ display: "grid", gap: 16, maxWidth: 980 }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 12, opacity: 0.7 }}>API Base</div>
          <code style={{ fontSize: 12 }}>{apiBase()}</code>
        </div>

        <div style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center" }}>
          <button onClick={refresh} disabled={!!busy}>
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: 12, border: "1px solid #e11d48", borderRadius: 8 }}>
          <strong style={{ color: "#e11d48" }}>Error:</strong> {error}
        </div>
      )}

      {/* Projects + filter */}
      <section style={{ display: "grid", gap: 12, padding: 12, border: "1px solid #ddd", borderRadius: 8 }}>
        <div style={{ display: "flex", gap: 12, alignItems: "end", flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 12, opacity: 0.7 }}>Project</div>
            <select
              value={selectedProjectId ?? ""}
              onChange={(e) => setSelectedProjectId(Number(e.target.value))}
              disabled={loading || projects.length === 0 || !!busy}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (#{p.id})
                </option>
              ))}
            </select>
          </div>

          <div>
            <div style={{ fontSize: 12, opacity: 0.7 }}>Status filter</div>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)} disabled={!!busy}>
              <option value="All">All</option>
              <option value="Todo">Todo</option>
              <option value="In-Progress">In-Progress</option>
              <option value="Done">Done</option>
            </select>
          </div>

          <div style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "end", flexWrap: "wrap" }}>
            <div>
              <div style={{ fontSize: 12, opacity: 0.7 }}>New project</div>
              <input
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                placeholder="e.g., Work"
                style={{ width: 220 }}
                disabled={!!busy}
              />
            </div>
            <button
              onClick={() => {
                const name = newProjectName.trim();
                if (!name) return;
                setNewProjectName("");
                createProject(name);
              }}
              disabled={!!busy || !newProjectName.trim()}
            >
              Create Project
            </button>
          </div>
        </div>

        <div style={{ fontSize: 12, opacity: 0.75 }}>
          Selected: <strong>{selectedProject ? `${selectedProject.name} (#${selectedProject.id})` : "—"}</strong>
        </div>
      </section>

      {/* Smart Intake */}
      <section style={{ display: "grid", gap: 12, padding: 12, border: "1px solid #ddd", borderRadius: 8 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>Smart Intake (Fake AI)</h2>

        <textarea
          value={intakeText}
          onChange={(e) => setIntakeText(e.target.value)}
          placeholder='Paste something like: "urgent: submit assignment today"'
          rows={3}
          style={{ width: "100%" }}
          disabled={!!busy}
        />

        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button onClick={onSmartIntake} disabled={!!busy || !intakeText.trim()}>
            {busy === "intake" ? "Thinking..." : "Suggest title + priority"}
          </button>

          {intakeResult && (
            <div style={{ fontSize: 13 }}>
              Suggested: <strong>{intakeResult.title}</strong> • Priority: <strong>{intakeResult.priority}</strong>
            </div>
          )}
        </div>

        <div style={{ fontSize: 12, opacity: 0.75 }}>
          Tip: Clicking Suggest will prefill the Create Task form below.
        </div>
      </section>

      {/* Create Task */}
      <section style={{ display: "grid", gap: 12, padding: 12, border: "1px solid #ddd", borderRadius: 8 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>Create Task</h2>

        <form onSubmit={onCreateTask} style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "grid", gap: 6 }}>
            <label style={{ fontSize: 12, opacity: 0.7 }}>Title *</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Task title"
              style={{ width: "100%" }}
              disabled={!!busy || !selectedProjectId}
            />
          </div>

          <div style={{ display: "grid", gap: 6 }}>
            <label style={{ fontSize: 12, opacity: 0.7 }}>Description (optional)</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short details (optional)"
              style={{ width: "100%" }}
              disabled={!!busy || !selectedProjectId}
            />
          </div>

          <div style={{ display: "flex", gap: 12, alignItems: "end", flexWrap: "wrap" }}>
            <div>
              <div style={{ fontSize: 12, opacity: 0.7 }}>Priority</div>
              <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)} disabled={!!busy}>
                <option value="Low">Low</option>
                <option value="Med">Med</option>
                <option value="High">High</option>
              </select>
            </div>

            <button type="submit" disabled={!!busy || !selectedProjectId || !title.trim()}>
              {busy === "create-task" ? "Creating..." : "Create Task"}
            </button>

            <div style={{ fontSize: 12, opacity: 0.75 }}>
              New tasks are created with status <strong>Todo</strong>.
            </div>
          </div>
        </form>
      </section>

      {/* Task list */}
      <section style={{ display: "grid", gap: 12, padding: 12, border: "1px solid #ddd", borderRadius: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>Tasks</h2>
          <div style={{ fontSize: 12, opacity: 0.75 }}>
            Showing <strong>{tasks.length}</strong> task(s)
            {statusFilter !== "All" ? (
              <>
                {" "}
                with status <strong>{statusFilter}</strong>
              </>
            ) : null}
          </div>
        </div>

        {loading ? (
          <div>Loading…</div>
        ) : tasks.length === 0 ? (
          <div style={{ opacity: 0.75 }}>No tasks yet.</div>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            {tasks.map((t) => (
              <div
                key={t.id}
                style={{
                  padding: 12,
                  border: "1px solid #eee",
                  borderRadius: 10,
                  display: "grid",
                  gap: 8,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <div style={{ display: "grid", gap: 4 }}>
                    <div style={{ fontWeight: 700 }}>
                      #{t.id} — {t.title}
                    </div>
                    {t.description ? (
                      <div style={{ fontSize: 13, opacity: 0.85 }}>{t.description}</div>
                    ) : (
                      <div style={{ fontSize: 13, opacity: 0.6 }}>No description</div>
                    )}
                  </div>
                  <div style={{ fontSize: 12, opacity: 0.75, whiteSpace: "nowrap" }}>
                    Project #{t.project_id}
                  </div>
                </div>

                <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                  <div>
                    <div style={{ fontSize: 12, opacity: 0.7 }}>Status</div>
                    <select
                      value={t.status}
                      onChange={(e) => patchTask(t.id, { status: e.target.value as Status })}
                      disabled={busy === `patch-${t.id}` || !!busy}
                    >
                      <option value="Todo">Todo</option>
                      <option value="In-Progress">In-Progress</option>
                      <option value="Done">Done</option>
                    </select>
                  </div>

                  <div>
                    <div style={{ fontSize: 12, opacity: 0.7 }}>Priority</div>
                    <select
                      value={t.priority}
                      onChange={(e) => patchTask(t.id, { priority: e.target.value as Priority })}
                      disabled={busy === `patch-${t.id}` || !!busy}
                    >
                      <option value="Low">Low</option>
                      <option value="Med">Med</option>
                      <option value="High">High</option>
                    </select>
                  </div>

                  {busy === `patch-${t.id}` ? <span style={{ fontSize: 12 }}>Updating…</span> : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
