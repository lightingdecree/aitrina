"""
agents/interview_agent.py — Interview Agent for CareerPilot.

Responsibilities:
  1. Generate Technical, HR, and "Resume Grill Mode" questions
  2. Evaluate answers using STAR framework + accuracy + clarity scoring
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


def _gemini_generate(prompt: str, temperature: float = 0.5) -> Any:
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
#  Question Generation
# ─────────────────────────────────────────────

_TECHNICAL_PROMPT = """
Generate 5 technical interview questions for a {role} intern position at {company}.
The candidate knows: {skills}.
The job requires: {job_skills}.

Return a JSON array:
[
  {{
    "id": "q1",
    "type": "technical",
    "difficulty": "easy|medium|hard",
    "question": "...",
    "topic": "...",
    "expected_keywords": ["keyword1", "keyword2"],
    "ideal_answer_hint": "Brief ideal answer outline"
  }}
]
"""

_HR_PROMPT = """
Generate 5 HR/behavioral interview questions for a tech internship.
The candidate's background: {background}.
Company: {company}.

Return a JSON array:
[
  {{
    "id": "q1",
    "type": "hr",
    "difficulty": "medium",
    "question": "...",
    "framework": "STAR",
    "what_they_look_for": "..."
  }}
]
"""

_GRILL_PROMPT = """
You are an aggressive interviewer doing "Resume Grill Mode" — finding weaknesses in this resume.
Generate 5 tough challenging questions that expose gaps, inconsistencies, or shallow knowledge.

Resume highlights:
- Skills: {skills}
- Projects: {projects}
- Experience: {experience}

