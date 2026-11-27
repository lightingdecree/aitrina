"""
agents/profile_agent.py — Profile Agent for CareerPilot.

Responsibilities:
  1. Extract text from uploaded PDF resume using pypdf
  2. Parse skills, education, experience, projects with Gemini
  3. Fetch live GitHub repos via GitHub REST API and analyse
     tech stack, project complexity, and impact metrics
"""

from __future__ import annotations

import io
import json
import os
import time
from typing import Any, Dict, List, Optional, Tuple

import httpx
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env"))

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
GITHUB_TOKEN = os.getenv("GITHUB_TOKEN", "")  # optional — avoids rate limiting


# ─────────────────────────────────────────────
#  Gemini helper
# ─────────────────────────────────────────────

def _gemini_generate(prompt: str, json_mode: bool = True) -> Any:
    """Call Gemini Pro and return parsed JSON (or raw text)."""
    if not GEMINI_API_KEY:
        raise RuntimeError("GEMINI_API_KEY not set")

    import google.generativeai as genai
    genai.configure(api_key=GEMINI_API_KEY)
    model = genai.GenerativeModel("gemini-1.5-flash")

    system = (
        "You are a precise JSON extractor. Always respond with valid JSON only. "
        "No markdown fences, no prose before or after."
        if json_mode
        else "You are a helpful assistant."
    )

    response = model.generate_content(
        [{"role": "user", "parts": [{"text": prompt}]}],
        generation_config={"temperature": 0.2},
    )
    text = response.text.strip()
    if json_mode:
        # Strip markdown fences if present
        if text.startswith("```"):
            text = text.split("```")[1]
            if text.startswith("json"):
                text = text[4:]
            text = text.strip()
        return json.loads(text)
    return text


# ─────────────────────────────────────────────
#  PDF extraction
# ─────────────────────────────────────────────

def extract_pdf_text(pdf_bytes: bytes) -> str:
    """Extract all text from a PDF binary using pypdf."""
    try:
        from pypdf import PdfReader
        reader = PdfReader(io.BytesIO(pdf_bytes))
        pages = [page.extract_text() or "" for page in reader.pages]
        return "\n".join(pages).strip()
    except Exception as exc:
        return f"[PDF extraction failed: {exc}]"


# ─────────────────────────────────────────────
#  Resume parsing
# ─────────────────────────────────────────────

_PARSE_PROMPT = """
Extract information from this resume text into a JSON object with the following schema:
{{
  "name": "string",
  "email": "string",
  "phone": "string",
  "github_username": "string (or empty)",
  "linkedin": "string (or empty)",
  "skills": ["list of technical skills"],
  "education": [
    {{"degree": "", "institution": "", "year": "", "gpa": ""}}
  ],
  "experience": [
    {{"title": "", "company": "", "duration": "", "bullets": ["..."]}}
  ],
  "projects": [
    {{"name": "", "tech_stack": [""], "description": "", "impact": ""}}
  ],
  "certifications": ["list"]
}}

Resume text:
---
{resume_text}
---
"""

def parse_resume(resume_text: str) -> Dict[str, Any]:
    """Use Gemini to extract structured profile from resume text."""
    fallback = {
        "name": "Demo Student",
        "email": "demo@example.com",
        "phone": "",
        "github_username": "",
        "linkedin": "",
        "skills": ["Python", "JavaScript", "React"],
        "education": [{"degree": "B.Tech CS", "institution": "Demo University", "year": "2025", "gpa": "8.5"}],
        "experience": [],
        "projects": [{"name": "Portfolio", "tech_stack": ["React"], "description": "Personal site", "impact": ""}],
        "certifications": [],
    }
    if not resume_text or resume_text.startswith("[PDF"):
        return fallback

    try:
        parsed = _gemini_generate(_PARSE_PROMPT.format(resume_text=resume_text[:6000]))
        # Basic validation
        if not isinstance(parsed, dict) or "name" not in parsed:
            return fallback
        return parsed
    except Exception:
        return fallback


# ─────────────────────────────────────────────
#  GitHub live fetcher
# ─────────────────────────────────────────────

def _github_headers() -> Dict[str, str]:
    h = {"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"}
    if GITHUB_TOKEN:
        h["Authorization"] = f"Bearer {GITHUB_TOKEN}"
    return h


def fetch_github_repos(username: str) -> List[Dict[str, Any]]:
    """Fetch public repos for a GitHub username via REST API."""
    if not username:
        return []
    url = f"https://api.github.com/users/{username}/repos?per_page=30&sort=updated"
    try:
        resp = httpx.get(url, headers=_github_headers(), timeout=10)
        if resp.status_code != 200:
            return []
        repos_raw = resp.json()
        repos = []
        for r in repos_raw:
            repos.append({
                "name": r.get("name", ""),
                "description": r.get("description", ""),
                "language": r.get("language", ""),
                "stars": r.get("stargazers_count", 0),
                "forks": r.get("forks_count", 0),
                "open_issues": r.get("open_issues_count", 0),
                "url": r.get("html_url", ""),
                "topics": r.get("topics", []),
                "size_kb": r.get("size", 0),
                "updated_at": r.get("updated_at", ""),
                "fork": r.get("fork", False),
            })
        return repos
    except Exception:
        return []


