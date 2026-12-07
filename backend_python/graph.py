import asyncio
import json
import os
import re
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, TypedDict

from google import genai
from google.genai import types
from langgraph.graph import END, START, StateGraph


class StartupBuilderState(TypedDict, total=False):
    project_id: str
    version_number: int
    startup_title: str
    raw_idea: str
    target_industry: str
    target_audience: str
    geographic_market: str
    business_model: str
    budget_tier: str
    preferred_tech_stack: str
    revision_feedback: Optional[str]
    idea_expansion: Dict[str, Any]
    market_research: Dict[str, Any]
    competitor_analysis: Dict[str, Any]
    feasibility_analysis: Dict[str, Any]
    mvp_architecture: Dict[str, Any]
    mvp_prototyping: Dict[str, Any]
    pitch_deck: Dict[str, Any]
    investor_feedback: Dict[str, Any]


def get_gemini_client() -> genai.Client:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or api_key == "MY_GEMINI_API_KEY":
        raise RuntimeError("GEMINI_API_KEY environment variable is not configured.")
    return genai.Client(api_key=api_key)


def get_model_name() -> str:
    raw = os.getenv("GEMINI_MODEL", "").strip()
    if raw.lower().startswith("models/"):
        raw = raw[7:]
    lower = raw.lower()
    if (
        not raw
        or lower == "gemini-pro"
        or lower.startswith("gemini-1.")
        or lower.startswith("gemini-2.0")
        or lower.startswith("gemini-2.5")
    ):
        return "gemini-4-hydrogen"
    return raw


def extract_json_text(raw_text: str) -> Dict[str, Any]:
    trimmed = (raw_text or "").strip()
    if not trimmed:
        return {}
    try:
        parsed = json.loads(trimmed)
        return parsed if isinstance(parsed, dict) else {}
    except json.JSONDecodeError:
        fenced = re.search(r"```(?:json)?\s*([\s\S]*?)```", trimmed, re.IGNORECASE)
        if fenced:
            try:
                parsed = json.loads(fenced.group(1).strip())
                return parsed if isinstance(parsed, dict) else {}
            except json.JSONDecodeError:
                pass
        start = trimmed.find("{")
        end = trimmed.rfind("}")
        if start != -1 and end > start:
            parsed = json.loads(trimmed[start : end + 1])
            return parsed if isinstance(parsed, dict) else {}
        raise


async def _call_gemini_json(
    system_instruction: str,
    prompt: str,
    timeout_s: float = 60.0,
) -> Dict[str, Any]:
    client = get_gemini_client()
    primary = get_model_name()
    fallback = "gemini-3.1-flash-lite" if primary != "gemini-3.1-flash-lite" else "gemini-4-hydrogen"

    last_exc: Optional[Exception] = None
    for attempt in range(3):
        model = fallback if attempt >= 1 else primary
        try:
            response = await asyncio.wait_for(
                asyncio.to_thread(
                    client.models.generate_content,
                    model=model,
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        system_instruction=system_instruction,
                        response_mime_type="application/json",
                    ),
                ),
                timeout=timeout_s,
            )
            return extract_json_text(response.text or "{}")
        except Exception as exc:
            last_exc = exc
            if attempt < 2:
                await asyncio.sleep(1.0 * (2**attempt))
    raise RuntimeError(f"Gemini API call failed: {last_exc}")


