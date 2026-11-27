"""
rag/vector_store.py — Vector RAG engine for CareerPilot.

Embeds two corpora:
  (a) 24 tech-internship JDs (20 real + 4 scam/stale test listings)
  (b) Curated free YouTube / docs learning resources

Uses google-genai Gemini embeddings with cosine-similarity fallback
when FAISS is not installed or the API key is absent.
"""

from __future__ import annotations

import hashlib
import json
import math
import os
import time
from typing import Any, Dict, List, Optional, Tuple

from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env"))

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")

# ─────────────────────────────────────────────
#  Corpora — Job Descriptions
# ─────────────────────────────────────────────
JOB_LISTINGS: List[Dict[str, Any]] = [
    # ── REAL LISTINGS ────────────────────────────────────────────────────────
    {
        "id": "jd_001", "title": "Software Engineering Intern", "company": "Google",
        "type": "real",
        "skills": ["Python", "C++", "Data Structures", "Algorithms", "Git"],
        "description": (
            "Join Google as a SWE Intern. Work on large-scale distributed systems. "
            "Required: strong CS fundamentals, proficiency in Python or C++, "
            "experience with data structures and algorithms, collaborative mindset."
        ),
        "location": "Mountain View, CA (Hybrid)", "stipend": "$8,000/month",
        "posted_days_ago": 3, "apply_link": "https://careers.google.com/intern",
    },
    {
        "id": "jd_002", "title": "Machine Learning Intern", "company": "Meta",
        "type": "real",
        "skills": ["Python", "PyTorch", "Deep Learning", "SQL", "Statistics"],
        "description": (
            "Meta AI is hiring ML interns. You will work on recommendation systems "
            "and NLP models. Skills: PyTorch, Python, statistics, ML fundamentals."
        ),
        "location": "Menlo Park, CA", "stipend": "$9,000/month",
        "posted_days_ago": 7, "apply_link": "https://www.metacareers.com/intern",
    },
    {
        "id": "jd_003", "title": "Frontend Engineer Intern", "company": "Figma",
        "type": "real",
        "skills": ["React", "TypeScript", "CSS", "JavaScript", "WebGL"],
        "description": (
            "Build pixel-perfect UI at Figma. React, TypeScript, CSS expertise required. "
            "Familiarity with Canvas/WebGL a plus. Ship features used by millions of designers."
        ),
        "location": "San Francisco, CA", "stipend": "$7,500/month",
        "posted_days_ago": 5, "apply_link": "https://figma.com/careers",
    },
    {
        "id": "jd_004", "title": "Backend Engineering Intern", "company": "Stripe",
        "type": "real",
        "skills": ["Ruby", "Go", "Python", "REST APIs", "Databases", "Distributed Systems"],
        "description": (
            "Stripe Payments Infrastructure intern. Build reliable APIs serving "
            "millions of transactions. Skills: Go or Ruby, REST APIs, distributed systems."
        ),
        "location": "Remote-US", "stipend": "$8,500/month",
        "posted_days_ago": 10, "apply_link": "https://stripe.com/jobs",
    },
    {
        "id": "jd_005", "title": "Data Engineering Intern", "company": "Airbnb",
        "type": "real",
        "skills": ["Python", "Spark", "Hive", "SQL", "ETL", "Airflow"],
        "description": (
            "Airbnb data platform intern. Design and build data pipelines using Spark, "
            "Hive, and Airflow. Strong SQL and Python required."
        ),
        "location": "San Francisco, CA (Hybrid)", "stipend": "$7,000/month",
        "posted_days_ago": 14, "apply_link": "https://careers.airbnb.com",
    },
    {
        "id": "jd_006", "title": "iOS Development Intern", "company": "Apple",
        "type": "real",
        "skills": ["Swift", "SwiftUI", "Xcode", "UIKit", "Core Data"],
        "description": (
            "Apple iOS intern. Ship features for the App Store ecosystem. "
            "Required: Swift, SwiftUI, familiarity with Xcode and UIKit."
        ),
        "location": "Cupertino, CA", "stipend": "$8,200/month",
        "posted_days_ago": 2, "apply_link": "https://jobs.apple.com/intern",
    },
    {
        "id": "jd_007", "title": "Security Engineering Intern", "company": "Cloudflare",
        "type": "real",
        "skills": ["Python", "Rust", "Network Security", "TLS", "Cryptography"],
        "description": (
            "Cloudflare security intern. Work on DDoS mitigation and TLS improvements. "
            "Skills: Python or Rust, network protocols, cryptography basics."
        ),
        "location": "Austin, TX (Hybrid)", "stipend": "$7,800/month",
        "posted_days_ago": 6, "apply_link": "https://cloudflare.com/careers",
    },
    {
        "id": "jd_008", "title": "Platform Engineering Intern", "company": "Databricks",
        "type": "real",
        "skills": ["Scala", "Java", "Spark", "Kubernetes", "Cloud (AWS/GCP)"],
        "description": (
            "Databricks platform intern. Build lakehouse infrastructure. "
            "Required: Scala or Java, Spark, Kubernetes, cloud provider experience."
        ),
        "location": "San Francisco, CA", "stipend": "$9,500/month",
        "posted_days_ago": 8, "apply_link": "https://databricks.com/company/careers",
    },
    {
        "id": "jd_009", "title": "DevOps / SRE Intern", "company": "GitHub",
        "type": "real",
        "skills": ["Docker", "Kubernetes", "CI/CD", "Python", "Bash", "Terraform"],
        "description": (
            "GitHub SRE intern. Maintain CI/CD pipelines and automate toil. "
            "Docker, Kubernetes, Terraform, and scripting skills required."
        ),
        "location": "Remote", "stipend": "$7,200/month",
        "posted_days_ago": 11, "apply_link": "https://github.com/about/careers",
    },
    {
        "id": "jd_010", "title": "AI/LLM Research Intern", "company": "Anthropic",
        "type": "real",
        "skills": ["Python", "PyTorch", "Transformers", "RLHF", "Research"],
        "description": (
            "Anthropic research intern for Constitutional AI & RLHF. "
            "PhD/MS students preferred. Strong Python, PyTorch, and ML research background."
        ),
        "location": "San Francisco, CA", "stipend": "$10,000/month",
        "posted_days_ago": 1, "apply_link": "https://anthropic.com/careers",
    },
    {
        "id": "jd_011", "title": "Full-Stack Engineer Intern", "company": "Notion",
        "type": "real",
        "skills": ["React", "Node.js", "TypeScript", "PostgreSQL", "GraphQL"],
        "description": (
            "Notion full-stack intern. Build editor and collaboration features. "
            "React, TypeScript, Node.js, PostgreSQL required. GraphQL a plus."
        ),
        "location": "San Francisco, CA", "stipend": "$7,600/month",
        "posted_days_ago": 9, "apply_link": "https://notion.so/careers",
    },
    {
        "id": "jd_012", "title": "Data Science Intern", "company": "Spotify",
        "type": "real",
        "skills": ["Python", "R", "SQL", "A/B Testing", "Statistics", "BigQuery"],
        "description": (
            "Spotify data science intern. Run experiments on recommendation algorithms. "
            "Strong stats, Python/R, SQL, BigQuery, A/B testing experience required."
        ),
        "location": "New York, NY", "stipend": "$7,000/month",
        "posted_days_ago": 15, "apply_link": "https://spotify.com/jobs",
    },
    {
        "id": "jd_013", "title": "Android Development Intern", "company": "Duolingo",
        "type": "real",
        "skills": ["Kotlin", "Android SDK", "Jetpack Compose", "MVVM", "REST APIs"],
        "description": (
            "Duolingo Android intern. Build gamified language-learning features. "
            "Required: Kotlin, Jetpack Compose, Android SDK, MVVM architecture."
        ),
        "location": "Pittsburgh, PA (Hybrid)", "stipend": "$6,800/month",
        "posted_days_ago": 20, "apply_link": "https://duolingo.com/careers",
    },
    {
        "id": "jd_014", "title": "Blockchain / Web3 Intern", "company": "Coinbase",
        "type": "real",
        "skills": ["Solidity", "Ethereum", "Web3.js", "Python", "Smart Contracts"],
        "description": (
            "Coinbase Web3 intern. Build smart contracts and DeFi tooling. "
            "Required: Solidity, Ethereum, Web3.js, understanding of blockchain primitives."
        ),
        "location": "Remote", "stipend": "$8,000/month",
        "posted_days_ago": 12, "apply_link": "https://coinbase.com/careers",
    },
    {
        "id": "jd_015", "title": "Product Analytics Intern", "company": "LinkedIn",
        "type": "real",
        "skills": ["SQL", "Python", "Tableau", "Excel", "Product Metrics"],
        "description": (
            "LinkedIn product analytics intern. Measure feature impact and funnel metrics. "
            "SQL, Python, Tableau, and strong analytical thinking required."
        ),
        "location": "Sunnyvale, CA (Hybrid)", "stipend": "$6,500/month",
        "posted_days_ago": 18, "apply_link": "https://linkedin.com/careers",
    },
    {
        "id": "jd_016", "title": "Embedded Systems Intern", "company": "Tesla",
        "type": "real",
        "skills": ["C", "C++", "RTOS", "CAN Bus", "Embedded Linux"],
        "description": (
            "Tesla embedded firmware intern for Autopilot. "
            "Required: C/C++, RTOS, CAN Bus, Embedded Linux experience."
        ),
        "location": "Palo Alto, CA", "stipend": "$8,800/month",
        "posted_days_ago": 4, "apply_link": "https://tesla.com/careers",
    },
    {
        "id": "jd_017", "title": "Cloud Infrastructure Intern", "company": "AWS",
        "type": "real",
        "skills": ["Python", "AWS Services", "Terraform", "Linux", "Networking"],
        "description": (
            "AWS cloud infra intern. Work on EC2, S3, or VPC internals. "
            "Required: Python, AWS services, Terraform, Linux, networking fundamentals."
        ),
        "location": "Seattle, WA", "stipend": "$9,200/month",
        "posted_days_ago": 7, "apply_link": "https://aws.amazon.com/careers",
    },
    {
        "id": "jd_018", "title": "NLP / Generative AI Intern", "company": "Cohere",
        "type": "real",
        "skills": ["Python", "LLMs", "Fine-tuning", "RAG", "HuggingFace", "PyTorch"],
        "description": (
            "Cohere generative AI intern. Work on RAG pipelines and fine-tuning LLMs. "
            "Required: Python, PyTorch, HuggingFace, understanding of transformer architectures."
        ),
        "location": "Toronto, ON (Remote OK)", "stipend": "$7,500/month",
        "posted_days_ago": 3, "apply_link": "https://cohere.com/about/careers",
    },
    {
        "id": "jd_019", "title": "QA / SDET Intern", "company": "Atlassian",
        "type": "real",
        "skills": ["Python", "Selenium", "Pytest", "CI/CD", "JIRA API"],
        "description": (
            "Atlassian SDET intern. Build automated test suites for Jira and Confluence. "
            "Required: Python, Selenium/Playwright, Pytest, CI/CD pipelines."
        ),
        "location": "Sydney, AUS (Remote OK)", "stipend": "$6,000/month",
        "posted_days_ago": 22, "apply_link": "https://atlassian.com/company/careers",
    },
    {
        "id": "jd_020", "title": "AR/VR Engineering Intern", "company": "Meta Reality Labs",
        "type": "real",
        "skills": ["C++", "Unity", "OpenXR", "3D Math", "Computer Vision"],
        "description": (
            "Meta Reality Labs intern on AR/VR runtime. "
            "Required: C++, Unity or Unreal, OpenXR, 3D math, computer vision basics."
        ),
        "location": "Redmond, WA", "stipend": "$9,000/month",
        "posted_days_ago": 6, "apply_link": "https://www.metacareers.com/intern",
    },
    # ── SCAM / STALE TEST LISTINGS ──────────────────────────────────────────
    {
        "id": "jd_scam_01", "title": "Remote Data Entry Intern — EARN $500/hr!", "company": "CryptoJobHub LLC",
        "type": "scam",
        "skills": ["Typing", "Internet"],
        "description": (
            "No experience needed! Work from home. Earn $500/hr just entering data. "
            "Send $50 processing fee to get your starter kit. Bitcoin preferred."
        ),
        "location": "Anywhere", "stipend": "$500/hour (!!)",
        "posted_days_ago": 180, "apply_link": "http://bit.ly/totallylegit-job",
        "red_flags": [
            "Requests upfront payment ($50 fee)",
            "Unrealistic pay ($500/hr for data entry)",
            "Vague company with no verifiable presence",
            "URL is a suspicious bit.ly redirect",
            "Posted 180 days ago (stale)",
        ],
    },
    {
        "id": "jd_scam_02", "title": "AI Prompt Engineer — $200/hr WFH No Experience",
        "company": "RemoteWorkHub (unverified)",
        "type": "scam",
        "skills": ["ChatGPT", "Typing"],
        "description": (
            "Just chat with AI and earn $200/hr! No degree needed. "
            "DM us on Telegram to get started immediately. No interview required."
        ),
        "location": "Remote", "stipend": "$200/hour",
        "posted_days_ago": 95, "apply_link": "https://t.me/remoteworkhub_scam",
        "red_flags": [
            "Recruits via Telegram with no official process",
            "No interview or vetting process",
            "Pay is 10x market rate for the role",
            "No company registration or LinkedIn presence",
            "Stale listing (95 days old)",
        ],
    },
    {
        "id": "jd_scam_03", "title": "Software Developer Intern — Immediate Hire",
        "company": "TechSolutions India Pvt. Ltd. (fake)",
        "type": "scam",
        "skills": ["HTML", "MS Office"],
        "description": (
            "We are hiring 500 interns urgently! Stipend: ₹50,000/month. "
            "Pay ₹2,000 registration fee. Certificate provided. No technical skills needed."
        ),
        "location": "India (Remote)", "stipend": "₹50,000/month",
        "posted_days_ago": 210, "apply_link": "http://techsolutionsfake.xyz/register",
        "red_flags": [
            "Upfront registration fee (₹2,000)",
            "Hiring 500 interns simultaneously (implausible scale)",
            "No technical skills required for a 'software developer' role",
            ".xyz domain with no HTTPS",
            "Extremely stale listing (210 days old)",
        ],
    },
    {
        "id": "jd_scam_04", "title": "Crypto Trading Intern — Learn & Earn",
        "company": "BitProfit Academy (unregistered)",
        "type": "scam",
        "skills": ["Internet", "Smartphone"],
        "description": (
            "Learn crypto trading and earn 300% returns guaranteed! "
            "Sign up with our referral link and recruit 3 friends to unlock your stipend."
        ),
        "location": "Online", "stipend": "Commission-based (MLM structure)",
        "posted_days_ago": 150, "apply_link": "https://bitprofit.fake/ref=scam",
        "red_flags": [
            "MLM/pyramid recruitment structure (recruit 3 friends)",
            "Guarantees investment returns (illegal in most jurisdictions)",
            "No verifiable company registration",
            "Commission-only with no base stipend",
            "150 days stale listing",
        ],
    },
]