def _analyse_github_repos(repos: List[Dict[str, Any]], username: str) -> Dict[str, Any]:
    """Analyse repos to extract tech stack, complexity & impact metrics."""
    if not repos:
        return {"tech_stack": [], "complexity_score": 0, "impact_score": 0, "summary": "No repos found."}

    # Aggregate language usage
    lang_count: Dict[str, int] = {}
    total_stars = 0
    total_forks = 0
    total_size = 0
    all_topics: List[str] = []

    for r in repos:
        if r.get("language"):
            lang_count[r["language"]] = lang_count.get(r["language"], 0) + 1
        total_stars += r.get("stars", 0)
        total_forks += r.get("forks", 0)
        total_size += r.get("size_kb", 0)
        all_topics.extend(r.get("topics", []))

    tech_stack = sorted(lang_count, key=lambda k: lang_count[k], reverse=True)

    # Complexity score (0–100): based on repo count, diversity, and size
    n_repos = min(len(repos), 20)
    n_langs = len(lang_count)
    avg_size = total_size / max(n_repos, 1)
    complexity = min(100, int((n_repos * 2) + (n_langs * 5) + min(avg_size / 100, 20)))

    # Impact score (0–100): stars + forks
    impact = min(100, int((total_stars * 3) + (total_forks * 5)))

    summary = (
        f"{username} has {n_repos} repos across {n_langs} languages "
        f"({', '.join(tech_stack[:3])}). "
        f"Total stars: {total_stars}, forks: {total_forks}."
    )

    return {
        "tech_stack": tech_stack,
        "language_distribution": lang_count,
        "total_repos": len(repos),
        "total_stars": total_stars,
        "total_forks": total_forks,
        "total_size_kb": total_size,
        "all_topics": list(set(all_topics)),
        "complexity_score": complexity,
        "impact_score": impact,
        "summary": summary,
    }


# ─────────────────────────────────────────────
#  Main agent entry point
# ─────────────────────────────────────────────

def run_profile_agent(
    pdf_bytes: Optional[bytes] = None,
    github_username: Optional[str] = None,
    resume_text: Optional[str] = None,
) -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
    """
    Run the profile agent.

    Returns:
        (profile_dict, agent_trace)
    """
    trace: List[Dict[str, Any]] = []

    # Step 1: Extract PDF text
    t0 = time.time()
    if pdf_bytes:
        extracted_text = extract_pdf_text(pdf_bytes)
    elif resume_text:
        extracted_text = resume_text
    else:
        extracted_text = ""

    trace.append({
        "agent": "ProfileAgent",
        "tool": "pdf_extractor (pypdf)",
        "latency_ms": round((time.time() - t0) * 1000),
        "input": f"PDF bytes: {len(pdf_bytes) if pdf_bytes else 0}",
        "output": f"Extracted {len(extracted_text)} chars of text",
    })

    # Step 2: Parse resume
    t1 = time.time()
    profile = parse_resume(extracted_text)
    trace.append({
        "agent": "ProfileAgent",
        "tool": "gemini_resume_parser",
        "latency_ms": round((time.time() - t1) * 1000),
        "input": f"Resume text ({len(extracted_text)} chars)",
        "output": f"Parsed profile: {profile.get('name')}, {len(profile.get('skills', []))} skills",
    })

    # Step 3: GitHub enrichment
    username = github_username or profile.get("github_username", "")
    if username:
        t2 = time.time()
        repos = fetch_github_repos(username)
        trace.append({
            "agent": "ProfileAgent",
            "tool": "github_rest_api",
            "latency_ms": round((time.time() - t2) * 1000),
            "input": f"GitHub username: {username}",
            "output": f"Fetched {len(repos)} repos",
        })

        t3 = time.time()
        github_analysis = _analyse_github_repos(repos, username)
        profile["github_repos"] = repos
        profile["github_analysis"] = github_analysis
        # Merge GitHub skills into profile skills
        for lang in github_analysis.get("tech_stack", []):
            if lang and lang not in profile.get("skills", []):
                profile.setdefault("skills", []).append(lang)

        trace.append({
            "agent": "ProfileAgent",
            "tool": "github_analyser",
            "latency_ms": round((time.time() - t3) * 1000),
            "input": f"{len(repos)} repos",
            "output": f"Complexity: {github_analysis['complexity_score']}/100, Impact: {github_analysis['impact_score']}/100",
        })
    else:
        profile["github_repos"] = []
        profile["github_analysis"] = {}

    profile["resume_text"] = extracted_text
    return profile, trace
