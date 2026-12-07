import asyncio
import json
import os
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Set

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from database import (
    create_project,
    delete_project,
    get_project_detail,
    init_db,
    list_projects,
    log_agent_event,
    save_version_state,
)
from graph import build_startup_graph

load_dotenv()
init_db()

app = FastAPI(
    title="Autonomous AI Startup Builder API (FastAPI + Parallel LangGraph)",
    version="2.0.0",
)

active_tasks: Dict[str, asyncio.Task] = {}
project_subscribers: Dict[str, Set[asyncio.Queue]] = {}


def _broadcast_sse(project_id: str, event_name: str, payload: Dict[str, Any]) -> None:
    queues = project_subscribers.get(project_id)
    if not queues:
        return
    frame = f"event: {event_name}\ndata: {json.dumps(payload)}\n\n"
    for q in list(queues):
        try:
            q.put_nowait(frame)
        except asyncio.QueueFull:
            pass


class CreateProjectRequest(BaseModel):
    title: Optional[str] = Field(default=None, max_length=120)
    rawIdea: str = Field(..., min_length=10, max_length=4000)
    targetIndustry: str = Field(default="AI & Software", max_length=80)
    targetAudience: str = Field(default="SMB & Mid-Market Teams", max_length=140)
    geographicMarket: str = Field(default="North America & Europe", max_length=100)
    businessModel: str = Field(default="B2B SaaS Subscription", max_length=100)
    budgetTier: str = Field(default="Pre-Seed ($50k-$150k)", max_length=80)
    preferredTechStack: str = Field(
        default="React, TypeScript, FastAPI, PostgreSQL", max_length=160
    )


@app.get("/api/health")
async def health():
    from graph import get_model_name

    return {
        "ok": True,
        "geminiConfigured": bool(os.getenv("GEMINI_API_KEY")),
        "geminiModel": get_model_name(),
        "sqliteConnected": True,
    }


@app.get("/api/projects")
async def get_projects():
    return {"projects": list_projects()}


@app.post("/api/projects", status_code=201)
async def post_project(req: CreateProjectRequest):
    return {
        "project": create_project(
            raw_idea=req.rawIdea,
            title=req.title,
            target_industry=req.targetIndustry,
            target_audience=req.targetAudience,
            geographic_market=req.geographicMarket,
            business_model=req.businessModel,
            budget_tier=req.budgetTier,
            preferred_tech_stack=req.preferredTechStack,
        )
    }


@app.get("/api/projects/{project_id}")
async def get_project(project_id: str):
    project = get_project_detail(project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Startup project not found.")
    return {"project": project, "isRunning": project_id in active_tasks}


@app.get("/api/projects/{project_id}/events")
async def stream_project_events(project_id: str, request: Request):
    project = get_project_detail(project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Startup project not found.")

    queue: asyncio.Queue = asyncio.Queue(maxsize=100)
    project_subscribers.setdefault(project_id, set()).add(queue)

    async def event_generator():
        try:
            initial = {
                "type": "snapshot",
                "project": project,
                "isRunning": project_id in active_tasks,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
            yield f"event: snapshot\ndata: {json.dumps(initial)}\n\n"
            while True:
                if await request.is_disconnected():
                    break
                try:
                    frame = await asyncio.wait_for(queue.get(), timeout=15.0)
                    yield frame
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"
        finally:
            subs = project_subscribers.get(project_id)
            if subs:
                subs.discard(queue)
                if not subs:
                    project_subscribers.pop(project_id, None)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.delete("/api/projects/{project_id}")
async def remove_project(project_id: str):
    task = active_tasks.pop(project_id, None)
    if task and not task.done():
        task.cancel()
    deleted = delete_project(project_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Startup project not found.")
    return {"deleted": True}


@app.post("/api/projects/{project_id}/cancel")
async def cancel_pipeline(project_id: str):
    task = active_tasks.pop(project_id, None)
    if task and not task.done():
        task.cancel()
        return {"cancelled": True}
    return {"cancelled": False}


@app.post("/api/projects/{project_id}/run-pipeline")
async def run_full_pipeline(project_id: str):
    project = get_project_detail(project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Startup project not found.")
    if project_id in active_tasks and not active_tasks[project_id].done():
        raise HTTPException(
            status_code=409,
            detail="An agent workflow is already running for this startup.",
        )

    compiled = build_startup_graph()
    started = time.monotonic()

    async def _execute():
        result = await compiled.ainvoke(
            {
                "project_id": project["id"],
                "version_number": project["currentVersion"],
                "startup_title": project["title"],
                "raw_idea": project["rawIdea"],
                "target_industry": project["targetIndustry"],
                "target_audience": project["targetAudience"],
                "geographic_market": project["geographicMarket"],
                "business_model": project["businessModel"],
                "budget_tier": project["budgetTier"],
                "preferred_tech_stack": project["preferredTechStack"],
            }
        )
        state_keys = [
            "idea_expansion",
            "market_research",
            "competitor_analysis",
            "feasibility_analysis",
            "mvp_architecture",
            "mvp_prototyping",
            "pitch_deck",
            "investor_feedback",
        ]
        snapshot = {k: result[k] for k in state_keys if k in result}
        save_version_state(project["id"], project["currentVersion"], snapshot)
        duration_ms = int((time.monotonic() - started) * 1000)
        log_agent_event(
            project["id"],
            project["currentVersion"],
            "investor_feedback",
            "completed",
            f"Full 8-agent parallel workflow finished in {duration_ms / 1000:.1f}s.",
            duration_ms,
        )
        return get_project_detail(project["id"])

    task = asyncio.create_task(_execute())
    active_tasks[project_id] = task
    try:
        updated = await task
        return {"project": updated}
    except asyncio.CancelledError:
        raise HTTPException(status_code=499, detail="Workflow cancelled by user.")
    finally:
        active_tasks.pop(project_id, None)