async def _call_grounded_search(query: str, timeout_s: float = 35.0) -> Dict[str, Any]:
    client = get_gemini_client()
    retrieved_at = datetime.now(timezone.utc).isoformat()
    try:
        response = await asyncio.wait_for(
            asyncio.to_thread(
                client.models.generate_content,
                model=get_model_name(),
                contents=query,
                config=types.GenerateContentConfig(
                    tools=[types.Tool(google_search=types.GoogleSearch())],
                ),
            ),
            timeout=timeout_s,
        )
        sources: List[Dict[str, str]] = []
        candidates = getattr(response, "candidates", None) or []
        if candidates:
            meta = getattr(candidates[0], "grounding_metadata", None)
            chunks = getattr(meta, "grounding_chunks", None) or []
            for c in chunks:
                web = getattr(c, "web", None)
                if web and getattr(web, "uri", None):
                    sources.append(
                        {
                            "title": web.title or web.uri,
                            "url": web.uri,
                            "retrievedAt": retrieved_at,
                            "provider": "google_search",
                        }
                    )
        return {
            "webSearchActive": len(sources) > 0,
            "provider": "Google Search Grounding" if sources else "AI Domain Analysis",
            "retrievedAt": retrieved_at,
            "text": response.text or "",
            "sources": sources,
        }
    except Exception as exc:
        return {
            "webSearchActive": False,
            "provider": "AI Domain Analysis (Live Search Unavailable)",
            "retrievedAt": retrieved_at,
            "limitationNotice": f"Live Google Search unavailable: {exc}",
            "text": "",
            "sources": [],
        }


def _brief(state: StartupBuilderState) -> str:
    return (
        f"Name: {state.get('startup_title')} | Idea: {state.get('raw_idea')} | "
        f"Industry: {state.get('target_industry')} | Audience: {state.get('target_audience')} | "
        f"Geography: {state.get('geographic_market')} | Model: {state.get('business_model')} | "
        f"Budget: {state.get('budget_tier')} | Stack: {state.get('preferred_tech_stack')}"
    )


async def idea_expansion_node(state: StartupBuilderState) -> StartupBuilderState:
    data = await _call_gemini_json(
        "You are Agent 01 (Idea Expansion Agent). Return structured startup concept JSON including USPs and improved concepts.",
        f"Expand startup brief: {_brief(state)}",
    )
    data["generatedAt"] = datetime.now(timezone.utc).isoformat()
    return {"idea_expansion": data}


async def market_research_node(state: StartupBuilderState) -> StartupBuilderState:
    grounded = await _call_grounded_search(
        f"Real-time 2025-2026 market demand, trends, size, and customer pain points for: {_brief(state)}"
    )
    data = await _call_gemini_json(
        "You are Agent 02 (Market Research Agent). Never fabricate URLs or stats; include publication dates when available.",
        f"Briefing:\n{grounded['text']}\nSources:\n{json.dumps(grounded['sources'])}",
    )
    data["retrievedAt"] = grounded["retrievedAt"]
    data["verifiedSources"] = grounded["sources"]
    data["searchAvailability"] = {
        "webSearchActive": grounded["webSearchActive"],
        "provider": grounded["provider"],
        "limitationNotice": grounded.get("limitationNotice"),
    }
    data["generatedAt"] = datetime.now(timezone.utc).isoformat()
    return {"market_research": data}


async def competitor_analysis_node(state: StartupBuilderState) -> StartupBuilderState:
    grounded = await _call_grounded_search(
        f"Real commercial competitors, pricing, positioning, strengths, and weaknesses for: {_brief(state)}"
    )
    data = await _call_gemini_json(
        "You are Agent 03 (Competitor Analysis Agent). Include only real discovered competitors.",
        f"Briefing:\n{grounded['text']}\nSources:\n{json.dumps(grounded['sources'])}",
    )
    data["retrievedAt"] = grounded["retrievedAt"]
    data["verifiedSources"] = grounded["sources"]
    data["searchAvailability"] = {
        "webSearchActive": grounded["webSearchActive"],
        "provider": grounded["provider"],
        "limitationNotice": grounded.get("limitationNotice"),
    }
    data["generatedAt"] = datetime.now(timezone.utc).isoformat()
    return {"competitor_analysis": data}