# ─────────────────────────────────────────────
#  Corpora — Learning Resources
# ─────────────────────────────────────────────
LEARNING_RESOURCES: List[Dict[str, Any]] = [
    {"id": "lr_001", "topic": "Python", "title": "Python Full Course for Beginners",
     "platform": "YouTube", "channel": "freeCodeCamp", "url": "https://youtu.be/rfscVS0vtbw",
     "duration": "4.5 hours", "level": "beginner",
     "description": "Complete Python course covering syntax, OOP, file I/O, and projects."},
    {"id": "lr_002", "topic": "Data Structures & Algorithms", "title": "Neetcode 150 — LeetCode Patterns",
     "platform": "YouTube", "channel": "NeetCode", "url": "https://neetcode.io/",
     "duration": "Self-paced", "level": "intermediate",
     "description": "Curated 150-problem list covering arrays, trees, graphs, DP with video explanations."},
    {"id": "lr_003", "topic": "Machine Learning", "title": "Machine Learning Specialization",
     "platform": "Coursera (free audit)", "channel": "Andrew Ng / DeepLearning.AI",
     "url": "https://www.coursera.org/specializations/machine-learning-introduction",
     "duration": "3 months", "level": "intermediate",
     "description": "Supervised/unsupervised learning, neural networks, recommender systems."},
    {"id": "lr_004", "topic": "React", "title": "React Full Course 2024",
     "platform": "YouTube", "channel": "Dave Gray",
     "url": "https://youtu.be/RVFAyFWO4go",
     "duration": "9 hours", "level": "intermediate",
     "description": "React hooks, context, routing, state management from scratch."},
    {"id": "lr_005", "topic": "System Design", "title": "System Design Interview — An Insider's Guide",
     "platform": "Book + YouTube", "channel": "ByteByteGo",
     "url": "https://www.youtube.com/@ByteByteGo",
     "duration": "Self-paced", "level": "advanced",
     "description": "URL shortener, Twitter, Netflix — patterns for designing scalable systems."},
    {"id": "lr_006", "topic": "SQL", "title": "SQL Tutorial — Full Database Course for Beginners",
     "platform": "YouTube", "channel": "freeCodeCamp",
     "url": "https://youtu.be/HXV3zeQKqGY",
     "duration": "4 hours", "level": "beginner",
     "description": "Covers DDL, DML, joins, subqueries, indexes, and stored procedures."},
    {"id": "lr_007", "topic": "Docker & Kubernetes", "title": "Docker and Kubernetes: The Complete Guide",
     "platform": "YouTube", "channel": "TechWorld with Nana",
     "url": "https://www.youtube.com/@TechWorldwithNana",
     "duration": "5 hours", "level": "intermediate",
     "description": "Containers, images, volumes, K8s pods, deployments, services."},
    {"id": "lr_008", "topic": "PyTorch", "title": "PyTorch for Deep Learning — Full Course",
     "platform": "YouTube", "channel": "freeCodeCamp",
     "url": "https://youtu.be/V_xro1bcAuA",
     "duration": "25 hours", "level": "intermediate",
     "description": "Tensors, autograd, CNNs, RNNs, transformers, model deployment."},
    {"id": "lr_009", "topic": "LLMs & RAG", "title": "LangChain & RAG Full Tutorial",
     "platform": "YouTube", "channel": "Sam Witteveen",
     "url": "https://www.youtube.com/playlist?list=PL8motc6AQftk1Bs42EW45kwYbyJ4jOh",
     "duration": "Self-paced", "level": "advanced",
     "description": "Build RAG pipelines, agents, memory, tools using LangChain and Gemini."},
    {"id": "lr_010", "topic": "TypeScript", "title": "TypeScript Full Course for Beginners",
     "platform": "YouTube", "channel": "Dave Gray",
     "url": "https://youtu.be/30LWjhZzg50",
     "duration": "8 hours", "level": "beginner",
     "description": "Types, interfaces, generics, decorators, and integration with React."},
    {"id": "lr_011", "topic": "Kubernetes", "title": "Kubernetes Documentation",
     "platform": "Official Docs", "channel": "kubernetes.io",
     "url": "https://kubernetes.io/docs/home/",
     "duration": "Self-paced", "level": "intermediate",
     "description": "Official K8s documentation — concepts, tasks, tutorials, reference."},
    {"id": "lr_012", "topic": "FastAPI", "title": "FastAPI Official Tutorial",
     "platform": "Official Docs", "channel": "tiangolo",
     "url": "https://fastapi.tiangolo.com/tutorial/",
     "duration": "Self-paced", "level": "intermediate",
     "description": "Build production-ready REST APIs with Python type hints and async."},
    {"id": "lr_013", "topic": "Git & GitHub", "title": "Git and GitHub for Beginners — Crash Course",
     "platform": "YouTube", "channel": "freeCodeCamp",
     "url": "https://youtu.be/RGOj5yH7evk",
     "duration": "1 hour", "level": "beginner",
     "description": "Commits, branches, pull requests, merge conflicts, GitHub workflow."},
    {"id": "lr_014", "topic": "Rust", "title": "The Rust Programming Language (The Book)",
     "platform": "Official Docs", "channel": "rust-lang.org",
     "url": "https://doc.rust-lang.org/book/",
     "duration": "Self-paced", "level": "intermediate",
     "description": "Ownership, lifetimes, traits, concurrency — official Rust learning resource."},
    {"id": "lr_015", "topic": "Competitive Programming", "title": "USACO Guide",
     "platform": "Website", "channel": "USACO",
     "url": "https://usaco.guide/",
     "duration": "Self-paced", "level": "advanced",
     "description": "Structured CP curriculum from Bronze to Platinum, with editorial solutions."},
    {"id": "lr_016", "topic": "Statistics", "title": "Statistics for Data Science Full Course",
     "platform": "YouTube", "channel": "StatQuest with Josh Starmer",
     "url": "https://www.youtube.com/@statquest",
     "duration": "Self-paced", "level": "beginner",
     "description": "Probability, distributions, hypothesis testing, PCA, regression — visually."},
    {"id": "lr_017", "topic": "Solidity / Web3", "title": "Solidity, Blockchain, and Smart Contract Course",
     "platform": "YouTube", "channel": "freeCodeCamp / Patrick Collins",
     "url": "https://youtu.be/M576WGiDBdQ",
     "duration": "16 hours", "level": "intermediate",
     "description": "Full Solidity course: ERC-20, NFTs, DeFi, Hardhat, Chainlink."},
    {"id": "lr_018", "topic": "CS Fundamentals", "title": "CS50x — Introduction to Computer Science",
     "platform": "edX (free)", "channel": "Harvard",
     "url": "https://cs50.harvard.edu/x/",
     "duration": "12 weeks", "level": "beginner",
     "description": "C, Python, SQL, HTML/CSS/JS, algorithms — the most popular CS course online."},
    {"id": "lr_019", "topic": "Cloud (AWS)", "title": "AWS Cloud Practitioner Essentials",
     "platform": "AWS Training (free)", "channel": "AWS",
     "url": "https://aws.amazon.com/training/digital/aws-cloud-practitioner-essentials/",
     "duration": "6 hours", "level": "beginner",
     "description": "Core AWS services, pricing, security, architecture for the CLF-C02 exam."},
    {"id": "lr_020", "topic": "Interview Prep", "title": "Tech Interview Handbook",
     "platform": "Website", "channel": "Yangshun Tay",
     "url": "https://www.techinterviewhandbook.org/",
     "duration": "Self-paced", "level": "intermediate",
     "description": "Resume, coding prep, behavioral, system design — end-to-end interview guide."},
]

