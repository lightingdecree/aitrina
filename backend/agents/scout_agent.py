"""
agents/scout_agent.py — Scout Agent for CareerPilot.

Responsibilities:
  1. RAG semantic job matching using the vector store
  2. Ghost-Job / Scam Detector — 0–100 Trust Score + red flags
  3. JD Gap Matrix — per-job missing skills analysis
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


# ─────────────────────────────────────────────
#  Gemini helper (shared pattern)
# ─────────────────────────────────────────────

def _gemini_generate(prompt: str) -> Any:
    if not GEMINI_API_KEY:
        raise RuntimeError("GEMINI_API_KEY not set")
    import google.generativeai as genai
    genai.configure(api_key=GEMINI_API_KEY)
    model = genai.GenerativeModel("gemini-1.5-flash")
    response = model.generate_content(
        [{"role": "user", "parts": [{"text": prompt}]}],
        generation_config={"temperature": 0.2},
    )
    text = response.text.strip()
    if text.startswith("```"):
        text = text.split("```")[1]
        if text.startswith("json"):
            text = text[4:]
        text = text.strip()
    return json.loads(text)


# ─────────────────────────────────────────────
#  Scam / Ghost Job Detection
# ─────────────────────────────────────────────

_SCAM_SIGNALS = [
    ("upfront_payment", ["fee", "registration fee", "processing fee", "send money", "deposit"], 40),
    ("unrealistic_pay", ["$500/hr", "$200/hr", "$300/hr", "guaranteed returns", "300%"], 35),
    ("telegram_recruit", ["telegram", "whatsapp", "dm us", "message us on"], 25),
    ("no_interview", ["no interview", "immediate hire", "no experience needed"], 20),
    ("suspicious_domain", [".xyz", "bit.ly", "tinyurl", "fake", "scam"], 30),
    ("mlm_structure", ["recruit", "referral link", "pyramid", "downline", "commission only"], 35),
    ("guaranteed_returns", ["guaranteed", "100% returns", "risk-free profit"], 30),
]

_STALENESS_THRESHOLDS = [
    (180, 40),   # 6+ months → very stale
    (90, 25),    # 3+ months → stale
    (45, 15),    # 6+ weeks → somewhat stale
    (30, 8),     # 1 month → slightly stale
]


def compute_trust_score(jd: Dict[str, Any]) -> Tuple[int, List[str]]:
    """
    Compute a 0–100 Trust Score for a job listing.
    Lower = more suspicious. Returns (score, red_flags).
    """
    score = 100
    red_flags: List[str] = list(jd.get("red_flags", []))
    text = (jd.get("description", "") + " " + jd.get("apply_link", "")).lower()

    # Pre-computed scam flags (from corpus)
    if jd.get("type") == "scam":
        # Already a known scam listing — apply all embedded red flags
        score = 10
        if not red_flags:
            red_flags.append("Known scam listing in database")
        return max(0, score), red_flags

    # Keyword signals
    for signal_name, keywords, penalty in _SCAM_SIGNALS:
        for kw in keywords:
            if kw.lower() in text:
                score -= penalty
                red_flags.append(f"⚠ Suspicious keyword detected: '{kw}' ({signal_name})")
                break  # one penalty per signal type

    # Staleness
    days_old = jd.get("posted_days_ago", 0)
    for threshold, penalty in _STALENESS_THRESHOLDS:
        if days_old >= threshold:
            score -= penalty
            red_flags.append(f"⏰ Listing is {days_old} days old (stale)")
            break

    # Positive signals
    known_companies = {
        "google", "meta", "apple", "amazon", "microsoft", "stripe", "airbnb",
        "figma", "databricks", "anthropic", "github", "spotify", "tesla",
        "aws", "cloudflare", "coinbase", "atlassian", "linkedin", "notion",
        "duolingo", "cohere", "meta reality labs",
    }
    if jd.get("company", "").lower() in known_companies:
        score = min(100, score + 15)

    if jd.get("apply_link", "").startswith("https://") and "bit.ly" not in jd.get("apply_link", ""):
        score = min(100, score + 5)

    return max(0, min(100, score)), list(set(red_flags))


# ─────────────────────────────────────────────
#  Job Matching
# ─────────────────────────────────────────────

_MATCH_PROMPT = """
Given a student profile and a job listing, compute a match analysis as JSON:
{{
  "match_score": 0-100 (integer, how well the student matches),
  "matched_skills": ["skills student already has that the job requires"],
  "missing_skills": ["skills the job requires that the student lacks"],
  "match_summary": "2-sentence narrative explaining the match",
  "recommendation": "Apply" | "Consider" | "Skip"
}}