async def feasibility_analysis_node(state: StartupBuilderState) -> StartupBuilderState:
    data = await _call_gemini_json(
        "You are Agent 04 (Business Feasibility Agent). Separate sourced facts from AI estimates.",
        json.dumps(
            {
                "brief": _brief(state),
                "idea": state.get("idea_expansion"),
                "market": state.get("market_research"),
                "competitors": state.get("competitor_analysis"),
            }
        ),
    )
    data["generatedAt"] = datetime.now(timezone.utc).isoformat()
    return {"feasibility_analysis": data}


async def mvp_architecture_node(state: StartupBuilderState) -> StartupBuilderState:
    data = await _call_gemini_json(
        "You are Agent 05 (MVP Architecture Agent). Design system diagram, stack, DB schema, API specs, and implementation milestones.",
        json.dumps({"brief": _brief(state), "feasibility": state.get("feasibility_analysis")}),
    )
    data["generatedAt"] = datetime.now(timezone.utc).isoformat()
    return {"mvp_architecture": data}


async def mvp_blueprint_node(state: StartupBuilderState) -> StartupBuilderState:
    data = await _call_gemini_json(
        "You are Agent 06 (MVP Blueprint Generator). Return a complete 13-part MVP product, workflow, architecture, roadmap, testing, and deployment blueprint as JSON.",
        json.dumps({"brief": _brief(state), "architecture": state.get("mvp_architecture")}),
    )
    data["generatedAt"] = datetime.now(timezone.utc).isoformat()
    return {"mvp_prototyping": data}


async def pitch_deck_node(state: StartupBuilderState) -> StartupBuilderState:
    data = await _call_gemini_json(
        "You are Agent 07 (Pitch Deck Generator). Compile a 12-slide investor pitch deck as JSON.",
        json.dumps(
            {
                "idea": state.get("idea_expansion"),
                "feasibility": state.get("feasibility_analysis"),
                "blueprint": state.get("mvp_prototyping"),
            }
        ),
    )
    data["generatedAt"] = datetime.now(timezone.utc).isoformat()
    return {"pitch_deck": data}


async def investor_feedback_node(state: StartupBuilderState) -> StartupBuilderState:
    data = await _call_gemini_json(
        "You are Agent 08 (Investor Feedback Agent). Conduct candid VC due diligence evaluation.",
        json.dumps({"idea": state.get("idea_expansion"), "pitch_deck": state.get("pitch_deck")}),
    )
    data["generatedAt"] = datetime.now(timezone.utc).isoformat()
    return {"investor_feedback": data}


def build_startup_graph():
    """Dependency-aware parallel LangGraph DAG:
    Idea Expansion -> [Market Research || Competitor Analysis] -> Feasibility
    -> MVP Architecture -> MVP Blueprint -> Pitch Deck -> Investor Feedback
    """
    graph = StateGraph(StartupBuilderState)
    graph.add_node("idea_expansion", idea_expansion_node)
    graph.add_node("market_research", market_research_node)
    graph.add_node("competitor_analysis", competitor_analysis_node)
    graph.add_node("feasibility_analysis", feasibility_analysis_node)
    graph.add_node("mvp_architecture", mvp_architecture_node)
    graph.add_node("mvp_prototyping", mvp_blueprint_node)
    graph.add_node("pitch_deck", pitch_deck_node)
    graph.add_node("investor_feedback", investor_feedback_node)

    graph.add_edge(START, "idea_expansion")
    # Parallel fan-out for independent research agents
    graph.add_edge("idea_expansion", "market_research")
    graph.add_edge("idea_expansion", "competitor_analysis")
    # Fan-in join to Business Feasibility
    graph.add_edge(["market_research", "competitor_analysis"], "feasibility_analysis")
    graph.add_edge("feasibility_analysis", "mvp_architecture")
    graph.add_edge("mvp_architecture", "mvp_prototyping")
    graph.add_edge("mvp_prototyping", "pitch_deck")
    graph.add_edge("pitch_deck", "investor_feedback")
    graph.add_edge("investor_feedback", END)
    return graph.compile()
