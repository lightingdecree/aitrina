'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import clsx from 'clsx';
import {
  Bot,
  CheckCircle2,
  XCircle,
  Edit3,
  ExternalLink,
  Loader2,
  RefreshCw,
  Columns3,
  ArrowRight,
  ArrowUpRight,
  ShieldCheck,
  FileText,
  Info,
  SlidersHorizontal,
  Timer,
  Calendar,
  Sparkles,
} from 'lucide-react';
import type {
  AgentTraceItem,
  ApprovalItem,
  JobMatch,
  KanbanBoard,
} from '@/types';
import {
  runAutonomousScout,
  approveItem,
  getKanban,
  moveKanbanItem,
} from '@/lib/api';
import SlideOverDrawer from '@/components/ui/SlideOverDrawer';
import CopyButton from '@/components/ui/CopyButton';

export function normalizeKanban(raw: unknown): KanbanBoard {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<KanbanBoard>;
  return {
    wishlist: Array.isArray(obj.wishlist) ? obj.wishlist : [],
    applied: Array.isArray(obj.applied) ? obj.applied : [],
    interview: Array.isArray(obj.interview) ? obj.interview : [],
    offer: Array.isArray(obj.offer) ? obj.offer : [],
    rejected: Array.isArray(obj.rejected) ? obj.rejected : [],
  };
}

function normalizeQueue(raw: unknown): ApprovalItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is ApprovalItem => Boolean(item && typeof item === 'object'));
}

interface Props {
  hasProfile: boolean;
  discoveredJobs: JobMatch[];
  onEnsureDemoProfile: () => Promise<boolean>;
  queue: ApprovalItem[];
  kanban: KanbanBoard;
  onQueueChange: (queue: ApprovalItem[]) => void;
  onKanbanChange: (kanban: KanbanBoard) => void;
  appendTrace: (items: AgentTraceItem[]) => void;
  setAgentStatus: (status: string | null) => void;
}

type BackendStageKey = keyof KanbanBoard;

const KANBAN_STAGE_OPTIONS: { key: BackendStageKey; label: string }[] = [
  { key: 'wishlist', label: 'Draft Ready' },
  { key: 'applied', label: 'Applied' },
  { key: 'interview', label: 'Interviewing' },
  { key: 'offer', label: 'Offer' },
  { key: 'rejected', label: 'Skipped / Rejected' },
];

const KANBAN_BOARD_COLUMNS: {
  id: 'discovered' | 'wishlist' | 'applied' | 'interview' | 'offer';
  backendKey: BackendStageKey | null;
  label: string;
  accent: string;
  dot: string;
}[] = [
  { id: 'discovered', backendKey: null, label: 'Discovered', accent: 'border-[#E8DFDA] bg-[#FBF2E8]/40', dot: 'bg-[#5C4B51]' },
  { id: 'wishlist', backendKey: 'wishlist', label: 'Draft Ready', accent: 'border-amber-200 bg-amber-50/40', dot: 'bg-[#D97706]' },
  { id: 'applied', backendKey: 'applied', label: 'Applied', accent: 'border-[#EEDCC7] bg-[#FBF2E8]/60', dot: 'bg-[#5A002C]' },
  { id: 'interview', backendKey: 'interview', label: 'Interviewing', accent: 'border-[#E8DFDA] bg-[#FDFBF9]', dot: 'bg-[#73083B]' },
  { id: 'offer', backendKey: 'offer', label: 'Offer', accent: 'border-[#00D492]/40 bg-[#E8FBF4]/50', dot: 'bg-[#00B87C]' },
];

const NEXT_BACKEND_STAGE: Partial<Record<BackendStageKey, { key: BackendStageKey; label: string }>> = {
  wishlist: { key: 'applied', label: 'Applied' },
  applied: { key: 'interview', label: 'Interviewing' },
  interview: { key: 'offer', label: 'Offer' },
};

const REMINDERS_STORAGE_KEY = 'aitrina_kanban_reminders_v1';