Return a JSON array:
[
  {{
    "id": "q1",
    "type": "grill",
    "difficulty": "hard",
    "question": "...",
    "why_this_is_tough": "...",
    "trap": "What shallow candidates say vs what strong candidates say"
  }}
]
"""

_TECHNICAL_FALLBACK = [
    {
        "id": "q_tech_1", "type": "technical", "difficulty": "medium",
        "question": "Explain the difference between a stack and a queue. When would you use each?",
        "topic": "Data Structures",
        "expected_keywords": ["LIFO", "FIFO", "stack overflow", "BFS", "DFS"],
        "ideal_answer_hint": "Stack (LIFO) for DFS/backtracking; Queue (FIFO) for BFS/task scheduling",
    },
    {
        "id": "q_tech_2", "type": "technical", "difficulty": "medium",
        "question": "What is the time complexity of binary search and why?",
        "topic": "Algorithms",
        "expected_keywords": ["O(log n)", "sorted array", "halving", "divide and conquer"],
        "ideal_answer_hint": "O(log n) because we halve the search space at each step",
    },
    {
        "id": "q_tech_3", "type": "technical", "difficulty": "hard",
        "question": "Design a URL shortener like bit.ly. What are the key components?",
        "topic": "System Design",
        "expected_keywords": ["hash", "database", "cache", "Redis", "load balancer", "CDN"],
        "ideal_answer_hint": "Hash function, key-value store (Redis), database, API gateway, analytics",
    },
    {
        "id": "q_tech_4", "type": "technical", "difficulty": "easy",
        "question": "What is the difference between GET and POST HTTP methods?",
        "topic": "Web Fundamentals",
        "expected_keywords": ["idempotent", "request body", "URL params", "REST", "safe"],
        "ideal_answer_hint": "GET is idempotent, data in URL; POST sends data in body, not idempotent",
    },
    {
        "id": "q_tech_5", "type": "technical", "difficulty": "medium",
        "question": "Explain how a hash table works and what causes collisions.",
        "topic": "Data Structures",
        "expected_keywords": ["hash function", "collision", "chaining", "open addressing", "O(1)"],
        "ideal_answer_hint": "Hash function maps key → index; collisions resolved by chaining or probing",
    },
]

_HR_FALLBACK = [
    {
        "id": "q_hr_1", "type": "hr", "difficulty": "medium",
        "question": "Tell me about a time you faced a challenging technical problem. How did you solve it?",
        "framework": "STAR", "what_they_look_for": "Problem-solving process, perseverance",
    },
    {
        "id": "q_hr_2", "type": "hr", "difficulty": "medium",
        "question": "Describe a situation where you had to work with a difficult team member.",
        "framework": "STAR", "what_they_look_for": "Collaboration, communication, conflict resolution",
    },
    {
        "id": "q_hr_3", "type": "hr", "difficulty": "medium",
        "question": "Why do you want to intern at this company specifically?",
        "framework": "STAR", "what_they_look_for": "Company research, genuine motivation, alignment",
    },
    {
        "id": "q_hr_4", "type": "hr", "difficulty": "medium",
        "question": "Tell me about a project you are most proud of.",
        "framework": "STAR", "what_they_look_for": "Impact, ownership, technical depth",
    },
    {
        "id": "q_hr_5", "type": "hr", "difficulty": "medium",
        "question": "Where do you see yourself in 5 years?",
        "framework": "STAR", "what_they_look_for": "Career vision, growth mindset, company fit",
    },
]

_GRILL_FALLBACK = [
    {
        "id": "q_grill_1", "type": "grill", "difficulty": "hard",
        "question": "You listed Python as a skill. Can you implement a decorator from scratch right now?",
        "why_this_is_tough": "Many list Python but can't explain advanced features",
        "trap": "Shallow: 'decorators are @something'. Strong: live-codes a closure-based decorator",
    },
    {
        "id": "q_grill_2", "type": "grill", "difficulty": "hard",
        "question": "Your project says it 'scales to millions of users' — what does that actually mean?",
        "why_this_is_tough": "Buzzword claims without backing",
        "trap": "Shallow: vague statements. Strong: cites specific architecture decisions and benchmarks",
    },
    {
        "id": "q_grill_3", "type": "grill", "difficulty": "hard",
        "question": "What is the worst bug you ever wrote? Walk me through it.",
        "why_this_is_tough": "Tests self-awareness and debugging depth",
        "trap": "Shallow: trivial bug. Strong: complex race condition or off-by-one with real impact",
    },
    {
        "id": "q_grill_4", "type": "grill", "difficulty": "hard",
        "question": "If I looked at your GitHub commits, what would I find that you are NOT proud of?",
        "why_this_is_tough": "Honesty and growth mindset check",
        "trap": "Shallow: 'nothing'. Strong: specific examples with lessons learned",
    },
    {
        "id": "q_grill_5", "type": "grill", "difficulty": "hard",
        "question": "Explain your largest project to me as if I am a 10-year-old.",
        "why_this_is_tough": "Tests genuine understanding vs memorized jargon",
        "trap": "Shallow: technical jargon dump. Strong: simple analogy + accurate core concept",
    },
]


def generate_questions(
    mode: str,
    profile: Dict[str, Any],
    job: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, Any]]:
    """Generate interview questions for a given mode."""
    mode = mode.lower()

    if mode == "technical":
        fallback = _TECHNICAL_FALLBACK
        if not GEMINI_API_KEY:
            return fallback
        try:
            prompt = _TECHNICAL_PROMPT.format(
                role=job.get("title", "Software Engineering") if job else "Software Engineering",
                company=job.get("company", "a tech company") if job else "a tech company",
                skills=", ".join(profile.get("skills", [])[:8]),
                job_skills=", ".join(job.get("skills_required", [])[:8]) if job else "Python, Data Structures",
            )
            result = _gemini_generate(prompt)
            return result if isinstance(result, list) else fallback
        except Exception:
            return fallback

    elif mode == "hr":
        fallback = _HR_FALLBACK
        if not GEMINI_API_KEY:
            return fallback
        try:
            background = (
                f"Name: {profile.get('name', 'Student')}, "
                f"Skills: {', '.join(profile.get('skills', [])[:5])}, "
                f"Projects: {', '.join(p.get('name', '') for p in profile.get('projects', [])[:3])}"
            )
            prompt = _HR_PROMPT.format(
                background=background,
                company=job.get("company", "a tech company") if job else "a tech company",
            )
            result = _gemini_generate(prompt)
            return result if isinstance(result, list) else fallback
        except Exception:
            return fallback

    elif mode == "grill":
        fallback = _GRILL_FALLBACK
        if not GEMINI_API_KEY:
            return fallback
        try:
            prompt = _GRILL_PROMPT.format(
                skills=", ".join(profile.get("skills", [])[:10]),
                projects=", ".join(p.get("name", "") for p in profile.get("projects", [])[:5]),
                experience=", ".join(e.get("title", "") + " at " + e.get("company", "") for e in profile.get("experience", [])[:3]),
            )
            result = _gemini_generate(prompt, temperature=0.7)
            return result if isinstance(result, list) else fallback
        except Exception:
            return fallback

    return _TECHNICAL_FALLBACK


# ─────────────────────────────────────────────
#  Answer Evaluation
# ─────────────────────────────────────────────

_EVAL_PROMPT = """
Evaluate this interview answer using STAR framework, accuracy, and clarity.

Question: {question}
Question type: {q_type}
Candidate's answer: {answer}
Expected keywords: {keywords}

