# Autonomous AI Startup Builder

**From Raw Ideas to Investor-Ready Startups** — a production SaaS multi-agent startup intelligence platform powered by Google Gemini, dependency-aware parallel LangGraph orchestration, real-time Google Search grounding, React + TypeScript, Tailwind CSS, FastAPI/Express APIs, and persistent SQLite storage.

---

## Dependency-Aware 8-Agent LangGraph Architecture

```text
Raw Startup Brief (8 Fields)
   └─▶ 01. Idea Expansion Agent
          ├─▶ 02. Market Research Agent      (Parallel Live Google Search)
          └─▶ 03. Competitor Analysis Agent  (Parallel Live Google Search)
                 └─▶ 04. Business Feasibility Agent
                        └─▶ 05. MVP Architecture Agent
                               └─▶ 06. MVP Blueprint Generator (13-Part Spec)
                                      └─▶ 07. Pitch Deck Generator (12 Slides)
                                             └─▶ 08. Investor Feedback Agent
```

### Performance & Reliability Engineering
- **Parallel LangGraph Fan-Out / Fan-In**: Market Research and Competitor Analysis execute concurrently as soon as Idea Expansion completes.
- **Real-Time SSE Streaming & Discovery Feed**: Live status (`Pending`, `Running`, `Completed`, `Failed`), elapsed timings, and discovery summaries stream over Server-Sent Events with keepalive heartbeats.
- **Timeouts, Retries & Fallback**: Strict per-call API timeouts (`45s`), bounded exponential backoff retries, and automatic fallback to `gemini-3.1-flash-lite` on transient `503`/`429` spikes.
- **Caching, Deduplication & Cancellation**: 15-minute TTL cache for live web search briefings, `409 Conflict` duplicate-run protection, and immediate `POST /api/projects/:id/cancel` server-side abort handling.

---

## Setup & Running

### Environment Variables (`.env.example`)
- `GEMINI_API_KEY` *(Required)* — Server-side Gemini API key (configured via Secrets).
- `GEMINI_MODEL` *(Optional)* — Defaults to `gemini-4-hydrogen`.
- `TAVILY_API_KEY` *(Optional)* — Supplements Google Search Grounding.
- `SQLITE_DB_PATH` *(Optional)* — Defaults to `./data/startup_builder.db`.

### Run Full-Stack Web App (Port 3000)
```bash
npm install
npm run dev
```

### Run Companion Python FastAPI Service (Optional, Port 8000)
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn backend_python.main:app --host 0.0.0.0 --port 8000 --reload
```
