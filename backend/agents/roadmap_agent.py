"""
agents/roadmap_agent.py — Roadmap Agent for CareerPilot.

Responsibilities:
  1. Generate a RAG-grounded week-by-week learning roadmap to close skill gaps
  2. Generate 48-hour weekend micro-projects tied to top gaps
"""

from __future__ import annotations

import json
import os
import time
import uuid
from typing import Any, Dict, List, Optional, Tuple

from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env"))

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")


def _gemini_generate(prompt: str) -> Any:
    if not GEMINI_API_KEY:
        raise RuntimeError("GEMINI_API_KEY not set")
    import google.generativeai as genai
    genai.configure(api_key=GEMINI_API_KEY)
    model = genai.GenerativeModel("gemini-1.5-flash")
    response = model.generate_content(
        [{"role": "user", "parts": [{"text": prompt}]}],
        generation_config={"temperature": 0.4},
    )
    text = response.text.strip()
    if text.startswith("```"):
        text = text.split("```")[1]
        if text.startswith("json"):
            text = text[4:]
        text = text.strip()
    return json.loads(text)


# ─────────────────────────────────────────────
#  Roadmap generation
# ─────────────────────────────────────────────

_ROADMAP_PROMPT = """
You are a career coach. Generate a 6-week personalized learning roadmap for a student
who wants to close their skill gaps for tech internships.

Student current skills: {current_skills}
Top skill gaps (most urgent first): {gaps}
Recommended learning resources (use these links):
{resources}

Return a JSON array of exactly 6 week objects:
[
  {{
    "week": 1,
    "theme": "short theme title",
    "focus_skills": ["skill1", "skill2"],
    "daily_tasks": [
      {{"day": "Mon", "task": "description", "resource_url": "url or empty", "duration_min": 60}},
      {{"day": "Tue", "task": "...", "resource_url": "...", "duration_min": 90}},
      {{"day": "Wed", "task": "...", "resource_url": "...", "duration_min": 60}},
      {{"day": "Thu", "task": "...", "resource_url": "...", "duration_min": 90}},
      {{"day": "Fri", "task": "...", "resource_url": "...", "duration_min": 60}},
      {{"day": "Sat", "task": "Weekend project or practice", "resource_url": "", "duration_min": 180}},
      {{"day": "Sun", "task": "Review and rest", "resource_url": "", "duration_min": 60}}
    ],
    "checkpoint": "What the student should be able to do by end of week",
    "resources": [{{"title": "...", "url": "...", "platform": "..."}}]
  }}
]
"""

_ROADMAP_FALLBACK = [
    {
        "week": w,
        "theme": f"Week {w}: Core Skills Development",
        "focus_skills": ["Python", "Data Structures"] if w <= 2 else ["System Design", "Projects"],
        "daily_tasks": [
            {"day": d, "task": f"Study session for week {w}", "resource_url": "https://cs50.harvard.edu/x/", "duration_min": 90}
            for d in ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
        ],
        "checkpoint": f"Complete week {w} objectives and push code to GitHub",
        "resources": [{"title": "CS50x", "url": "https://cs50.harvard.edu/x/", "platform": "edX"}],
    }
    for w in range(1, 7)
]