Return JSON:
{{
  "star_score": {{
    "situation": 0-25,
    "task": 0-25,
    "action": 0-25,
    "result": 0-25
  }},
  "accuracy_score": 0-100,
  "clarity_score": 0-100,
  "overall_score": 0-100,
  "strengths": ["what was good"],
  "improvements": ["what to improve"],
  "ideal_answer_summary": "What a perfect answer would include",
  "verdict": "Excellent|Good|Needs Work|Poor"
}}
"""


def evaluate_answer(
    question: Dict[str, Any],
    answer: str,
) -> Dict[str, Any]:
    """Evaluate a candidate's answer to an interview question."""
    fallback_score = min(100, len(answer.split()) * 2)  # crude: longer = more points
    fallback = {
        "star_score": {"situation": 15, "task": 15, "action": 15, "result": 10},
        "accuracy_score": fallback_score,
        "clarity_score": min(100, fallback_score + 10),
        "overall_score": min(100, fallback_score + 5),
        "strengths": ["Provided an answer"],
        "improvements": ["Add more specific examples", "Use STAR framework", "Include measurable results"],
        "ideal_answer_summary": question.get("ideal_answer_hint", "N/A"),
        "verdict": "Needs Work" if fallback_score < 50 else "Good",
    }

    if not GEMINI_API_KEY or not answer.strip():
        return fallback

    try:
        prompt = _EVAL_PROMPT.format(
            question=question.get("question", ""),
            q_type=question.get("type", "technical"),
            answer=answer[:1500],
            keywords=", ".join(question.get("expected_keywords", [])),
        )
        result = _gemini_generate(prompt, temperature=0.2)
        if isinstance(result, dict) and "overall_score" in result:
            return result
    except Exception:
        pass

    return fallback


# ─────────────────────────────────────────────
#  Main agent entry point
# ─────────────────────────────────────────────

def run_interview_agent(
    mode: str,
    profile: Dict[str, Any],
    job: Optional[Dict[str, Any]] = None,
    answers: Optional[List[Dict[str, Any]]] = None,
) -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
    """
    Run the interview agent.

    Args:
        mode: 'technical' | 'hr' | 'grill' | 'evaluate'
        profile: Student profile dict
        job: Optional job listing dict (for targeted questions)
        answers: List of {question_id, question, answer} dicts for evaluation mode

    Returns:
        (result_dict, agent_trace)
    """
    trace: List[Dict[str, Any]] = []
    session_id = str(uuid.uuid4())[:8]

    if mode == "evaluate" and answers:
        # Evaluation mode
        t0 = time.time()
        evaluations = []
        for item in answers:
            q = {
                "question": item.get("question", ""),
                "type": item.get("type", "technical"),
                "ideal_answer_hint": item.get("ideal_answer_hint", ""),
                "expected_keywords": item.get("expected_keywords", []),
            }
            eval_result = evaluate_answer(q, item.get("answer", ""))
            evaluations.append({
                "question_id": item.get("question_id", ""),
                "question": item.get("question", ""),
                "answer": item.get("answer", ""),
                "evaluation": eval_result,
            })

        avg_score = int(sum(e["evaluation"]["overall_score"] for e in evaluations) / max(len(evaluations), 1))

        trace.append({
            "agent": "InterviewAgent",
            "tool": "gemini_star_evaluator",
            "latency_ms": round((time.time() - t0) * 1000),
            "input": f"{len(evaluations)} answers to evaluate",
            "output": f"Average score: {avg_score}/100",
        })

        result = {
            "session_id": session_id,
            "mode": "evaluate",
            "evaluations": evaluations,
            "summary": {
                "average_score": avg_score,
                "total_questions": len(evaluations),
                "verdict": "Excellent" if avg_score >= 80 else ("Good" if avg_score >= 60 else ("Needs Work" if avg_score >= 40 else "Poor")),
            },
        }
        return result, trace

    else:
        # Question generation mode
        t0 = time.time()
        questions = generate_questions(mode, profile, job)
        trace.append({
            "agent": "InterviewAgent",
            "tool": f"gemini_{mode}_question_generator",
            "latency_ms": round((time.time() - t0) * 1000),
            "input": f"Mode: {mode}, Profile skills: {len(profile.get('skills', []))}",
            "output": f"Generated {len(questions)} {mode} questions",
        })

        result = {
            "session_id": session_id,
            "mode": mode,
            "questions": questions,
            "job_context": {
                "title": job.get("title", "General") if job else "General",
                "company": job.get("company", "Tech Company") if job else "Tech Company",
            },
            "instructions": {
                "technical": "Answer within 2-3 minutes. Focus on correctness and explanation.",
                "hr": "Use STAR format: Situation → Task → Action → Result.",
                "grill": "Be honest and specific. Vague answers will be challenged.",
            }.get(mode, "Answer clearly and concisely."),
        }
        return result, trace
