import type {
  ApiResponse,
  DemoProfileResult,
  ProfileResult,
  ScoutResult,
  GapResult,
  RoadmapResult,
  MicroProjectResult,
  InterviewResult,
  ScoutLoopResult,
  ApproveResult,
  KanbanResult,
  KanbanMoveResult,
} from '@/types';

const BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? 'http://localhost:8000';

function normalizeResponse<T>(data: Partial<ApiResponse<T>> | null | undefined): ApiResponse<T> {
  return {
    result: (data?.result ?? {}) as T,
    agent_trace: Array.isArray(data?.agent_trace) ? data.agent_trace : [],
  };
}

async function apiFetch<T>(
  path: string,
  options?: RequestInit,
): Promise<ApiResponse<T>> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options?.headers },
    ...options,
  });
  if (!res.ok) {
    throw new Error(`API error ${res.status}: ${res.statusText}`);
  }
  const json = (await res.json()) as Partial<ApiResponse<T>>;
  return normalizeResponse<T>(json);
}

// ── Health ────────────────────────────────────────────────────────────────────
export async function checkHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${BASE_URL}/health`, { cache: 'no-store' });
    return res.ok;
  } catch {
    return false;
  }
}

// ── Demo Profile ──────────────────────────────────────────────────────────────
export function getDemoProfile(): Promise<ApiResponse<DemoProfileResult>> {
  return apiFetch<DemoProfileResult>('/api/demo-profile', {
    method: 'GET',
    cache: 'no-store',
  });
}

// ── Profile ───────────────────────────────────────────────────────────────────
export async function uploadProfile(
  file: File | null,
  githubUsername: string,
  resumeText: string,
): Promise<ApiResponse<ProfileResult>> {
  const form = new FormData();
  if (file) form.append('resume', file);
  if (githubUsername) form.append('github_username', githubUsername);
  if (resumeText) form.append('resume_text', resumeText);

  const res = await fetch(`${BASE_URL}/api/profile`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    throw new Error(`API error ${res.status}: ${res.statusText}`);
  }
  const json = (await res.json()) as Partial<ApiResponse<ProfileResult>>;
  return normalizeResponse<ProfileResult>(json);
}

// ── Scout ─────────────────────────────────────────────────────────────────────
export function scoutJobs(
  githubUsername?: string,
  forceRefresh = false,
): Promise<ApiResponse<ScoutResult>> {
  return apiFetch<ScoutResult>('/api/scout', {
    method: 'POST',
    body: JSON.stringify({ github_username: githubUsername ?? null, force_refresh: forceRefresh }),
  });
}

// ── Gap ───────────────────────────────────────────────────────────────────────
export function getGaps(): Promise<ApiResponse<GapResult>> {
  return apiFetch<GapResult>('/api/gap', { method: 'GET', cache: 'no-store' });
}

// ── Roadmap ───────────────────────────────────────────────────────────────────
export function generateRoadmap(
  generateMicro = true,
): Promise<ApiResponse<RoadmapResult>> {
  return apiFetch<RoadmapResult>('/api/roadmap', {
    method: 'POST',
    body: JSON.stringify({ generate_micro: generateMicro }),
  });
}

// ── Micro-Project ─────────────────────────────────────────────────────────────
export function generateMicroProject(
  skill?: string,
): Promise<ApiResponse<MicroProjectResult>> {
  return apiFetch<MicroProjectResult>('/api/micro-project', {
    method: 'POST',
    body: JSON.stringify({ skill: skill ?? null }),
  });
}

// ── Interview ─────────────────────────────────────────────────────────────────
export function getInterviewQuestions(
  mode: 'technical' | 'hr' | 'grill',
  jobId?: string,
): Promise<ApiResponse<InterviewResult>> {
  return apiFetch<InterviewResult>('/api/interview', {
    method: 'POST',
    body: JSON.stringify({ mode, job_id: jobId ?? null, answers: null }),
  });
}

export function evaluateAnswers(
  answers: Array<{
    question_id: string;
    question: string;
    answer: string;
    type: string;
    expected_keywords: string[];
    ideal_answer_hint: string;
  }>,
): Promise<ApiResponse<InterviewResult>> {
  return apiFetch<InterviewResult>('/api/interview', {
    method: 'POST',
    body: JSON.stringify({ mode: 'evaluate', answers }),
  });
}

// ── Autonomous Scout ──────────────────────────────────────────────────────────
export function runAutonomousScout(): Promise<ApiResponse<ScoutLoopResult>> {
  return apiFetch<ScoutLoopResult>('/api/autonomous-scout', { method: 'POST', body: '{}' });
}

// ── Approve ───────────────────────────────────────────────────────────────────
export function approveItem(
  itemId: string,
  approved: boolean,
): Promise<ApiResponse<ApproveResult>> {
  return apiFetch<ApproveResult>('/api/approve', {
    method: 'POST',
    body: JSON.stringify({ item_id: itemId, approved }),
  });
}

// ── Kanban ────────────────────────────────────────────────────────────────────
export function getKanban(): Promise<ApiResponse<KanbanResult>> {
  return apiFetch<KanbanResult>('/api/kanban', { method: 'GET', cache: 'no-store' });
}

export function moveKanbanItem(
  itemId: string,
  toColumn: string,
): Promise<ApiResponse<KanbanMoveResult>> {
  return apiFetch<KanbanMoveResult>('/api/kanban/move', {
    method: 'POST',
    body: JSON.stringify({ item_id: itemId, to_column: toColumn }),
  });
}
