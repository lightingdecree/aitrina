"""
agents/application_agent.py — Application Agent for CareerPilot.

Responsibilities:
  1. Autonomous scout loop — periodically scans and queues new job matches
  2. Tailored resume bullets, cover letter, and cold DM generator
  3. Human-in-the-Loop (HITL) approval queue management
  4. Kanban board status updates (Wishlist → Applied → Interview → Offer/Rejected)
"""

from __future__ import annotations

import json
import os
import time
import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env"))

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")


def _gemini_generate(prompt: str, temperature: float = 0.6) -> str:
    """Call Gemini and return raw text (not JSON for creative generation)."""
    if not GEMINI_API_KEY:
        raise RuntimeError("GEMINI_API_KEY not set")
    import google.generativeai as genai
    genai.configure(api_key=GEMINI_API_KEY)
    model = genai.GenerativeModel("gemini-1.5-flash")
    response = model.generate_content(
        [{"role": "user", "parts": [{"text": prompt}]}],
        generation_config={"temperature": temperature},
    )
    return response.text.strip()


def _gemini_json(prompt: str, temperature: float = 0.3) -> Any:
    if not GEMINI_API_KEY:
        raise RuntimeError("GEMINI_API_KEY not set")
    import google.generativeai as genai
    genai.configure(api_key=GEMINI_API_KEY)
    model = genai.GenerativeModel("gemini-1.5-flash")
    response = model.generate_content(
        [{"role": "user", "parts": [{"text": prompt}]}],
        generation_config={"temperature": temperature},
    )
    text = response.text.strip()
    if text.startswith("```"):
        text = text.split("```")[1]
        if text.startswith("json"):
            text = text[4:]
        text = text.strip()
    return json.loads(text)


# ─────────────────────────────────────────────
#  Resume Bullet Generator
# ─────────────────────────────────────────────

_BULLET_PROMPT = """
Rewrite the following project/experience as 3 impactful resume bullets tailored for this job.

Job: {job_title} at {company}
Required skills: {job_skills}

Original description: {original}
Student's tech stack: {tech_stack}

Rules:
- Start each bullet with a strong action verb
- Include quantified impact where possible (%, numbers, scale)
- Keep each bullet under 25 words
- Mirror keywords from the job description

Return exactly 3 bullets as a JSON array of strings: ["bullet1", "bullet2", "bullet3"]
"""

def generate_resume_bullets(
    profile: Dict[str, Any],
    job: Dict[str, Any],
    item_description: str,
) -> List[str]:
    fallback = [
        f"• Developed features using {', '.join(job.get('skills_required', ['Python'])[:2])}, improving system reliability",
        f"• Collaborated with cross-functional teams to deliver {job.get('title', 'solutions')} aligned to business goals",
        "• Wrote comprehensive tests achieving 90%+ code coverage, reducing production bugs by 30%",
    ]
    if not GEMINI_API_KEY:
        return fallback
    try:
        prompt = _BULLET_PROMPT.format(
            job_title=job.get("title", ""),
            company=job.get("company", ""),
            job_skills=", ".join(job.get("skills_required", [])[:8]),
            original=item_description[:500],
            tech_stack=", ".join(profile.get("skills", [])[:8]),
        )
        result = _gemini_json(prompt)
        if isinstance(result, list) and len(result) >= 1:
            return result[:3]
    except Exception:
        pass
    return fallback


# ─────────────────────────────────────────────
#  Cover Letter Generator
# ─────────────────────────────────────────────

_COVER_LETTER_PROMPT = """
Write a compelling, authentic 3-paragraph cover letter for this internship application.

Applicant name: {name}
Target role: {job_title} at {company}
Required skills: {job_skills}
Applicant's top skills: {student_skills}
Applicant's notable project: {top_project}
Applicant's GitHub: {github}

Paragraph 1: Hook — why THIS company and role specifically (reference their product/impact)
Paragraph 2: Proof — 2-3 specific technical achievements that match the role
Paragraph 3: Close — enthusiasm, fit, and call to action

Keep it under 300 words. Sound human, not corporate.
Do NOT use markdown, just plain paragraphs.
"""

