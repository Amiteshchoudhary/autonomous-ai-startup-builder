import json
import os
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

DB_PATH = Path(os.getenv("SQLITE_DB_PATH", "./data/startup_builder.db")).resolve()
DB_PATH.parent.mkdir(parents=True, exist_ok=True)


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db() -> None:
    with get_connection() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS projects (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                raw_idea TEXT NOT NULL,
                target_industry TEXT NOT NULL DEFAULT 'AI & Software',
                target_audience TEXT NOT NULL DEFAULT 'SMB & Mid-Market Teams',
                geographic_market TEXT NOT NULL DEFAULT 'North America & Europe',
                business_model TEXT NOT NULL DEFAULT 'B2B SaaS Subscription',
                budget_tier TEXT NOT NULL DEFAULT 'Pre-Seed ($50k-$150k)',
                preferred_tech_stack TEXT NOT NULL DEFAULT 'React, TypeScript, FastAPI, PostgreSQL',
                current_version INTEGER NOT NULL DEFAULT 1,
                status TEXT NOT NULL DEFAULT 'initialized',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS project_versions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                project_id TEXT NOT NULL,
                version_number INTEGER NOT NULL,
                summary_note TEXT NOT NULL,
                feedback_applied TEXT,
                state_json TEXT NOT NULL DEFAULT '{}',
                created_at TEXT NOT NULL,
                FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
                UNIQUE(project_id, version_number)
            );

            CREATE TABLE IF NOT EXISTS agent_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                project_id TEXT NOT NULL,
                version_number INTEGER NOT NULL,
                agent_key TEXT NOT NULL,
                status TEXT NOT NULL,
                message TEXT NOT NULL,
                duration_ms INTEGER,
                created_at TEXT NOT NULL,
                FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
            );
            """
        )
        existing_cols = {
            r["name"] for r in conn.execute("PRAGMA table_info(projects)").fetchall()
        }
        migrations = {
            "target_audience": "ALTER TABLE projects ADD COLUMN target_audience TEXT NOT NULL DEFAULT 'SMB & Mid-Market Teams'",
            "geographic_market": "ALTER TABLE projects ADD COLUMN geographic_market TEXT NOT NULL DEFAULT 'North America & Europe'",
            "business_model": "ALTER TABLE projects ADD COLUMN business_model TEXT NOT NULL DEFAULT 'B2B SaaS Subscription'",
            "preferred_tech_stack": "ALTER TABLE projects ADD COLUMN preferred_tech_stack TEXT NOT NULL DEFAULT 'React, TypeScript, FastAPI, PostgreSQL'",
        }
        for col, ddl in migrations.items():
            if col not in existing_cols:
                conn.execute(ddl)


def create_project(
    raw_idea: str,
    title: Optional[str] = None,
    target_industry: str = "AI & Software",
    target_audience: str = "SMB & Mid-Market Teams",
    geographic_market: str = "North America & Europe",
    business_model: str = "B2B SaaS Subscription",
    budget_tier: str = "Pre-Seed ($50k-$150k)",
    preferred_tech_stack: str = "React, TypeScript, FastAPI, PostgreSQL",
) -> Dict[str, Any]:
    project_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    derived_title = (title or raw_idea.splitlines()[0][:64]).strip() or "Untitled Startup"

    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO projects (
                id, title, raw_idea, target_industry, target_audience, geographic_market,
                business_model, budget_tier, preferred_tech_stack, current_version, status, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'initialized', ?, ?)
            """,
            (
                project_id,
                derived_title,
                raw_idea.strip(),
                target_industry,
                target_audience,
                geographic_market,
                business_model,
                budget_tier,
                preferred_tech_stack,
                now,
                now,
            ),
        )
        conn.execute(
            """
            INSERT INTO project_versions (project_id, version_number, summary_note, feedback_applied, state_json, created_at)
            VALUES (?, 1, 'Initial startup concept', NULL, '{}', ?)
            """,
            (project_id, now),
        )
    return get_project_detail(project_id)  # type: ignore[return-value]