export default function ApplyTab({
  hasProfile,
  discoveredJobs,
  onEnsureDemoProfile,
  queue,
  kanban,
  onQueueChange,
  onKanbanChange,
  appendTrace,
  setAgentStatus,
}: Props) {
  const [scoutLoading, setScoutLoading] = useState(false);
  const [kanbanLoading, setKanbanLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [drawerItem, setDrawerItem] = useState<ApprovalItem | null>(null);
  const [editingCoverLetter, setEditingCoverLetter] = useState(false);
  const [coverLetterDrafts, setCoverLetterDrafts] = useState<Record<string, string>>({});

  // Autonomous Scout config bar state
  const [targetRole, setTargetRole] = useState('');
  const [minMatchPct, setMinMatchPct] = useState(25);
  const [minTrustScore, setMinTrustScore] = useState(70);
  const [autoScanEnabled, setAutoScanEnabled] = useState(false);
  const [countdown, setCountdown] = useState(60);

  // Follow-up reminder dates per card ID
  const [reminders, setReminders] = useState<Record<string, string>>({});

  useEffect(() => {
    try {
      const saved =
        localStorage.getItem(REMINDERS_STORAGE_KEY) ??
        localStorage.getItem('careerpilot_kanban_reminders_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') setReminders(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const updateReminder = (cardId: string, dateVal: string) => {
    setReminders(prev => {
      const next = { ...prev };
      if (dateVal) next[cardId] = dateVal;
      else delete next[cardId];
      try {
        localStorage.setItem(REMINDERS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const safeQueue = normalizeQueue(queue);
  const safeKanban = normalizeKanban(kanban);

  const fetchKanban = async () => {
    setKanbanLoading(true);
    setError('');
    setAgentStatus('ApplicationAgent is syncing your Kanban pipeline…');
    try {
      const res = await getKanban();
      onKanbanChange(normalizeKanban(res?.result?.kanban));
      appendTrace(res?.agent_trace ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to refresh Kanban board.');
    } finally {
      setKanbanLoading(false);
      setAgentStatus(null);
    }
  };

  const handleScout = useCallback(async () => {
    if (scoutLoading) return;
    setScoutLoading(true);
    setError('');
    setNotice('');
    try {
      if (!hasProfile) {
        setNotice(
          'No student profile loaded yet — automatically loading Demo Student Profile first…',
        );
        setAgentStatus(
          'Auto-loading Demo Student Profile before running Autonomous Scout…',
        );
        const demoOk = await onEnsureDemoProfile();
        if (!demoOk) {
          setNotice(
            'Could not reach /api/demo-profile — running Autonomous Scout with backend default profile.',
          );
        }
      }

      const roleLabel = targetRole.trim() || 'All Target Roles';
      setAgentStatus(
        `ApplicationAgent scanning "${roleLabel}" (Match ≥ ${minMatchPct}%, Trust ≥ ${minTrustScore}%)…`,
      );
      const res = await runAutonomousScout();
      const result = res?.result;
      const trace = Array.isArray(res?.agent_trace) ? res.agent_trace : [];

      const nextQueue = normalizeQueue(result?.approval_queue);
      const nextKanban = normalizeKanban(result?.kanban);

      onQueueChange(nextQueue);
      onKanbanChange(nextKanban);
      appendTrace(trace);

      const errorEntry = trace.find(t => t?.error);
      if (errorEntry) {
        setError(errorEntry.output || 'Autonomous scout encountered an issue.');
      } else if (nextQueue.length === 0) {
        setNotice(
          'Autonomous Scout finished — all eligible roles are already queued or in your pipeline.',
        );
      } else {
        setNotice(
          `Drafted ${nextQueue.length} application ${nextQueue.length === 1 ? 'package' : 'packages'} ready for review.`,
        );
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Autonomous scout failed — check backend connection.',
      );
    } finally {
      setScoutLoading(false);
      setAgentStatus(null);
    }
  }, [
    scoutLoading,
    hasProfile,
    onEnsureDemoProfile,
    targetRole,
    minMatchPct,
    minTrustScore,
    onQueueChange,
    onKanbanChange,
    appendTrace,
    setAgentStatus,
  ]);

  const handleScoutRef = useRef(handleScout);
  useEffect(() => {
    handleScoutRef.current = handleScout;
  }, [handleScout]);

  // Auto-Scan every 60s countdown loop
  useEffect(() => {
    if (!autoScanEnabled) {
      setCountdown(60);
      return;
    }

    const timer = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          void handleScoutRef.current();
          return 60;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [autoScanEnabled]);

  const handleDecision = async (id: string, approved: boolean) => {
    if (!id) return;
    setError('');
    setAgentStatus(
      approved
        ? 'ApplicationAgent is logging approval & advancing card to Applied…'
        : 'ApplicationAgent is skipping package from approval queue…',
    );
    try {
      const res = await approveItem(id, approved);
      onQueueChange(safeQueue.filter(i => i?.id !== id));
      if (res?.result?.kanban) {
        onKanbanChange(normalizeKanban(res.result.kanban));
      }
      appendTrace(res?.agent_trace ?? []);
      if (drawerItem?.id === id) setDrawerItem(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to process approval decision.');
    } finally {
      setAgentStatus(null);
    }
  };

  const handleKanbanMove = async (itemId: string, toCol: BackendStageKey) => {
    if (!itemId) return;
    setError('');
    setAgentStatus(`Moving application card to ${toCol}…`);
    try {
      const res = await moveKanbanItem(itemId, toCol);
      if (res?.result?.kanban) {
        onKanbanChange(normalizeKanban(res.result.kanban));
      }
      appendTrace(res?.agent_trace ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to move Kanban card.');
    } finally {
      setAgentStatus(null);
    }
  };

  const openPackageDrawer = (item: ApprovalItem, startEditing = false) => {
    setDrawerItem(item);
    setEditingCoverLetter(startEditing);
  };

  const getCoverLetterText = (item: ApprovalItem | null) => {
    if (!item) return '';
    return coverLetterDrafts[item.id] ?? item.package?.cover_letter ?? '';
  };

  // Apply Autonomous Scout config filters to Approval Queue
  const filteredQueue = useMemo(() => {
    const q = targetRole.trim().toLowerCase();
    return safeQueue.filter(item => {
      const trust = item?.trust_score ?? 0;
      const match = item?.match_score ?? 0;
      const title = (item?.job_title ?? '').toLowerCase();
      const company = (item?.company ?? '').toLowerCase();
      const roleMatches = !q || title.includes(q) || company.includes(q);
      return roleMatches && trust >= minTrustScore && match >= minMatchPct;
    });
  }, [safeQueue, targetRole, minTrustScore, minMatchPct]);

  // Discovered column cards = real scouted jobs not already in Kanban stages
  const discoveredCards = useMemo(() => {
    const inKanbanTitles = new Set(
      [
        ...safeKanban.wishlist,
        ...safeKanban.applied,
        ...safeKanban.interview,
        ...safeKanban.offer,
        ...safeKanban.rejected,
      ].map(c => `${(c?.job_title ?? '').toLowerCase()}::${(c?.company ?? '').toLowerCase()}`),
    );
    const q = targetRole.trim().toLowerCase();
    return (Array.isArray(discoveredJobs) ? discoveredJobs : [])
      .filter(j => (j?.trust_score ?? 0) >= 30)
      .filter(
        j =>
          !inKanbanTitles.has(
            `${(j?.title ?? '').toLowerCase()}::${(j?.company ?? '').toLowerCase()}`,
          ),
      )
      .filter(j => {
        if (!q) return true;
        return (
          (j?.title ?? '').toLowerCase().includes(q) ||
          (j?.company ?? '').toLowerCase().includes(q)
        );
      });
  }, [discoveredJobs, safeKanban, targetRole]);

  const totalInKanban =
    discoveredCards.length +
    safeKanban.wishlist.length +
    safeKanban.applied.length +
    safeKanban.interview.length +
    safeKanban.offer.length;

  const drawerBullets = Array.isArray(drawerItem?.package?.resume_bullets)
    ? drawerItem.package.resume_bullets
    : [];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#5A002C] bg-[#FBF2E8] border border-[#EEDCC7] px-2.5 py-1 rounded-full mb-1.5">
            <Bot className="w-3.5 h-3.5" /> Step 5 · Autonomous Auto-Apply &amp; Kanban
          </div>
          <h1 className="text-2xl font-bold text-[#1F1218] tracking-tight">
            Auto-Apply &amp; Pipeline Board
          </h1>
          <p className="text-sm text-[#5C4B51] mt-0.5">
            Configure Autonomous Scout filters, review drafts with HITL approval, and track follow-ups.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            className="btn-secondary"
            onClick={fetchKanban}
            disabled={kanbanLoading}
          >
            <RefreshCw className={clsx('w-4 h-4', kanbanLoading && 'animate-spin')} />
            Refresh Board
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={handleScout}
            disabled={scoutLoading}
          >
            {scoutLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Drafting Packages…
              </>
            ) : (
              <>
                <Bot className="w-4 h-4" /> Run Autonomous Scout
              </>
            )}
          </button>
        </div>
      </div>

      {/* Compact Autonomous Scout Config Bar */}
      <div className="card p-5">
        <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#5A002C]" />
            <span className="text-xs font-bold uppercase tracking-wider text-[#1F1218]">
              Autonomous Scout Configuration
            </span>
          </div>

          <div className="flex items-center gap-3">
            {autoScanEnabled && (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5A002C] bg-[#FBF2E8] border border-[#EEDCC7] px-2.5 py-1 rounded-full tabular-nums animate-fade-in">
                <Timer className="w-3.5 h-3.5 animate-pulse" />
                Next scan in {countdown}s
              </span>
            )}

            <button
              type="button"
              role="switch"
              aria-checked={autoScanEnabled}
              onClick={() => setAutoScanEnabled(v => !v)}
              className={clsx(
                'inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all',
                autoScanEnabled
                  ? 'bg-[#5A002C] text-[#F5DEC4] border-[#5A002C] shadow-sm'
                  : 'bg-[#FFFFFF] text-[#5C4B51] border-[#E8DFDA] hover:border-[#5A002C]/40',
              )}
            >
              <span
                className={clsx(
                  'w-2 h-2 rounded-full',
                  autoScanEnabled ? 'bg-[#00D492] animate-ping' : 'bg-[#DECFC8]',
                )}
              />
              Auto-Scan every 60s
            </button>
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-4 items-center">
          {/* Target Role Input */}
          <div>
            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#5C4B51] mb-1 block">
              Target Role
            </label>
            <input
              type="text"
              className="input-field py-2 text-xs"
              placeholder="e.g. ML Intern, Backend, Figma…"
              value={targetRole}
              onChange={e => setTargetRole(e.target.value)}
            />
          </div>

          {/* Min Match % Slider */}
          <div>
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#5C4B51] mb-1.5">
              <span>Min Match %</span>
              <span className="text-[#5A002C] font-bold tabular-nums">{minMatchPct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={minMatchPct}
              onChange={e => setMinMatchPct(Number(e.target.value))}
              className="w-full accent-[#5A002C] cursor-pointer"
            />
          </div>

          {/* Min Trust Score Slider */}
          <div>
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#5C4B51] mb-1.5">
              <span>Min Trust Score</span>
              <span className="text-[#008C5E] font-bold tabular-nums">{minTrustScore}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={minTrustScore}
              onChange={e => setMinTrustScore(Number(e.target.value))}
              className="w-full accent-[#00B87C] cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* Friendly Notices / Errors */}
      {!hasProfile && !notice && !error && (
        <div className="flex items-center gap-2.5 text-sm text-[#5A002C] bg-[#FBF2E8] border border-[#EEDCC7] rounded-xl px-4 py-3">
          <Info className="w-4 h-4 shrink-0" />
          <span>
            Tip: Clicking <strong>Run Autonomous Scout</strong> without an uploaded resume will automatically load the Demo Student Profile first.
          </span>
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2.5 text-sm text-[#008C5E] bg-[#E8FBF4] border border-[#00D492]/40 rounded-xl px-4 py-3">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-[#00B87C]" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="text-sm text-[#E11D48] bg-rose-50 border border-rose-200 rounded-xl px-4 py-3">
          {error}
        </div>
      )}

      {/* Compact Pipeline Stats */}
      <div className="grid grid-cols-3 gap-4">
        <div className="card py-4 text-center">
          <p className="text-2xl font-bold text-[#D97706] tabular-nums">{filteredQueue.length}</p>
          <p className="text-xs font-semibold text-[#5C4B51] mt-0.5">Pending Review</p>
        </div>
        <div className="card py-4 text-center">
          <p className="text-2xl font-bold text-[#5A002C] tabular-nums">{totalInKanban}</p>
          <p className="text-xs font-semibold text-[#5C4B51] mt-0.5">Tracked in Pipeline</p>
        </div>
        <div className="card py-4 text-center">
          <p className="text-2xl font-bold text-[#00B87C] tabular-nums">
            {safeKanban.offer.length}
          </p>
          <p className="text-xs font-semibold text-[#5C4B51] mt-0.5">Offers</p>
        </div>
      </div>

      {/* HITL Approval Queue */}
      <div className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="section-title flex items-center gap-2.5">
            <span>Human-in-the-Loop Approval Queue</span>
            <span className="text-xs font-bold bg-[#FBF2E8] text-[#5A002C] border border-[#EEDCC7] px-2.5 py-0.5 rounded-full">
              {filteredQueue.length}
              {filteredQueue.length !== safeQueue.length && ` / ${safeQueue.length}`}
            </span>
          </h2>
          {safeQueue.length > filteredQueue.length && (
            <button
              type="button"
              onClick={() => {
                setTargetRole('');
                setMinMatchPct(0);
                setMinTrustScore(0);
              }}
              className="text-xs font-semibold text-[#5A002C] hover:underline"
            >
              Reset scout filters ({safeQueue.length - filteredQueue.length} hidden)
            </button>
          )}
        </div>

        {filteredQueue.length === 0 ? (
          <div className="card text-center py-12">
            <div className="w-12 h-12 rounded-2xl bg-[#FBF2E8] text-[#5A002C] flex items-center justify-center mx-auto mb-3">
              <Bot className="w-6 h-6" />
            </div>
            <p className="font-semibold text-[#1F1218]">
              {safeQueue.length === 0
                ? 'Approval queue is clear'
                : 'No queued packages match current filters'}
            </p>
            <p className="text-sm text-[#5C4B51] mt-1">
              {safeQueue.length === 0
                ? 'Click "Run Autonomous Scout" to draft tailored bullets, cover letters, and DMs.'
                : 'Lower Min Match % or clear Target Role above to view all drafted packages.'}
            </p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {filteredQueue.map((item, idx) => {
              const itemId = item?.id ?? `queue-${idx}`;
              const bullets = Array.isArray(item?.package?.resume_bullets)
                ? item.package.resume_bullets
                : [];
              const firstBullet = bullets[0] ?? '';
              const trustScore = item?.trust_score ?? 0;
              const matchScore = item?.match_score ?? 0;

              return (
                <div
                  key={itemId}
                  className="card-hover flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-[#1F1218]">
                          {item?.job_title ?? 'Untitled Role'}
                        </h3>
                        <p className="text-sm text-[#5C4B51] mt-0.5">
                          @ {item?.company ?? 'Unknown Company'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openPackageDrawer(item, false)}
                        className="text-xs font-semibold text-[#5A002C] hover:underline inline-flex items-center gap-1 shrink-0"
                      >
                        Inspect <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5 mt-3">
                      <span
                        className={clsx(
                          'skill-badge',
                          trustScore >= 70 ? 'skill-badge-emerald' : 'skill-badge-amber',
                        )}
                      >
                        <ShieldCheck className="w-3 h-3" /> {trustScore}% Trust
                      </span>
                      {matchScore > 0 && (
                        <span className="skill-badge skill-badge-indigo">
                          {matchScore}% Match
                        </span>
                      )}
                      <span className="skill-badge skill-badge-slate">
                        <FileText className="w-3 h-3" /> 3 assets ready
                      </span>
                    </div>

                    {firstBullet ? (
                      <p className="text-xs text-[#1F1218] bg-[#FDFBF9] border border-[#E8DFDA] rounded-xl p-3 mt-3 line-clamp-2 font-mono">
                        {firstBullet}
                      </p>
                    ) : (
                      <p className="text-xs text-[#5C4B51] bg-[#FDFBF9] border border-[#E8DFDA] rounded-xl p-3 mt-3 italic">
                        Click Inspect to review application package details.
                      </p>
                    )}
                  </div>

                  {/* HITL Quick Controls */}
                  <div className="flex items-center gap-2 pt-3 border-t border-[#E8DFDA]/70">
                    <button
                      type="button"
                      onClick={() => handleDecision(itemId, true)}
                      className="btn-emerald flex-1 text-xs py-2"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => openPackageDrawer(item, true)}
                      className="btn-secondary flex-1 text-xs py-2"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDecision(itemId, false)}
                      className="btn-rose-soft flex-1 text-xs py-2"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Skip
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 5-Stage Kanban Board: Discovered, Draft Ready, Applied, Interviewing, Offer */}
      <div className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Columns3 className="w-5 h-5 text-[#5A002C]" />
            <h2 className="section-title">Application Pipeline Kanban</h2>
          </div>
          {safeKanban.rejected.length > 0 && (
            <span className="text-xs font-medium text-[#5C4B51]">
              {safeKanban.rejected.length} skipped/rejected archived
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
          {KANBAN_BOARD_COLUMNS.map(col => {
            if (col.id === 'discovered') {
              return (
                <div
                  key={col.id}
                  className={clsx(
                    'rounded-2xl border p-3.5 min-h-[260px] flex flex-col',
                    col.accent,
                  )}
                >
                  <div className="flex items-center gap-2 mb-3 px-1">
                    <span className={clsx('w-2 h-2 rounded-full', col.dot)} />
                    <span className="text-xs font-bold uppercase tracking-wider text-[#1F1218]">
                      {col.label}
                    </span>
                    <span className="ml-auto text-[11px] font-bold text-[#5C4B51] bg-[#FFFFFF] border border-[#E8DFDA] rounded-full px-2 py-0.5">
                      {discoveredCards.length}
                    </span>
                  </div>

                  <div className="space-y-2.5 flex-1">
                    {discoveredCards.slice(0, 6).map((job, idx) => {
                      const cardId = `disc-${job?.id ?? idx}`;
                      const reminder = reminders[cardId] ?? '';
                      return (
                        <div
                          key={cardId}
                          className="bg-[#FFFFFF] border border-[#E8DFDA] rounded-xl p-3.5 shadow-sm space-y-2.5"
                        >
                          <div>
                            <p className="font-bold text-xs text-[#1F1218] leading-snug">
                              {job?.title ?? 'Untitled Role'}
                            </p>
                            <p className="text-[11px] text-[#5C4B51] mt-0.5">
                              @ {job?.company ?? 'Unknown'}
                            </p>
                          </div>

                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FBF2E8] text-[#5A002C] border border-[#EEDCC7]">
                              {job?.match_score ?? 0}% match
                            </span>
                            <button
                              type="button"
                              onClick={handleScout}
                              disabled={scoutLoading}
                              className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#5A002C] hover:underline"
                            >
                              <Sparkles className="w-3 h-3" /> Draft
                            </button>
                          </div>

                          <div className="pt-2 border-t border-[#E8DFDA]/70">
                            <label className="flex items-center gap-1.5 text-[10px] font-semibold text-[#5C4B51] mb-1">
                              <Calendar className="w-3 h-3 text-[#5A002C]" />
                              <span>Follow-Up Reminder</span>
                            </label>
                            <input
                              type="date"
                              value={reminder}
                              onChange={e => updateReminder(cardId, e.target.value)}
                              className="w-full text-[11px] bg-[#FDFBF9] border border-[#E8DFDA] rounded-lg px-2 py-1 text-[#1F1218] focus:outline-none focus:border-[#5A002C]"
                            />
                          </div>
                        </div>
                      );
                    })}

                    {discoveredCards.length === 0 && (
                      <div className="h-32 flex items-center justify-center text-xs text-[#5C4B51] border border-dashed border-[#E8DFDA] rounded-xl bg-[#FFFFFF]/60 text-center px-3">
                        Run Scout to discover matching roles
                      </div>
                    )}
                  </div>
                </div>
              );
            }

            const backendKey = col.backendKey as BackendStageKey;
            const items = safeKanban[backendKey] ?? [];
            const nextStage = NEXT_BACKEND_STAGE[backendKey];

            return (
              <div
                key={col.id}
                className={clsx(
                  'rounded-2xl border p-3.5 min-h-[260px] flex flex-col',
                  col.accent,
                )}
              >
                <div className="flex items-center gap-2 mb-3 px-1">
                  <span className={clsx('w-2 h-2 rounded-full', col.dot)} />
                  <span className="text-xs font-bold uppercase tracking-wider text-[#1F1218]">
                    {col.label}
                  </span>
                  <span className="ml-auto text-[11px] font-bold text-[#5C4B51] bg-[#FFFFFF] border border-[#E8DFDA] rounded-full px-2 py-0.5">
                    {items.length}
                  </span>
                </div>

                <div className="space-y-2.5 flex-1">
                  {items.map((card, cardIdx) => {
                    const cardId = card?.id ?? `${col.id}-${cardIdx}`;
                    const trust = card?.trust_score ?? 90;
                    const reminder = reminders[cardId] ?? '';

                    return (
                      <div
                        key={cardId}
                        className="bg-[#FFFFFF] border border-[#E8DFDA] rounded-xl p-3.5 shadow-sm space-y-2.5"
                      >
                        <div>
                          <p className="font-bold text-xs text-[#1F1218] leading-snug">
                            {card?.job_title ?? 'Untitled Role'}
                          </p>
                          <p className="text-[11px] text-[#5C4B51] mt-0.5">
                            @ {card?.company ?? 'Unknown Company'}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className={clsx(
                              'text-[10px] font-semibold px-2 py-0.5 rounded-full border',
                              trust >= 70
                                ? 'bg-[#E8FBF4] text-[#008C5E] border-[#00D492]/40'
                                : 'bg-amber-50 text-[#D97706] border-amber-200',
                            )}
                          >
                            {trust}% trust
                          </span>

                          {nextStage && (
                            <button
                              type="button"
                              onClick={() => handleKanbanMove(cardId, nextStage.key)}
                              className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#5A002C] hover:underline"
                            >
                              {nextStage.label} <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        {/* Follow-Up Reminder Date */}
                        <div className="pt-2 border-t border-[#E8DFDA]/70">
                          <div className="flex items-center justify-between mb-1">
                            <label className="flex items-center gap-1 text-[10px] font-semibold text-[#5C4B51]">
                              <Calendar className="w-3 h-3 text-[#5A002C]" />
                              <span>Follow-Up</span>
                            </label>
                            {reminder && (
                              <span className="text-[10px] font-bold text-[#D97706]">
                                {reminder}
                              </span>
                            )}
                          </div>
                          <input
                            type="date"
                            aria-label={`Follow-up reminder for ${card?.job_title ?? 'card'}`}
                            value={reminder}
                            onChange={e => updateReminder(cardId, e.target.value)}
                            className="w-full text-[11px] bg-[#FDFBF9] border border-[#E8DFDA] rounded-lg px-2 py-1 text-[#1F1218] focus:outline-none focus:border-[#5A002C]"
                          />
                        </div>

                        <select
                          aria-label={`Move ${card?.job_title ?? 'card'} to stage`}
                          value={backendKey}
                          onChange={e =>
                            handleKanbanMove(cardId, e.target.value as BackendStageKey)
                          }
                          className="w-full text-[11px] bg-[#FDFBF9] border border-[#E8DFDA] rounded-lg px-2 py-1 text-[#1F1218] focus:outline-none focus:border-[#5A002C]"
                        >
                          {KANBAN_STAGE_OPTIONS.map(opt => (
                            <option key={opt.key} value={opt.key}>
                              Stage: {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}

                  {items.length === 0 && (
                    <div className="h-32 flex items-center justify-center text-xs text-[#5C4B51] border border-dashed border-[#E8DFDA] rounded-xl bg-[#FFFFFF]/60">
                      No roles here
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Application Package Slide-Over Drawer */}
      <SlideOverDrawer
        open={drawerItem !== null}
        onClose={() => setDrawerItem(null)}
        title={drawerItem?.job_title ?? 'Application Package'}
        subtitle={drawerItem ? `@ ${drawerItem?.company ?? 'Unknown Company'}` : undefined}
        badge={
          drawerItem && (
            <span className="skill-badge skill-badge-emerald">
              {drawerItem?.trust_score ?? 0}% Trust
            </span>
          )
        }
        footer={
          drawerItem && (
            <div className="flex items-center justify-between w-full gap-3">
              <button
                type="button"
                onClick={() => handleDecision(drawerItem.id, false)}
                className="btn-rose-soft"
              >
                <XCircle className="w-4 h-4" /> Skip Role
              </button>
              <button
                type="button"
                onClick={() => handleDecision(drawerItem.id, true)}
                className="btn-emerald"
              >
                <CheckCircle2 className="w-4 h-4" /> Approve &amp; Move to Applied
              </button>
            </div>
          )
        }
      >
        {drawerItem && (
          <>
            <div className="bg-[#FFFFFF] border border-[#E8DFDA] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-[#5C4B51]">
                  Tailored Resume Bullets
                </p>
                <CopyButton text={drawerBullets.join('\n')} />
              </div>
              {drawerBullets.length > 0 ? (
                <ul className="space-y-2">
                  {drawerBullets.map((b, i) => (
                    <li
                      key={i}
                      className="text-xs font-mono text-[#1F1218] bg-[#FDFBF9] border border-[#E8DFDA] rounded-xl p-3 leading-relaxed"
                    >
                      {b}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-[#5C4B51] italic">No tailored bullets returned.</p>
              )}
            </div>

            <div className="bg-[#FFFFFF] border border-[#E8DFDA] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#5C4B51]">
                  Tailored Cover Letter
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingCoverLetter(e => !e)}
                    className="btn-secondary text-xs py-1.5 px-3"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    {editingCoverLetter ? 'Done Editing' : 'Edit'}
                  </button>
                  <CopyButton text={getCoverLetterText(drawerItem)} />
                </div>
              </div>

              {editingCoverLetter ? (
                <textarea
                  className="input-field h-56 resize-none font-mono text-xs leading-relaxed"
                  value={getCoverLetterText(drawerItem)}
                  onChange={e =>
                    setCoverLetterDrafts(prev => ({
                      ...prev,
                      [drawerItem.id]: e.target.value,
                    }))
                  }
                />
              ) : (
                <div className="text-sm text-[#1F1218] bg-[#FDFBF9] border border-[#E8DFDA] rounded-xl p-4 whitespace-pre-wrap leading-relaxed">
                  {getCoverLetterText(drawerItem) || 'No cover letter draft provided.'}
                </div>
              )}
            </div>

            <div className="bg-[#FFFFFF] border border-[#E8DFDA] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-[#5C4B51]">
                  Recruiter Cold DM
                </p>
                <CopyButton text={drawerItem?.package?.cold_dm ?? ''} />
              </div>
              <p className="text-sm text-[#1F1218] bg-[#FBF2E8] border border-[#EEDCC7] rounded-xl p-4 italic leading-relaxed">
                {drawerItem?.package?.cold_dm || 'No cold DM draft provided.'}
              </p>
            </div>

            {drawerItem?.package?.apply_link && (
              <a
                href={drawerItem.package.apply_link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A002C] hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Open Official Job Posting
              </a>
            )}
          </>
        )}
      </SlideOverDrawer>
    </div>
  );
}