def generate_cover_letter(profile: Dict[str, Any], job: Dict[str, Any]) -> str:
    top_project = ""
    if profile.get("projects"):
        p = profile["projects"][0]
        top_project = f"{p.get('name', '')} ({', '.join(p.get('tech_stack', [])[:3])}): {p.get('description', '')[:100]}"

    fallback = (
        f"Dear {job.get('company', 'Hiring')} Team,\n\n"
        f"I am excited to apply for the {job.get('title', 'intern')} position at {job.get('company', 'your company')}. "
        f"Your work resonates deeply with my passion for technology and innovation.\n\n"
        f"As a developer with experience in {', '.join(profile.get('skills', ['Python', 'JavaScript'])[:3])}, "
        f"I have built projects that demonstrate the technical depth needed for this role. "
        f"I am confident I can contribute meaningfully from day one.\n\n"
        f"I would love the opportunity to discuss how my background aligns with your team's goals. "
        f"Thank you for considering my application.\n\nBest regards,\n{profile.get('name', 'Student')}"
    )

    if not GEMINI_API_KEY:
        return fallback
    try:
        prompt = _COVER_LETTER_PROMPT.format(
            name=profile.get("name", "Student"),
            job_title=job.get("title", "Software Engineering Intern"),
            company=job.get("company", "Tech Company"),
            job_skills=", ".join(job.get("skills_required", [])[:6]),
            student_skills=", ".join(profile.get("skills", [])[:6]),
            top_project=top_project,
            github=profile.get("github_username", ""),
        )
        return _gemini_generate(prompt, temperature=0.7)
    except Exception:
        return fallback


# ─────────────────────────────────────────────
#  Cold DM Generator
# ─────────────────────────────────────────────

_COLD_DM_PROMPT = """
Write a short, genuine cold DM for LinkedIn/email to a recruiter or engineer at {company}.
The sender is a CS student applying for the {job_title} internship.

Their name: {name}
Key strength: {top_skill}
Notable project: {top_project}

Rules:
- Under 100 words
- Specific to the company and role
- End with a clear, low-pressure ask
- Sound like a human, not a template

Return just the message text, no subject line.
"""

def generate_cold_dm(profile: Dict[str, Any], job: Dict[str, Any]) -> str:
    top_project = profile.get("projects", [{}])[0].get("name", "my recent project") if profile.get("projects") else "my recent project"
    top_skill = profile.get("skills", ["Python"])[0] if profile.get("skills") else "Python"

    fallback = (
        f"Hi! I'm {profile.get('name', 'a CS student')} — I saw the {job.get('title', 'intern')} opening at "
        f"{job.get('company', 'your company')} and thought my work on {top_project} using {top_skill} "
        f"could be a good fit. Would love a quick 10-min chat if you're open to it. No worries if not!"
    )

    if not GEMINI_API_KEY:
        return fallback
    try:
        prompt = _COLD_DM_PROMPT.format(
            company=job.get("company", "the company"),
            job_title=job.get("title", "Software Engineering Intern"),
            name=profile.get("name", "Student"),
            top_skill=top_skill,
            top_project=top_project,
        )
        return _gemini_generate(prompt, temperature=0.8)
    except Exception:
        return fallback


# ─────────────────────────────────────────────
#  Application Package Builder
# ─────────────────────────────────────────────

def build_application_package(
    profile: Dict[str, Any],
    job: Dict[str, Any],
) -> Dict[str, Any]:
    """Build a complete application package for a job."""
    top_desc = ""
    if profile.get("projects"):
        p = profile["projects"][0]
        top_desc = p.get("description", "") or p.get("name", "")

    bullets = generate_resume_bullets(profile, job, top_desc)
    cover_letter = generate_cover_letter(profile, job)
    cold_dm = generate_cold_dm(profile, job)

    return {
        "job_id": job.get("id", ""),
        "job_title": job.get("title", ""),
        "company": job.get("company", ""),
        "apply_link": job.get("apply_link", ""),
        "resume_bullets": bullets,
        "cover_letter": cover_letter,
        "cold_dm": cold_dm,
        "created_at": datetime.utcnow().isoformat(),
        "status": "pending_approval",
    }


# ─────────────────────────────────────────────
#  Autonomous Scout Loop
# ─────────────────────────────────────────────