def get_project_detail(project_id: str) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not row:
            return None
        versions = conn.execute(
            "SELECT * FROM project_versions WHERE project_id = ? ORDER BY version_number DESC",
            (project_id,),
        ).fetchall()
        logs = conn.execute(
            "SELECT * FROM agent_logs WHERE project_id = ? ORDER BY id DESC LIMIT 120",
            (project_id,),
        ).fetchall()

    return {
        "id": row["id"],
        "title": row["title"],
        "rawIdea": row["raw_idea"],
        "targetIndustry": row["target_industry"],
        "targetAudience": row["target_audience"],
        "geographicMarket": row["geographic_market"],
        "businessModel": row["business_model"],
        "budgetTier": row["budget_tier"],
        "preferredTechStack": row["preferred_tech_stack"],
        "currentVersion": row["current_version"],
        "status": row["status"],
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
        "versions": [
            {
                "id": v["id"],
                "projectId": v["project_id"],
                "versionNumber": v["version_number"],
                "summaryNote": v["summary_note"],
                "feedbackApplied": v["feedback_applied"],
                "state": json.loads(v["state_json"] or "{}"),
                "createdAt": v["created_at"],
            }
            for v in versions
        ],
        "logs": [dict(l) for l in logs],
    }


def list_projects() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute("SELECT * FROM projects ORDER BY updated_at DESC").fetchall()
        return [dict(r) for r in rows]


PIPELINE_AGENT_KEYS = [
    "idea_expansion",
    "market_research",
    "competitor_analysis",
    "feasibility_analysis",
    "mvp_architecture",
    "mvp_prototyping",
    "pitch_deck",
    "investor_feedback",
]


def save_version_state(project_id: str, version_number: int, partial_state: Dict[str, Any]) -> None:
    now = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        existing = conn.execute(
            "SELECT state_json FROM project_versions WHERE project_id = ? AND version_number = ?",
            (project_id, version_number),
        ).fetchone()
        merged = json.loads(existing["state_json"]) if existing and existing["state_json"] else {}
        merged.update(partial_state)

        completed_count = sum(1 for key in PIPELINE_AGENT_KEYS if merged.get(key))
        status = (
            "investor_ready"
            if completed_count == len(PIPELINE_AGENT_KEYS)
            else "in_progress"
            if completed_count > 0
            else "initialized"
        )

        conn.execute(
            "UPDATE project_versions SET state_json = ? WHERE project_id = ? AND version_number = ?",
            (json.dumps(merged), project_id, version_number),
        )
        startup_name = merged.get("idea_expansion", {}).get("startupName")
        if startup_name:
            conn.execute(
                "UPDATE projects SET title = ?, status = ?, updated_at = ? WHERE id = ?",
                (startup_name, status, now, project_id),
            )
        else:
            conn.execute(
                "UPDATE projects SET status = ?, updated_at = ? WHERE id = ?",
                (status, now, project_id),
            )


def delete_project(project_id: str) -> bool:
    with get_connection() as conn:
        cursor = conn.execute("DELETE FROM projects WHERE id = ?", (project_id,))
        return cursor.rowcount > 0


def log_agent_event(
    project_id: str,
    version_number: int,
    agent_key: str,
    status: str,
    message: str,
    duration_ms: Optional[int] = None,
) -> int:
    now = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        cursor = conn.execute(
            """
            INSERT INTO agent_logs (project_id, version_number, agent_key, status, message, duration_ms, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (project_id, version_number, agent_key, status, message, duration_ms, now),
        )
        return int(cursor.lastrowid or 0)


def update_agent_log(
    log_id: int,
    status: str,
    message: str,
    duration_ms: Optional[int] = None,
) -> None:
    now = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        conn.execute(
            """
            UPDATE agent_logs
            SET status = ?, message = ?, duration_ms = ?, created_at = ?
            WHERE id = ?
            """,
            (status, message, duration_ms, now, log_id),
        )

