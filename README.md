# Λitrina — The Autonomous Career Agent

**Problem Statement:** CareerPilot — *From student profile to career-ready.*  
**Hackathon:** RAG-A-THON: The Agentic AI Hackathon (B/STACK, BST Tech Club • Nov 27–28, 2026)  
**Team:** **Coderarmy**

- **Live Prototype:** https://aitrina.vercel.app
- **Live Backend API & Swagger Docs:** https://aitina-backend.onrender.com/docs
- **Presentation (PPT):** https://docs.google.com/presentation/d/1NR65fRjSt4xGsMNU0V5UrMGrbjXqQ4D8bSRJ9jVrD_I/edit

## 1. Problem & Solution

### The Problem
Students preparing for internships and placements face four recurring blockers:
1. **Keyword-blind job boards** that match job titles instead of verified projects and real technical depth.
2. **Hidden skill gaps** where job descriptions don't clearly separate must-have skills from nice-to-haves.
3. **Ghost jobs and internship scams** (stale listings, vague descriptions, and pay-to-intern traps).
4. **Generic chatbots and manual outreach** that neither grill resume claims nor help students draft tailored applications safely.

### Our Solution: Aitrina
**Aitrina** (*Analyze → Prepare → Apply*) is a full-stack, multi-agent, RAG-powered autonomous career copilot that guides students end-to-end:
- **Multi-Source Profile Analyzer:** Parses resume PDFs (pypdf), fetches live GitHub repositories via the GitHub REST API, and combines LinkedIn summaries into verified tech stacks, project complexity ratings, and impact metrics.
- **Smart RAG Opportunity Retriever & Scam Detector:** Embeds the student profile, retrieves semantically matched internships via cosine similarity vector search, assigns a **0–100% Trust Score** with explicit scam red flags, and builds a visual **JD vs. Profile Gap Matrix**.
- **Adaptive Learning Roadmap & 1-Weekend Micro-Project Generator:** Uses a RAG learning-resources store to build week-by-week checklists and generates concrete **48-hour micro-project specs** (goal, folder structure, hour-by-hour plan, resume bullet) for any missing skill.
- **Voice-Enabled Mock Interviewer ("Resume Grill Mode"):** Conducts Technical, HR, and Resume Claim Grill interviews via browser Speech-to-Text and Text-to-Speech, scoring answers on **Technical Accuracy**, **Clarity**, and **STAR Structure**.
- **Autonomous Scout, Packager, Human-in-the-Loop Approval Queue & Kanban:** Autonomously scouts and filters matches, drafts tailored resume bullets, custom cover letters, and recruiter cold DMs, **pauses for mandatory human approval (Rule 6)**, and tracks applications across a 5-stage Kanban board (Discovered → Draft Ready → Applied → Interviewing → Offer) with follow-up reminders.
- **Live "Agent Brain" Execution Trace:** Collapsible slide-over drawer streaming real-time agent handoffs, tools called, latency (ms), and expandable I/O summaries.

## 2. Architecture & How It Works

    Next.js Frontend (Vercel)  <-- REST API (JSON + agent_trace) -->  FastAPI Backend (Render)
      ├── 5-Step Guided Journey UI                                      ├── /agents/profile_agent.py (PDF + GitHub API)
      ├── Collapsible "Agent Brain" Drawer                              ├── /agents/scout_agent.py (RAG + Scam + Gap Matrix)
      ├── Voice Interviewer (Web Speech API)                            ├── /agents/roadmap_agent.py (RAG Roadmap + 48h Spec)
      └── HITL Approval Queue & Kanban Board                            ├── /agents/interview_agent.py (Grill Mode + STAR)
                                                                        ├── /agents/application_agent.py (Scout + HITL + Kanban)
                                                                        ├── /rag/vector_store.py (Gemini Embeddings + Cosine RAG)
                                                                        └── /memory.py (Thread-Safe Shared Agent Memory)

Every backend endpoint returns both the structured result and an agent_trace array (agent, tool, latency_ms, input, output) so judges and users can inspect multi-agent reasoning in real time.

## 3. Tech Stack & Full Disclosures (Rule 5)

| Category | Tools / Models / Datasets Used | Purpose |
| :--- | :--- | :--- |
| **Frontend** | Next.js 14 (App Router), React, TypeScript, Tailwind CSS, Lucide Icons | Light-mode responsive UI, 5-step Journey bar, drawers, Kanban |
| **Backend** | Python 3.12, FastAPI, Uvicorn, Pydantic, pypdf, httpx, python-dotenv | Multi-agent REST API, PDF parsing, thread-safe shared memory |
| **AI Models & Embeddings** | Google Gemini API & text-embedding-004 (google-generativeai) | Multi-agent reasoning, evaluation, drafting, and vector embeddings |
| **RAG & Vector Search** | Custom Cosine-Similarity Vector Store (backend/rag/vector_store.py) | Semantic retrieval over job descriptions and learning resources |
| **External APIs** | GitHub Public REST API, Browser Web Speech API (STT & TTS) | Live repository verification and voice-enabled mock interviews |
| **Datasets** | Curated Tech Internship Corpus (20 real + 4 scam/stale test cases); Curated Free Learning Resources KB (YouTube & official docs) | Grounded RAG retrieval and scam-detector evaluation |
| **Dev Tools & Hosting** | Google Antigravity IDE, Git & GitHub, Render (Backend), Vercel (Frontend) | Agentic development, version control, and live cloud deployment |

## 4. How to Set Up & Run Locally

### Prerequisites
- Python 3.12+
- Node.js 18+ and npm
- Google Gemini API key

### 1. Clone the Repository

    git clone https://github.com/lightingdecree/careerpilot-ragathon-.git
    cd careerpilot-ragathon-

### 2. Run the Backend (FastAPI)

    cd backend
    python3 -m venv venv
    source venv/bin/activate
    pip install -r requirements.txt
    echo "GEMINI_API_KEY=your_gemini_api_key_here" > .env
    uvicorn main:app --reload --port 8000

API docs will be available at http://localhost:8000/docs.

### 3. Run the Frontend (Next.js)

    cd frontend
    npm install
    npm run dev

Open http://localhost:3000 and click **Load Demo Student Profile** for a 1-click walkthrough.

## 5. Team Coderarmy

- **Juneid Shaikh** *(Team Leader)*
- **Chiranth C R**
- **Vijayendra Santosh Abbigeri**
- **Abyudhay H A**
- **Vipul Tiwari**
- **Bikkasani Sneha Sravanth Ashok**