def generate_roadmap(
    profile: Dict[str, Any],
    gaps: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """Generate a 6-week roadmap using Gemini + RAG resources."""
    from backend.rag.vector_store import search_resources

    # Fetch relevant resources for top gaps
    top_gaps = [g["skill"] for g in gaps[:5]]
    gap_query = " ".join(top_gaps) if top_gaps else "Python programming internship"
    resources = search_resources(gap_query, top_k=8)

    resource_lines = "\n".join(
        f"- [{r['title']}]({r['url']}) ({r['platform']}): {r['description'][:100]}"
        for r in resources
    )

    if not GEMINI_API_KEY:
        return _ROADMAP_FALLBACK

    try:
        prompt = _ROADMAP_PROMPT.format(
            current_skills=", ".join(profile.get("skills", [])[:10]),
            gaps=", ".join(f"{g['skill']} ({g['urgency']})" for g in gaps[:8]),
            resources=resource_lines,
        )
        result = _gemini_generate(prompt)
        if isinstance(result, list) and len(result) >= 1:
            return result
    except Exception:
        pass

    return _ROADMAP_FALLBACK


# ─────────────────────────────────────────────
#  Micro-project generator
# ─────────────────────────────────────────────

_MICRO_PROMPT = """
Generate a 48-hour weekend micro-project for a student learning {top_skill}.
The project should be impressive for a tech internship portfolio.

Return JSON:
{{
  "title": "Project title",
  "tagline": "One-sentence description",
  "tech_stack": ["list of technologies"],
  "why_this_matters": "Why this project impresses interviewers",
  "hours_estimate": 48,
  "phases": [
    {{"phase": "Phase 1 (Sat AM)", "hours": 4, "tasks": ["task1", "task2"]}},
    {{"phase": "Phase 2 (Sat PM)", "hours": 4, "tasks": ["task1", "task2"]}},
    {{"phase": "Phase 3 (Sun AM)", "hours": 4, "tasks": ["task1", "task2"]}},
    {{"phase": "Phase 4 (Sun PM)", "hours": 4, "tasks": ["task1", "task2"]}}
  ],
  "deliverables": ["What to push to GitHub", "What to demo"],
  "resume_bullet": "• Built [project] using [tech] achieving [impact] — ready for resume",
  "resources": [{{"title": "...", "url": "..."}}]
}}
"""


def generate_micro_project(
    top_skill: str,
    profile: Dict[str, Any],
) -> Dict[str, Any]:
    """Generate a 48-hour weekend micro-project idea."""
    from backend.rag.vector_store import search_resources

    resources = search_resources(top_skill, top_k=3)

    fallback = {
        "title": f"Build a {top_skill} CLI Tool",
        "tagline": f"A command-line tool demonstrating {top_skill} mastery",
        "tech_stack": [top_skill, "Python", "GitHub"],
        "why_this_matters": "Shows practical application of skills and GitHub activity",
        "hours_estimate": 48,
        "phases": [
            {"phase": "Phase 1 (Sat AM)", "hours": 4, "tasks": ["Set up project", "Design architecture"]},
            {"phase": "Phase 2 (Sat PM)", "hours": 4, "tasks": ["Implement core features", "Add tests"]},
            {"phase": "Phase 3 (Sun AM)", "hours": 4, "tasks": ["Polish UI/CLI", "Add documentation"]},
            {"phase": "Phase 4 (Sun PM)", "hours": 4, "tasks": ["Deploy/publish", "Write README"]},
        ],
        "deliverables": ["GitHub repo with README", "Live demo or screenshots"],
        "resume_bullet": f"• Built a {top_skill} CLI tool demonstrating core language features and best practices",
        "resources": [{"title": r["title"], "url": r["url"]} for r in resources],
    }

    if not GEMINI_API_KEY:
        return fallback

    try:
        result = _gemini_generate(_MICRO_PROMPT.format(top_skill=top_skill))
        if isinstance(result, dict) and "title" in result:
            # Attach RAG resources
            result.setdefault("resources", [])
            result["resources"].extend(
                {"title": r["title"], "url": r["url"]} for r in resources
            )
            return result
    except Exception:
        pass

    return fallback


# ─────────────────────────────────────────────
#  Main agent entry point
# ─────────────────────────────────────────────

def run_roadmap_agent(
    profile: Dict[str, Any],
    gaps: List[Dict[str, Any]],
    generate_micro: bool = True,
) -> Tuple[List[Dict[str, Any]], Optional[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Run the roadmap agent.

    Returns:
        (roadmap, micro_project, agent_trace)
    """
    trace: List[Dict[str, Any]] = []

    # Step 1: RAG resource retrieval
    t0 = time.time()
    from backend.rag.vector_store import search_resources
    top_gaps = [g["skill"] for g in gaps[:3]] or ["Python"]
    resources = search_resources(" ".join(top_gaps), top_k=6)
    trace.append({
        "agent": "RoadmapAgent",
        "tool": "rag_resource_search",
        "latency_ms": round((time.time() - t0) * 1000),
        "input": f"Top gaps: {', '.join(top_gaps)}",
        "output": f"Retrieved {len(resources)} learning resources",
    })

    # Step 2: Generate roadmap
    t1 = time.time()
    roadmap = generate_roadmap(profile, gaps)
    trace.append({
        "agent": "RoadmapAgent",
        "tool": "gemini_roadmap_generator",
        "latency_ms": round((time.time() - t1) * 1000),
        "input": f"Profile skills: {len(profile.get('skills', []))}, Gaps: {len(gaps)}",
        "output": f"Generated {len(roadmap)}-week roadmap",
    })

    # Step 3: Generate micro-project
    micro_project = None
    if generate_micro and gaps:
        t2 = time.time()
        top_skill = gaps[0]["skill"]
        micro_project = generate_micro_project(top_skill, profile)
        trace.append({
            "agent": "RoadmapAgent",
            "tool": "gemini_micro_project_generator",
            "latency_ms": round((time.time() - t2) * 1000),
            "input": f"Top skill gap: {top_skill}",
            "output": f"Micro-project: '{micro_project.get('title', 'N/A')}'",
        })

    return roadmap, micro_project, trace
