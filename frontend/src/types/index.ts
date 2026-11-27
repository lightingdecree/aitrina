// ─── Agent Trace ────────────────────────────────────────────────────────────
export interface AgentTraceItem {
  agent: string;
  tool: string;
  latency_ms: number;
  input: string;
  output: string;
  error?: boolean;
}

// ─── Profile ─────────────────────────────────────────────────────────────────
export interface Education {
  degree: string;
  institution: string;
  year: string;
  gpa: string;
}

export interface Experience {
  title: string;
  company: string;
  duration: string;
  bullets: string[];
}

export interface Project {
  name: string;
  tech_stack: string[];
  description: string;
  impact: string;
}

export interface GitHubAnalysis {
  tech_stack: string[];
  language_distribution: Record<string, number>;
  total_repos: number;
  total_stars: number;
  total_forks: number;
  total_size_kb: number;
  all_topics: string[];
  complexity_score: number;
  impact_score: number;
  summary: string;
}

export interface GitHubRepo {
  name: string;
  description: string;
  language: string;
  stars: number;
  forks: number;
  open_issues: number;
  url: string;
  topics: string[];
  size_kb: number;
  updated_at: string;
  fork: boolean;
}

export interface Profile {
  name: string;
  email: string;
  phone: string;
  github_username: string;
  linkedin: string;
  skills: string[];
  education: Education[];
  experience: Experience[];
  projects: Project[];
  certifications: string[];
  resume_text?: string;
  github_repos: GitHubRepo[];
  github_analysis: Partial<GitHubAnalysis>;
}

// ─── Jobs ────────────────────────────────────────────────────────────────────
export interface JobMatch {
  id: string;
  title: string;
  company: string;
  location: string;
  stipend: string;
  skills_required: string[];
  apply_link: string;
  posted_days_ago: number;
  trust_score: number;
  red_flags: string[];
  similarity_score: number;
  match_score: number;
  matched_skills: string[];
  missing_skills: string[];
  match_summary: string;
  recommendation: 'Apply' | 'Consider' | 'Skip' | 'Avoid';
}

// ─── Gaps ────────────────────────────────────────────────────────────────────
export interface GapItem {
  id: string;
  skill: string;
  frequency: number;
  urgency: 'High' | 'Medium' | 'Low';
  jobs_requiring: string[];
}

// ─── Roadmap ─────────────────────────────────────────────────────────────────
export interface DailyTask {
  day: string;
  task: string;
  resource_url: string;
  duration_min: number;
}

export interface WeekResource {
  title: string;
  url: string;
  platform: string;
}

export interface WeekItem {
  week: number;
  theme: string;
  focus_skills: string[];
  daily_tasks: DailyTask[];
  checkpoint: string;
  resources: WeekResource[];
}

export interface MicroPhase {
  phase: string;
  hours: number;
  tasks: string[];
}

export interface MicroProject {
  title: string;
  tagline: string;
  tech_stack: string[];
  why_this_matters: string;
  hours_estimate: number;
  phases: MicroPhase[];
  deliverables: string[];
  resume_bullet: string;
  resources: Array<{ title: string; url: string }>;
}

// ─── Interview ────────────────────────────────────────────────────────────────
export interface InterviewQuestion {
  id: string;
  type: 'technical' | 'hr' | 'grill';
  difficulty: 'easy' | 'medium' | 'hard';
  question: string;
  topic?: string;
  expected_keywords?: string[];
  ideal_answer_hint?: string;
  framework?: string;
  what_they_look_for?: string;
  why_this_is_tough?: string;
  trap?: string;
}

export interface StarScore {
  situation: number;
  task: number;
  action: number;
  result: number;
}

export interface AnswerEvaluation {
  star_score: StarScore;
  accuracy_score: number;
  clarity_score: number;
  overall_score: number;
  strengths: string[];
  improvements: string[];
  ideal_answer_summary: string;
  verdict: 'Excellent' | 'Good' | 'Needs Work' | 'Poor';
}

export interface EvaluationItem {
  question_id: string;
  question: string;
  answer: string;
  evaluation: AnswerEvaluation;
}

export interface InterviewResult {
  session_id: string;
  mode: string;
  questions?: InterviewQuestion[];
  evaluations?: EvaluationItem[];
  summary?: {
    average_score: number;
    total_questions: number;
    verdict: string;
  };
  job_context?: { title: string; company: string };
  instructions?: string;
  total_latency_ms?: number;
}

// ─── Application / Kanban ─────────────────────────────────────────────────────
export interface ApplicationPackage {
  job_id: string;
  job_title: string;
  company: string;
  apply_link: string;
  resume_bullets: string[];
  cover_letter: string;
  cold_dm: string;
  created_at: string;
  status: string;
}

export interface ApprovalItem {
  id: string;
  job_id: string;
  job_title: string;
  company: string;
  trust_score: number;
  match_score: number;
  apply_link: string;
  package: ApplicationPackage;
  queued_at: string;
  approved: boolean | null;
  reviewed_at: string | null;
}

export interface KanbanColumn {
  id: string;
  job_title: string;
  company: string;
  trust_score: number;
  status: string;
  added_at: string;
  moved_at?: string;
}

export interface KanbanBoard {
  wishlist: KanbanColumn[];
  applied: KanbanColumn[];
  interview: KanbanColumn[];
  offer: KanbanColumn[];
  rejected: KanbanColumn[];
}

// ─── API Responses ────────────────────────────────────────────────────────────
export interface ApiResponse<T> {
  result: T;
  agent_trace: AgentTraceItem[];
}

export interface DemoProfileResult {
  profile: Profile;
  matched_jobs: JobMatch[];
  gaps: GapItem[];
  roadmap: WeekItem[];
  micro_project: MicroProject | null;
  total_jobs: number;
  scam_jobs_detected: number;
  total_latency_ms: number;
  note?: string;
}

export interface ScoutResult {
  matched_jobs: JobMatch[];
  gaps: GapItem[];
  total_jobs: number;
  real_jobs: number;
  scam_jobs_flagged: number;
  total_latency_ms: number;
  fallback?: boolean;
}

export interface ProfileResult {
  profile: Profile;
  total_latency_ms?: number;
  fallback?: boolean;
}

export interface GapResult {
  gaps: GapItem[];
  total_gaps: number;
}

export interface RoadmapResult {
  roadmap: WeekItem[];
  micro_project: MicroProject | null;
  weeks: number;
  total_latency_ms: number;
  fallback?: boolean;
}

export interface MicroProjectResult {
  micro_project: MicroProject | null;
  skill: string;
  total_latency_ms: number;
  fallback?: boolean;
}

export interface ScoutLoopResult {
  action: string;
  new_items: number;
  approval_queue: ApprovalItem[];
  kanban: KanbanBoard;
  total_latency_ms: number;
}

export interface ApproveResult {
  action: string;
  item_id: string;
  approved: boolean;
  item: ApprovalItem | null;
  kanban: KanbanBoard;
  total_latency_ms: number;
  fallback?: boolean;
}

export interface KanbanResult {
  kanban: KanbanBoard;
  total_items: number;
  columns: Record<string, number>;
}

export interface KanbanMoveResult {
  success: boolean;
  item_id: string;
  to_column: string;
  kanban: KanbanBoard;
}
