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

# 🚀 Autonomous AI Startup Builder

An AI-powered platform that helps entrepreneurs transform startup ideas into launch-ready businesses through intelligent automation, market research, competitor analysis, MVP planning, and business strategy generation.

## 🌟 Overview

Building a startup requires extensive research, planning, technical decisions, and financial analysis.

**Autonomous AI Startup Builder** simplifies this journey by bringing essential startup-building tools together in one platform. Users can explore ideas, evaluate business feasibility, research competitors, design MVP architecture, and prepare investor-ready pitch decks.

## ✨ Key Features

- **AI-Powered Idea Generation:** Generate and expand startup ideas using AI.
- **Market Research:** Explore market opportunities and business trends.
- **Competitor Analysis:** Analyze competitors and identify market gaps.
- **Feasibility Analysis:** Evaluate startup ideas through structured feasibility reports.
- **MVP Architecture:** Generate technical architecture and MVP blueprints.
- **Pitch Deck Studio:** Prepare structured investor pitch decks.
- **Investor Feedback:** Organize and review investor feedback.
- **Vibe Coding Studio:** AI-assisted development workflow.
- **Launch Center:** Organize startup launch and deployment activities.
- **Dashboard:** Manage startup projects from a centralized interface.
- **Authentication & Billing:** Includes authentication and payment-related services.

## 🛠️ Tech Stack

| Technology | Purpose |
|---|---|
| React | Frontend user interface |
| TypeScript | Type-safe application development |
| Vite | Frontend development and build tooling |
| Python | Backend functionality |
| Node.js | Server-side runtime |
| Gemini API | AI-powered capabilities |
| SQLite | Database functionality |
| CSS | Styling and responsive UI |

## 🏗️ Project Structure

```text
autonomous-ai-startup-builder/
│
├── backend_python/       # Python backend
├── public/               # Static assets
├── server/
│   ├── agents/           # AI agent workflows
│   ├── services/         # Application services
│   └── db.ts             # Database functionality
│
├── shared/               # Shared types
├── src/
│   ├── components/       # React components
│   ├── assets/           # Images and assets
│   └── lib/              # Frontend utilities
│
├── tests/                # Test files
├── .env.example          # Environment configuration template
├── package.json
├── requirements.txt
└── README.md
```

## ⚙️ Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/Amiteshchoudhary/autonomous-ai-startup-builder.git
```

### 2. Navigate to the Project

```bash
cd autonomous-ai-startup-builder
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file using `.env.example` as a reference.

Add the required API keys and configuration values.

**Important:** Never upload your actual `.env` file or API secrets to GitHub.

### 5. Start the Application

```bash
npm run dev
```

Check `package.json` for the available scripts and additional backend startup instructions.

## 🔐 Environment Configuration

The project supports configuration for services such as:

- Gemini API
- Tavily API
- Database path
- Application URL
- Payment integrations

Add valid credentials only when the corresponding integrations are required.

## 🧪 Testing

The repository includes tests for backend functionality and application workflows.

```bash
npm test
```

Check `package.json` for the exact available test commands.

## 🎯 Project Goal

The goal is to reduce the complexity of early-stage startup development by combining AI-powered research, business planning, technical architecture, and launch preparation into a unified platform.

## 👨‍💻 Author

**Amitesh Choudhary**

GitHub: [@Amiteshchoudhary](https://github.com/Amiteshchoudhary)

## 📄 License

Add a license to this repository if you intend to distribute the project under specific open-source terms.