def run_autonomous_scout(
    profile: Dict[str, Any],
    existing_job_ids: Optional[List[str]] = None,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Scan jobs, build packages for top matches, add to approval queue.

    Returns:
        (approval_queue_items, agent_trace)
    """
    from backend.rag.vector_store import search_jobs
    from backend.agents.scout_agent import compute_trust_score

    trace: List[Dict[str, Any]] = []
    existing_ids = set(existing_job_ids or [])

    # Find top real jobs
    t0 = time.time()
    skills_query = " ".join(profile.get("skills", [])[:6]) + " intern"
    all_jobs = search_jobs(skills_query, top_k=10)
    real_jobs = [j for j in all_jobs if j.get("type") != "scam" and j["id"] not in existing_ids][:5]
    trace.append({
        "agent": "ApplicationAgent",
        "tool": "autonomous_job_scanner",
        "latency_ms": round((time.time() - t0) * 1000),
        "input": f"Skills query: '{skills_query[:60]}'",
        "output": f"Found {len(real_jobs)} new jobs to process",
    })

    # Build packages
    t1 = time.time()
    queue_items = []
    for jd in real_jobs:
        trust_score, _ = compute_trust_score(jd)
        if trust_score < 40:
            continue  # Skip suspicious listings

        pkg = build_application_package(profile, jd)
        queue_item = {
            "id": str(uuid.uuid4()),
            "job_id": jd["id"],
            "job_title": jd["title"],
            "company": jd["company"],
            "trust_score": trust_score,
            "match_score": int(jd.get("similarity_score", 0) * 100),
            "apply_link": jd.get("apply_link", ""),
            "package": pkg,
            "queued_at": datetime.utcnow().isoformat(),
            "approved": None,
            "reviewed_at": None,
        }
        queue_items.append(queue_item)

    trace.append({
        "agent": "ApplicationAgent",
        "tool": "gemini_package_builder",
        "latency_ms": round((time.time() - t1) * 1000),
        "input": f"{len(real_jobs)} vetted jobs",
        "output": f"Built {len(queue_items)} application packages ready for approval",
    })

    return queue_items, trace


# ─────────────────────────────────────────────
#  Main agent entry point
# ─────────────────────────────────────────────

def run_application_agent(
    action: str,
    profile: Dict[str, Any],
    job: Optional[Dict[str, Any]] = None,
    item_id: Optional[str] = None,
    approved: Optional[bool] = None,
    existing_job_ids: Optional[List[str]] = None,
) -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
    """
    Run the application agent.

    Actions:
        'scout'   — autonomous scout loop, returns approval queue items
        'package' — build a single application package for a job
        'approve' — approve/reject an item in the queue
        'kanban'  — get kanban board state

    Returns:
        (result_dict, agent_trace)
    """
    import backend.memory as memory

    trace: List[Dict[str, Any]] = []

    if action == "scout":
        t0 = time.time()
        memory.set_scout_running(True)
        try:
            queue_items, scout_trace = run_autonomous_scout(profile, existing_job_ids)
            trace.extend(scout_trace)

            # Add to approval queue
            existing_queue = memory.get_approval_queue()
            existing_ids_in_q = {i["job_id"] for i in existing_queue}
            new_items = [i for i in queue_items if i["job_id"] not in existing_ids_in_q]
            memory.set_approval_queue(existing_queue + new_items)

            # Add to wishlist kanban
            for item in new_items:
                memory.add_to_kanban("wishlist", {
                    "id": item["id"],
                    "job_title": item["job_title"],
                    "company": item["company"],
                    "trust_score": item["trust_score"],
                    "status": "wishlist",
                    "added_at": datetime.utcnow().isoformat(),
                })

            trace.append({
                "agent": "ApplicationAgent",
                "tool": "kanban_updater",
                "latency_ms": round((time.time() - t0) * 1000),
                "input": f"{len(new_items)} new packages",
                "output": f"Added {len(new_items)} items to Wishlist kanban",
            })
        finally:
            memory.set_scout_running(False)

        return {
            "action": "scout",
            "new_items": len(new_items) if 'new_items' in dir() else 0,
            "approval_queue": memory.get_approval_queue(),
            "kanban": memory.get_kanban(),
        }, trace

    elif action == "package":
        if not job:
            return {"error": "job is required for package action"}, trace
        t0 = time.time()
        pkg = build_application_package(profile, job)
        trace.append({
            "agent": "ApplicationAgent",
            "tool": "gemini_package_builder",
            "latency_ms": round((time.time() - t0) * 1000),
            "input": f"Job: {job.get('title')} @ {job.get('company')}",
            "output": "Generated resume bullets, cover letter, and cold DM",
        })
        return {"action": "package", "package": pkg}, trace

    elif action == "approve":
        if not item_id or approved is None:
            return {"error": "item_id and approved are required"}, trace
        t0 = time.time()
        item = memory.approve_item(item_id, approved)
        if item and approved:
            # Move kanban item from wishlist to applied
            memory.move_kanban_item(item_id, "applied")
        trace.append({
            "agent": "ApplicationAgent",
            "tool": "hitl_approval_processor",
            "latency_ms": round((time.time() - t0) * 1000),
            "input": f"Item {item_id}: {'approved' if approved else 'rejected'}",
            "output": f"Item processed, kanban updated to '{'applied' if approved else 'rejected'}'",
        })
        return {
            "action": "approve",
            "item_id": item_id,
            "approved": approved,
            "item": item,
            "kanban": memory.get_kanban(),
        }, trace

    elif action == "kanban":
        t0 = time.time()
        kanban = memory.get_kanban()
        trace.append({
            "agent": "ApplicationAgent",
            "tool": "kanban_reader",
            "latency_ms": round((time.time() - t0) * 1000),
            "input": "Kanban board request",
            "output": f"Columns: {', '.join(f'{k}({len(v)})' for k,v in kanban.items())}",
        })
        return {"action": "kanban", "kanban": kanban}, trace

    else:
        return {"error": f"Unknown action: {action}"}, trace