Student skills: {skills}
Student projects: {projects}
GitHub tech stack: {github_stack}

Job title: {title}
Company: {company}
Required skills: {job_skills}
Job description: {description}
"""

def _compute_match(
    profile: Dict[str, Any],
    jd: Dict[str, Any],
) -> Dict[str, Any]:
    """Use Gemini or keyword fallback to compute match between profile and JD."""
    student_skills_set = {s.lower() for s in profile.get("skills", [])}
    job_skills_set = {s.lower() for s in jd.get("skills", [])}

    # Keyword fallback match
    matched = list(student_skills_set & job_skills_set)
    missing = list(job_skills_set - student_skills_set)
    keyword_score = int(len(matched) / max(len(job_skills_set), 1) * 100)

    fallback = {
        "match_score": keyword_score,
        "matched_skills": [s.title() for s in matched],
        "missing_skills": [s.title() for s in missing],
        "match_summary": f"Student matches {len(matched)}/{len(job_skills_set)} required skills.",
        "recommendation": "Apply" if keyword_score >= 60 else ("Consider" if keyword_score >= 35 else "Skip"),
    }

    if not GEMINI_API_KEY:
        return fallback

    try:
        prompt = _MATCH_PROMPT.format(
            skills=", ".join(profile.get("skills", [])),
            projects=", ".join(p.get("name", "") for p in profile.get("projects", [])),
            github_stack=", ".join(
                profile.get("github_analysis", {}).get("tech_stack", [])[:5]
            ),
            title=jd["title"],
            company=jd["company"],
            job_skills=", ".join(jd.get("skills", [])),
            description=jd["description"][:800],
        )
        result = _gemini_generate(prompt)
        if isinstance(result, dict) and "match_score" in result:
            return result
    except Exception:
        pass

    return fallback


# ─────────────────────────────────────────────
#  Main agent entry point
# ─────────────────────────────────────────────

def run_scout_agent(
    profile: Dict[str, Any],
    top_k: int = 10,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Run the scout agent.

    Returns:
        (matched_jobs, gaps, agent_trace)
    """
    from backend.rag.vector_store import search_jobs

    trace: List[Dict[str, Any]] = []

    # Build query from profile
    skills_text = " ".join(profile.get("skills", []))
    projects_text = " ".join(p.get("name", "") for p in profile.get("projects", []))
    query = f"internship {skills_text} {projects_text}"

    # Step 1: RAG semantic search
    t0 = time.time()
    raw_jobs = search_jobs(query, top_k=24)  # fetch all, we'll re-rank
    trace.append({
        "agent": "ScoutAgent",
        "tool": "rag_vector_search",
        "latency_ms": round((time.time() - t0) * 1000),
        "input": f"Query: '{query[:80]}...'",
        "output": f"Retrieved {len(raw_jobs)} candidates from vector store",
    })

    # Step 2: Compute trust scores
    t1 = time.time()
    for jd in raw_jobs:
        trust_score, red_flags = compute_trust_score(jd)
        jd["trust_score"] = trust_score
        jd["red_flags"] = red_flags

    trace.append({
        "agent": "ScoutAgent",
        "tool": "scam_detector",
        "latency_ms": round((time.time() - t1) * 1000),
        "input": f"{len(raw_jobs)} job listings",
        "output": f"Scam listings flagged: {sum(1 for j in raw_jobs if j['trust_score'] < 30)}",
    })

    # Step 3: Gemini match scoring (top 10 real jobs)
    t2 = time.time()
    real_jobs = [j for j in raw_jobs if j.get("type") != "scam"][:top_k]
    scam_jobs = [j for j in raw_jobs if j.get("type") == "scam"]

    matched_jobs = []
    for jd in real_jobs:
        match_info = _compute_match(profile, jd)
        job_entry = {
            "id": jd["id"],
            "title": jd["title"],
            "company": jd["company"],
            "location": jd.get("location", ""),
            "stipend": jd.get("stipend", ""),
            "skills_required": jd.get("skills", []),
            "apply_link": jd.get("apply_link", ""),
            "posted_days_ago": jd.get("posted_days_ago", 0),
            "trust_score": jd["trust_score"],
            "red_flags": jd["red_flags"],
            "similarity_score": jd.get("similarity_score", 0),
            "match_score": match_info.get("match_score", 0),
            "matched_skills": match_info.get("matched_skills", []),
            "missing_skills": match_info.get("missing_skills", []),
            "match_summary": match_info.get("match_summary", ""),
            "recommendation": match_info.get("recommendation", "Consider"),
        }
        matched_jobs.append(job_entry)

    # Append scam jobs at end (for Ghost-Job display)
    for jd in scam_jobs:
        matched_jobs.append({
            "id": jd["id"],
            "title": jd["title"],
            "company": jd["company"],
            "location": jd.get("location", ""),
            "stipend": jd.get("stipend", ""),
            "skills_required": jd.get("skills", []),
            "apply_link": jd.get("apply_link", ""),
            "posted_days_ago": jd.get("posted_days_ago", 0),
            "trust_score": jd["trust_score"],
            "red_flags": jd["red_flags"],
            "similarity_score": jd.get("similarity_score", 0),
            "match_score": 0,
            "matched_skills": [],
            "missing_skills": [],
            "match_summary": "⚠ This listing has been flagged as a potential scam.",
            "recommendation": "Avoid",
        })

    # Sort real jobs by composite score
    matched_jobs_real = matched_jobs[: len(real_jobs)]
    matched_jobs_real.sort(
        key=lambda j: j["match_score"] * 0.6 + j["trust_score"] * 0.4,
        reverse=True,
    )
    matched_jobs = matched_jobs_real + matched_jobs[len(real_jobs):]

    trace.append({
        "agent": "ScoutAgent",
        "tool": "gemini_match_scorer",
        "latency_ms": round((time.time() - t2) * 1000),
        "input": f"{len(real_jobs)} real job listings",
        "output": f"Top match: {matched_jobs[0]['title']} @ {matched_jobs[0]['company']} ({matched_jobs[0]['match_score']}%)" if matched_jobs else "No matches",
    })

    # Step 4: Build JD Gap Matrix
    t3 = time.time()
    all_missing: Dict[str, int] = {}
    for job in matched_jobs_real:
        for skill in job.get("missing_skills", []):
            all_missing[skill] = all_missing.get(skill, 0) + 1

    gaps = [
        {
            "id": f"gap_{i}",
            "skill": skill,
            "frequency": count,
            "urgency": "High" if count >= 3 else ("Medium" if count >= 2 else "Low"),
            "jobs_requiring": [
                j["title"] + " @ " + j["company"]
                for j in matched_jobs_real
                if skill in j.get("missing_skills", [])
            ],
        }
        for i, (skill, count) in enumerate(
            sorted(all_missing.items(), key=lambda x: x[1], reverse=True)
        )
    ]

    trace.append({
        "agent": "ScoutAgent",
        "tool": "gap_matrix_builder",
        "latency_ms": round((time.time() - t3) * 1000),
        "input": f"{len(matched_jobs_real)} matched jobs",
        "output": f"Identified {len(gaps)} skill gaps; top gap: {gaps[0]['skill'] if gaps else 'none'}",
    })

    return matched_jobs, gaps, trace