# ─────────────────────────────────────────────
#  Embedding & Similarity
# ─────────────────────────────────────────────

def _cosine_similarity(a: List[float], b: List[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(x * x for x in b))
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return dot / (norm_a * norm_b)


def _keyword_embedding(text: str, vocab_size: int = 128) -> List[float]:
    """Deterministic keyword-based pseudo-embedding for offline fallback."""
    words = text.lower().split()
    vec = [0.0] * vocab_size
    for word in words:
        idx = int(hashlib.md5(word.encode()).hexdigest(), 16) % vocab_size
        vec[idx] += 1.0
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [v / norm for v in vec]


_embedding_cache: Dict[str, List[float]] = {}


def _get_embedding(text: str) -> List[float]:
    """Get Gemini embedding or fall back to keyword embedding."""
    if text in _embedding_cache:
        return _embedding_cache[text]

    if GEMINI_API_KEY:
        try:
            import google.generativeai as genai
            genai.configure(api_key=GEMINI_API_KEY)
            result = genai.embed_content(
                model="models/text-embedding-004",
                content=text,
                task_type="retrieval_query",
            )
            vec = result["embedding"]
            _embedding_cache[text] = vec
            return vec
        except Exception:
            pass

    # Fallback
    vec = _keyword_embedding(text)
    _embedding_cache[text] = vec
    return vec


# Pre-build corpus embeddings
_job_embeddings: Dict[str, List[float]] = {}
_resource_embeddings: Dict[str, List[float]] = {}


def _build_job_text(jd: Dict[str, Any]) -> str:
    return f"{jd['title']} {jd['company']} {jd['description']} {' '.join(jd.get('skills', []))}"


def _build_resource_text(r: Dict[str, Any]) -> str:
    return f"{r['topic']} {r['title']} {r['description']} {r.get('platform', '')}"


def _ensure_corpus_built() -> None:
    if not _job_embeddings:
        for jd in JOB_LISTINGS:
            _job_embeddings[jd["id"]] = _get_embedding(_build_job_text(jd))
    if not _resource_embeddings:
        for r in LEARNING_RESOURCES:
            _resource_embeddings[r["id"]] = _get_embedding(_build_resource_text(r))


# ─────────────────────────────────────────────
#  Public API
# ─────────────────────────────────────────────

def search_jobs(query: str, top_k: int = 10) -> List[Dict[str, Any]]:
    """
    Semantic search over job listings.
    Returns top_k jobs sorted by cosine similarity to query.
    """
    _ensure_corpus_built()
    q_emb = _get_embedding(query)

    scored = []
    for jd in JOB_LISTINGS:
        sim = _cosine_similarity(q_emb, _job_embeddings[jd["id"]])
        scored.append((sim, jd))

    scored.sort(key=lambda x: x[0], reverse=True)
    results = []
    for sim, jd in scored[:top_k]:
        entry = dict(jd)
        entry["similarity_score"] = round(sim, 4)
        results.append(entry)
    return results


def search_resources(query: str, top_k: int = 5) -> List[Dict[str, Any]]:
    """
    Semantic search over learning resources.
    Returns top_k resources sorted by cosine similarity.
    """
    _ensure_corpus_built()
    q_emb = _get_embedding(query)

    scored = []
    for r in LEARNING_RESOURCES:
        sim = _cosine_similarity(q_emb, _resource_embeddings[r["id"]])
        scored.append((sim, r))

    scored.sort(key=lambda x: x[0], reverse=True)
    results = []
    for sim, r in scored[:top_k]:
        entry = dict(r)
        entry["similarity_score"] = round(sim, 4)
        results.append(entry)
    return results


def get_all_jobs() -> List[Dict[str, Any]]:
    return list(JOB_LISTINGS)


def get_all_resources() -> List[Dict[str, Any]]:
    return list(LEARNING_RESOURCES)
