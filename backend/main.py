"""
main.py — CareerPilot FastAPI Application

All endpoints return: { result, agent_trace }

Endpoints:
  POST /api/profile          — Parse resume PDF + GitHub analysis
  POST /api/scout            — Semantic job matching + scam detection + gap matrix
  GET  /api/gap              — Return current skill gap matrix
  POST /api/roadmap          — Generate week-by-week roadmap
  POST /api/micro-project    — Generate 48-hr weekend micro-project
  POST /api/interview        — Generate interview questions / evaluate answers
  POST /api/autonomous-scout — Run autonomous scout loop, build approval queue
  POST /api/approve          — Approve/reject a job application package (HITL)
  GET  /api/kanban           — Get Kanban board state
  GET  /api/demo-profile     — 1-click judge demo with pre-loaded profile
"""

from __future__ import annotations

import os
import time
import traceback
from typing import Any, Dict, List, Optional

import uvicorn
from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))

# ─────────────────────────────────────────────
#  App setup
# ─────────────────────────────────────────────

app = FastAPI(
    title="CareerPilot — Autonomous Career Agent",
    description="AI-powered career agent with RAG, scam detection, and autonomous application.",
    version="1.0.0",
)

ALLOWED_ORIGINS = [
    "http://localhost:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3000",
    "https://*.vercel.app",
    "https://careerpilot.vercel.app",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ─────────────────────────────────────────────
#  Shared imports (lazy to avoid startup crashes)
# ─────────────────────────────────────────────

def _safe_import():
    """Lazy import of agent modules."""
    import backend.memory as memory
    from backend.agents.profile_agent import run_profile_agent
    from backend.agents.scout_agent import run_scout_agent
    from backend.agents.roadmap_agent import run_roadmap_agent
    from backend.agents.interview_agent import run_interview_agent
    from backend.agents.application_agent import run_application_agent
    return memory, run_profile_agent, run_scout_agent, run_roadmap_agent, run_interview_agent, run_application_agent


def _error_trace(agent: str, tool: str, error: str, latency_ms: int = 0) -> List[Dict[str, Any]]:
    return [{
        "agent": agent,
        "tool": tool,
        "latency_ms": latency_ms,
        "input": "Request",
        "output": f"ERROR: {error}",
        "error": True,
    }]


# ─────────────────────────────────────────────
#  Pydantic models
# ─────────────────────────────────────────────

class ScoutRequest(BaseModel):
    github_username: Optional[str] = None
    force_refresh: bool = False


class RoadmapRequest(BaseModel):
    generate_micro: bool = True


class MicroProjectRequest(BaseModel):
    skill: Optional[str] = None


class InterviewRequest(BaseModel):
    mode: str = "technical"  # technical | hr | grill | evaluate
    job_id: Optional[str] = None
    answers: Optional[List[Dict[str, Any]]] = None


class ApproveRequest(BaseModel):
    item_id: str
    approved: bool


class KanbanMoveRequest(BaseModel):
    item_id: str
    to_column: str


# ─────────────────────────────────────────────
#  Demo profile (pre-loaded for judges)
# ─────────────────────────────────────────────

DEMO_PROFILE = {
    "name": "Alex Chen",
    "email": "alex.chen@university.edu",
    "phone": "+1-555-0101",
    "github_username": "torvalds",  # real GitHub for live repo fetch demo
    "linkedin": "linkedin.com/in/alexchen-demo",
    "skills": [
        "Python", "React", "TypeScript", "Node.js", "FastAPI",
        "SQL", "Git", "Docker", "REST APIs", "Machine Learning basics"
    ],
    "education": [{
        "degree": "B.S. Computer Science",
        "institution": "State University",
        "year": "2025",
        "gpa": "3.8",
    }],
    "experience": [{
        "title": "Software Engineering Intern",
        "company": "StartupXYZ",
        "duration": "May–Aug 2024",
        "bullets": [
            "Built REST APIs with FastAPI serving 50K daily requests",
            "Reduced database query latency by 40% using query optimization",
        ],
    }],
    "projects": [
        {
            "name": "CareerBot",
            "tech_stack": ["Python", "FastAPI", "React", "PostgreSQL"],
            "description": "AI-powered resume reviewer using GPT-4",
            "impact": "1,200+ users, 4.8★ rating",
        },
        {
            "name": "LiveStockDash",
            "tech_stack": ["Python", "Pandas", "Plotly", "Streamlit"],
            "description": "Real-time stock portfolio visualizer",
            "impact": "Won college hackathon",
        },
    ],
    "certifications": ["AWS Cloud Practitioner", "Google Associate Cloud Engineer"],
    "resume_text": "Alex Chen | CS Student | FastAPI, Python, React developer with internship experience.",
    "github_repos": [],
    "github_analysis": {},
}

DEMO_GAPS = [
    {"id": "gap_0", "skill": "PyTorch", "frequency": 4, "urgency": "High",
     "jobs_requiring": ["Machine Learning Intern @ Meta", "AI/LLM Research Intern @ Anthropic",
                        "NLP / Generative AI Intern @ Cohere", "Data Science Intern @ Spotify"]},
    {"id": "gap_1", "skill": "Kubernetes", "frequency": 3, "urgency": "High",
     "jobs_requiring": ["DevOps / SRE Intern @ GitHub", "Platform Engineering Intern @ Databricks",
                        "Cloud Infrastructure Intern @ AWS"]},
    {"id": "gap_2", "skill": "System Design", "frequency": 3, "urgency": "High",
     "jobs_requiring": ["Software Engineering Intern @ Google", "Backend Engineering Intern @ Stripe",
                        "Full-Stack Engineer Intern @ Notion"]},
    {"id": "gap_3", "skill": "Statistics / A-B Testing", "frequency": 2, "urgency": "Medium",
     "jobs_requiring": ["Data Science Intern @ Spotify", "Product Analytics Intern @ LinkedIn"]},
    {"id": "gap_4", "skill": "Spark / Big Data", "frequency": 2, "urgency": "Medium",
     "jobs_requiring": ["Data Engineering Intern @ Airbnb", "Platform Engineering Intern @ Databricks"]},
]


# ─────────────────────────────────────────────
#  Routes
# ─────────────────────────────────────────────

@app.get("/")
async def root():
    return {
        "app": "CareerPilot — Autonomous Career Agent",
        "version": "1.0.0",
        "status": "running",
        "endpoints": [
            "/api/demo-profile",
            "/api/profile",
            "/api/scout",
            "/api/gap",
            "/api/roadmap",
            "/api/micro-project",
            "/api/interview",
            "/api/autonomous-scout",
            "/api/approve",
            "/api/kanban",
            "/docs",
        ],
    }


@app.get("/health")
async def health():
    return {"status": "ok", "timestamp": time.time()}


# ── /api/demo-profile ────────────────────────────────────────────────────────

@app.get("/api/demo-profile")
async def demo_profile():
    """1-click judge demo — loads pre-built profile + runs scout + roadmap."""
    t0 = time.time()
    try:
        memory, _, run_scout_agent, run_roadmap_agent, _, _ = _safe_import()

        # Store demo profile
        memory.set_profile(DEMO_PROFILE)

        # Run scout
        matched_jobs, gaps, scout_trace = run_scout_agent(DEMO_PROFILE, top_k=10)
        memory.set_matched_jobs(matched_jobs)
        memory.set_gaps(gaps if gaps else DEMO_GAPS)

        # Run roadmap
        effective_gaps = gaps if gaps else DEMO_GAPS
        roadmap, micro_project, roadmap_trace = run_roadmap_agent(DEMO_PROFILE, effective_gaps, generate_micro=True)
        memory.set_roadmap(roadmap)
        memory.set_micro_project(micro_project)

        agent_trace = (
            [{"agent": "DemoLoader", "tool": "profile_loader", "latency_ms": 1, "input": "Demo request", "output": "Loaded Alex Chen profile"}]
            + scout_trace
            + roadmap_trace
        )

        return {
            "result": {
                "profile": DEMO_PROFILE,
                "matched_jobs": matched_jobs,
                "gaps": effective_gaps,
                "roadmap": roadmap,
                "micro_project": micro_project,
                "total_jobs": len(matched_jobs),
                "scam_jobs_detected": sum(1 for j in matched_jobs if j.get("trust_score", 100) < 30),
                "total_latency_ms": round((time.time() - t0) * 1000),
            },
            "agent_trace": agent_trace,
        }
    except Exception as exc:
        return {
            "result": {
                "profile": DEMO_PROFILE,
                "matched_jobs": [],
                "gaps": DEMO_GAPS,
                "roadmap": [],
                "micro_project": None,
                "note": "Demo profile loaded with fallback data",
            },
            "agent_trace": _error_trace("DemoLoader", "demo_runner", str(exc)),
        }


# ── /api/profile ─────────────────────────────────────────────────────────────

@app.post("/api/profile")
async def parse_profile(
    resume: Optional[UploadFile] = File(None),
    github_username: Optional[str] = Form(None),
    resume_text: Optional[str] = Form(None),
):
    """Parse a PDF resume and optionally enrich with live GitHub data."""
    t0 = time.time()
    try:
        memory, run_profile_agent, _, _, _, _ = _safe_import()

        pdf_bytes = None
        if resume:
            pdf_bytes = await resume.read()

        profile, trace = run_profile_agent(
            pdf_bytes=pdf_bytes,
            github_username=github_username,
            resume_text=resume_text,
        )
        memory.set_profile(profile)
        if profile.get("github_repos"):
            memory.set_github_repos(profile["github_repos"])

        return {
            "result": {
                "profile": profile,
                "total_latency_ms": round((time.time() - t0) * 1000),
            },
            "agent_trace": trace,
        }
    except Exception as exc:
        traceback.print_exc()
        return {
            "result": {"profile": DEMO_PROFILE, "fallback": True},
            "agent_trace": _error_trace("ProfileAgent", "run_profile_agent", str(exc)),
        }


# ── /api/scout ───────────────────────────────────────────────────────────────

@app.post("/api/scout")
async def scout_jobs(request: ScoutRequest):
    """Semantic job matching + scam detection + JD gap matrix."""
    t0 = time.time()
    try:
        memory, _, run_scout_agent, _, _, _ = _safe_import()
        profile = memory.get_profile()

        if not profile.get("name") and not request.force_refresh:
            profile = DEMO_PROFILE

        matched_jobs, gaps, trace = run_scout_agent(profile, top_k=10)
        memory.set_matched_jobs(matched_jobs)
        memory.set_gaps(gaps)

        return {
            "result": {
                "matched_jobs": matched_jobs,
                "gaps": gaps,
                "total_jobs": len(matched_jobs),
                "real_jobs": sum(1 for j in matched_jobs if j.get("trust_score", 100) >= 30),
                "scam_jobs_flagged": sum(1 for j in matched_jobs if j.get("trust_score", 100) < 30),
                "total_latency_ms": round((time.time() - t0) * 1000),
            },
            "agent_trace": trace,
        }
    except Exception as exc:
        traceback.print_exc()
        return {
            "result": {"matched_jobs": [], "gaps": DEMO_GAPS, "fallback": True},
            "agent_trace": _error_trace("ScoutAgent", "run_scout_agent", str(exc)),
        }


# ── /api/gap ─────────────────────────────────────────────────────────────────

@app.get("/api/gap")
async def get_gaps():
    """Return the current JD skill gap matrix."""
    try:
        memory = _safe_import()[0]
        gaps = memory.get_gaps()
        return {
            "result": {
                "gaps": gaps if gaps else DEMO_GAPS,
                "total_gaps": len(gaps) if gaps else len(DEMO_GAPS),
            },
            "agent_trace": [{
                "agent": "ScoutAgent",
                "tool": "gap_matrix_reader",
                "latency_ms": 1,
                "input": "GET /api/gap",
                "output": f"Returned {len(gaps)} gap items",
            }],
        }
    except Exception as exc:
        return {
            "result": {"gaps": DEMO_GAPS},
            "agent_trace": _error_trace("ScoutAgent", "gap_matrix_reader", str(exc)),
        }


# ── /api/roadmap ─────────────────────────────────────────────────────────────

@app.post("/api/roadmap")
async def generate_roadmap(request: RoadmapRequest):
    """Generate a week-by-week RAG-grounded learning roadmap."""
    t0 = time.time()
    try:
        memory, _, _, run_roadmap_agent, _, _ = _safe_import()
        profile = memory.get_profile()
        gaps = memory.get_gaps()

        if not profile.get("name"):
            profile = DEMO_PROFILE
        if not gaps:
            gaps = DEMO_GAPS

        roadmap, micro_project, trace = run_roadmap_agent(
            profile, gaps, generate_micro=request.generate_micro
        )
        memory.set_roadmap(roadmap)
        if micro_project:
            memory.set_micro_project(micro_project)

        return {
            "result": {
                "roadmap": roadmap,
                "micro_project": micro_project,
                "weeks": len(roadmap),
                "total_latency_ms": round((time.time() - t0) * 1000),
            },
            "agent_trace": trace,
        }
    except Exception as exc:
        traceback.print_exc()
        return {
            "result": {"roadmap": [], "micro_project": None, "fallback": True},
            "agent_trace": _error_trace("RoadmapAgent", "run_roadmap_agent", str(exc)),
        }


# ── /api/micro-project ───────────────────────────────────────────────────────

@app.post("/api/micro-project")
async def micro_project(request: MicroProjectRequest):
    """Generate a 48-hour weekend micro-project idea."""
    t0 = time.time()
    try:
        memory, _, _, run_roadmap_agent, _, _ = _safe_import()
        from backend.agents.roadmap_agent import generate_micro_project

        profile = memory.get_profile()
        gaps = memory.get_gaps()

        if not profile.get("name"):
            profile = DEMO_PROFILE
        if not gaps:
            gaps = DEMO_GAPS

        skill = request.skill or (gaps[0]["skill"] if gaps else "Python")
        t1 = time.time()
        project = generate_micro_project(skill, profile)
        memory.set_micro_project(project)

        trace = [{
            "agent": "RoadmapAgent",
            "tool": "gemini_micro_project_generator",
            "latency_ms": round((time.time() - t1) * 1000),
            "input": f"Top skill: {skill}",
            "output": f"Generated: '{project.get('title', 'N/A')}'",
        }]

        return {
            "result": {
                "micro_project": project,
                "skill": skill,
                "total_latency_ms": round((time.time() - t0) * 1000),
            },
            "agent_trace": trace,
        }
    except Exception as exc:
        traceback.print_exc()
        return {
            "result": {"micro_project": None, "fallback": True},
            "agent_trace": _error_trace("RoadmapAgent", "micro_project_generator", str(exc)),
        }


# ── /api/interview ────────────────────────────────────────────────────────────

@app.post("/api/interview")
async def interview(request: InterviewRequest):
    """Generate interview questions or evaluate answers (STAR + accuracy + clarity)."""
    t0 = time.time()
    try:
        memory, _, _, _, run_interview_agent, _ = _safe_import()
        profile = memory.get_profile()
        matched_jobs = memory.get_matched_jobs()

        if not profile.get("name"):
            profile = DEMO_PROFILE

        # Find job context
        job = None
        if request.job_id and matched_jobs:
            job = next((j for j in matched_jobs if j["id"] == request.job_id), None)

        result, trace = run_interview_agent(
            mode=request.mode,
            profile=profile,
            job=job,
            answers=request.answers,
        )

        # Persist session to history
        if request.mode == "evaluate":
            memory.add_interview_session(result)

        return {
            "result": {
                **result,
                "total_latency_ms": round((time.time() - t0) * 1000),
            },
            "agent_trace": trace,
        }
    except Exception as exc:
        traceback.print_exc()
        return {
            "result": {"mode": request.mode, "questions": [], "fallback": True},
            "agent_trace": _error_trace("InterviewAgent", "run_interview_agent", str(exc)),
        }


# ── /api/autonomous-scout ─────────────────────────────────────────────────────

@app.post("/api/autonomous-scout")
async def autonomous_scout():
    """Run the autonomous scout loop — builds application packages + queues for HITL approval."""
    t0 = time.time()
    try:
        memory, _, _, _, _, run_application_agent = _safe_import()
        profile = memory.get_profile()
        existing_jobs = [j["job_id"] for j in memory.get_approval_queue()]

        if not profile.get("name"):
            profile = DEMO_PROFILE

        result, trace = run_application_agent(
            action="scout",
            profile=profile,
            existing_job_ids=existing_jobs,
        )

        return {
            "result": {
                **result,
                "total_latency_ms": round((time.time() - t0) * 1000),
            },
            "agent_trace": trace,
        }
    except Exception as exc:
        traceback.print_exc()
        return {
            "result": {"action": "scout", "new_items": 0, "approval_queue": [], "kanban": {}},
            "agent_trace": _error_trace("ApplicationAgent", "autonomous_scout", str(exc)),
        }


# ── /api/approve ──────────────────────────────────────────────────────────────

@app.post("/api/approve")
async def approve_application(request: ApproveRequest):
    """Human-in-the-Loop: approve or reject an application package."""
    t0 = time.time()
    try:
        memory, _, _, _, _, run_application_agent = _safe_import()
        profile = memory.get_profile()
        if not profile.get("name"):
            profile = DEMO_PROFILE

        result, trace = run_application_agent(
            action="approve",
            profile=profile,
            item_id=request.item_id,
            approved=request.approved,
        )

        return {
            "result": {
                **result,
                "total_latency_ms": round((time.time() - t0) * 1000),
            },
            "agent_trace": trace,
        }
    except Exception as exc:
        traceback.print_exc()
        return {
            "result": {"action": "approve", "approved": request.approved, "fallback": True},
            "agent_trace": _error_trace("ApplicationAgent", "approve_item", str(exc)),
        }


# ── /api/kanban ───────────────────────────────────────────────────────────────

@app.get("/api/kanban")
async def get_kanban():
    """Get the current Kanban board state."""
    t0 = time.time()
    try:
        memory = _safe_import()[0]
        kanban = memory.get_kanban()
        total = sum(len(v) for v in kanban.values())

        return {
            "result": {
                "kanban": kanban,
                "total_items": total,
                "columns": {col: len(items) for col, items in kanban.items()},
            },
            "agent_trace": [{
                "agent": "ApplicationAgent",
                "tool": "kanban_reader",
                "latency_ms": round((time.time() - t0) * 1000),
                "input": "GET /api/kanban",
                "output": f"{total} total items across {len(kanban)} columns",
            }],
        }
    except Exception as exc:
        return {
            "result": {"kanban": {}, "total_items": 0},
            "agent_trace": _error_trace("ApplicationAgent", "kanban_reader", str(exc)),
        }


@app.post("/api/kanban/move")
async def move_kanban_item(request: KanbanMoveRequest):
    """Move a Kanban item to a different column."""
    try:
        memory = _safe_import()[0]
        success = memory.move_kanban_item(request.item_id, request.to_column)
        return {
            "result": {
                "success": success,
                "item_id": request.item_id,
                "to_column": request.to_column,
                "kanban": memory.get_kanban(),
            },
            "agent_trace": [{
                "agent": "ApplicationAgent",
                "tool": "kanban_mover",
                "latency_ms": 1,
                "input": f"Move {request.item_id} → {request.to_column}",
                "output": "Moved" if success else "Item not found",
            }],
        }
    except Exception as exc:
        return {
            "result": {"success": False},
            "agent_trace": _error_trace("ApplicationAgent", "kanban_mover", str(exc)),
        }


# ── /api/state ────────────────────────────────────────────────────────────────

@app.get("/api/state")
async def get_full_state():
    """Return the full in-memory state (useful for debugging / frontend sync)."""
    try:
        memory = _safe_import()[0]
        state = memory.get_full_state()
        # Don't send raw resume text (can be huge)
        if "profile" in state:
            state["profile"].pop("resume_text", None)
        return {"result": state, "agent_trace": []}
    except Exception as exc:
        return {"result": {}, "agent_trace": _error_trace("Memory", "get_full_state", str(exc))}


# ─────────────────────────────────────────────
#  Entry point
# ─────────────────────────────────────────────

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
