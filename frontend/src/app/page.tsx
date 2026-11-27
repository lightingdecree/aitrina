'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Zap,
  Brain,
  AlertCircle,
  Activity,
} from 'lucide-react';
import clsx from 'clsx';
import type {
  AgentTraceItem,
  DemoProfileResult,
  ApiResponse,
  Profile,
  JobMatch,
  GapItem,
  WeekItem,
  MicroProject,
  ApprovalItem,
  KanbanBoard,
} from '@/types';
import { checkHealth, getDemoProfile } from '@/lib/api';
import ProfileTab from '@/components/tabs/ProfileTab';
import OpportunitiesTab from '@/components/tabs/OpportunitiesTab';
import RoadmapTab from '@/components/tabs/RoadmapTab';
import InterviewTab, { type InterviewState } from '@/components/tabs/InterviewTab';
import ApplyTab, { normalizeKanban } from '@/components/tabs/ApplyTab';
import AgentSidebar from '@/components/ui/AgentSidebar';
import JourneyStepper, { type JourneyStep, type StepId } from '@/components/ui/JourneyStepper';

const EMPTY_KANBAN: KanbanBoard = {
  wishlist: [],
  applied: [],
  interview: [],
  offer: [],
  rejected: [],
};

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<StepId>('profile');
  const [connected, setConnected] = useState<boolean | null>(null);
  // Collapsed by default behind top-right pill button
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [traces, setTraces] = useState<AgentTraceItem[]>([]);
  const [activeStatus, setActiveStatus] = useState<string | null>(null);
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState('');

  // Shared career workflow state
  const [profile, setProfile] = useState<Profile | null>(null);
  const [jobs, setJobs] = useState<JobMatch[]>([]);
  const [gaps, setGaps] = useState<GapItem[]>([]);
  const [roadmap, setRoadmap] = useState<WeekItem[]>([]);
  const [microProject, setMicroProject] = useState<MicroProject | null>(null);
  const [roadmapChecklist, setRoadmapChecklist] = useState<Record<string, boolean>>({});
  const [interviewState, setInterviewState] = useState<InterviewState>({
    mode: 'technical',
    selectedJobId: '',
    questions: [],
    answers: {},
    evaluations: [],
  });
  const [approvalQueue, setApprovalQueue] = useState<ApprovalItem[]>([]);
  const [kanban, setKanban] = useState<KanbanBoard>(EMPTY_KANBAN);

  // Backend health ping
  useEffect(() => {
    const ping = async () => {
      const ok = await checkHealth();
      setConnected(ok);
    };
    ping();
    const id = setInterval(ping, 15000);
    return () => clearInterval(id);
  }, []);

  const appendTrace = useCallback((items: AgentTraceItem[]) => {
    if (!Array.isArray(items) || items.length === 0) return;
    setTraces(prev => [...items, ...prev].slice(0, 100));
  }, []);

  const loadDemoData = useCallback(
    async (redirectToOpportunities: boolean): Promise<boolean> => {
      setDemoLoading(true);
      setDemoError('');
      setActiveStatus(
        'Aitrina is loading Demo Student Profile (Alex Chen) → scouting 24 internships & building roadmap…',
      );
      try {
        const res: ApiResponse<DemoProfileResult> = await getDemoProfile();
        const result = res?.result;
        if (result?.profile) setProfile(result.profile);
        setJobs(Array.isArray(result?.matched_jobs) ? result.matched_jobs : []);
        setGaps(Array.isArray(result?.gaps) ? result.gaps : []);
        setRoadmap(Array.isArray(result?.roadmap) ? result.roadmap : []);
        setMicroProject(result?.micro_project ?? null);
        appendTrace(res?.agent_trace ?? []);
        if (redirectToOpportunities) {
          setActiveTab('opportunities');
        }
        return true;
      } catch (e) {
        setDemoError(e instanceof Error ? e.message : 'Failed to load demo profile');
        return false;
      } finally {
        setDemoLoading(false);
        setActiveStatus(null);
      }
    },
    [appendTrace],
  );

  const handleLoadDemo = () => {
    void loadDemoData(true);
  };

  const toggleRoadmapTask = useCallback((key: string) => {
    setRoadmapChecklist(prev => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const safeKanban = useMemo(() => normalizeKanban(kanban), [kanban]);
  const safeQueue = useMemo(
    () => (Array.isArray(approvalQueue) ? approvalQueue : []),
    [approvalQueue],
  );

  // Journey completion & Career Readiness calculation
  const journeySteps: JourneyStep[] = useMemo(() => {
    const hasProfile = profile !== null;
    const hasOpportunities = jobs.length > 0;
    const hasRoadmap = roadmap.length > 0;
    const hasInterview =
      interviewState.evaluations.length > 0 || interviewState.questions.length > 0;
    const hasApply =
      safeQueue.length > 0 ||
      Object.values(safeKanban).some(col => Array.isArray(col) && col.length > 0);

    return [
      { id: 'profile', num: 1, label: 'Profile', completed: hasProfile },
      { id: 'opportunities', num: 2, label: 'Opportunities', completed: hasOpportunities },
      { id: 'roadmap', num: 3, label: 'Roadmap', completed: hasRoadmap },
      { id: 'interview', num: 4, label: 'Interview', completed: hasInterview },
      { id: 'apply', num: 5, label: 'Auto-Apply', completed: hasApply },
    ];
  }, [profile, jobs, roadmap, interviewState, safeQueue, safeKanban]);

  const readinessPct = useMemo(() => {
    let score = 0;
    if (profile) score += 20;
    if (jobs.length > 0) score += 20;
    if (roadmap.length > 0) {
      const totalTasks = roadmap.reduce((acc, w) => acc + (w?.daily_tasks?.length ?? 0), 0);
      const checkedCount = Object.values(roadmapChecklist).filter(Boolean).length;
      const taskBonus = totalTasks > 0 ? Math.round((checkedCount / totalTasks) * 10) : 0;
      score += 10 + taskBonus;
    }
    if (interviewState.evaluations.length > 0) {
      score += 20;
    } else if (interviewState.questions.length > 0) {
      score += 10;
    }
    if (
      safeKanban.applied.length > 0 ||
      safeKanban.interview.length > 0 ||
      safeKanban.offer.length > 0
    ) {
      score += 20;
    } else if (safeQueue.length > 0 || safeKanban.wishlist.length > 0) {
      score += 10;
    }
    return Math.min(100, score);
  }, [profile, jobs, roadmap, roadmapChecklist, interviewState, safeQueue, safeKanban]);

  const isAgentWorking = activeStatus !== null || demoLoading;

  return (
    <div className="min-h-screen flex flex-col bg-[#FDFBF9] text-[#1F1218]">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-[#FFFFFF]/95 backdrop-blur-md border-b border-[#E8DFDA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Stylized Aitrina Brand Logo & Live Status */}
          <div className="flex items-center gap-3.5 min-w-0">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="inline-flex items-center gap-2 bg-[#5A002C] hover:bg-[#73083B] text-[#F5DEC4] px-3.5 py-1.5 rounded-full shadow-sm shadow-[#5A002C]/20 transition-colors shrink-0"
              aria-label="Aitrina Home"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="shrink-0"
                aria-hidden="true"
              >
                <path
                  d="M12 3L4.5 20H8.2L12 10.8L15.8 20H19.5L12 3Z"
                  fill="#F5DEC4"
                />
                <circle cx="12" cy="17.5" r="1.6" fill="#00D492" />
              </svg>
              <span className="font-bold text-base tracking-tight leading-none text-[#F5DEC4]">
                Λitrina
              </span>
            </button>

            <div className="min-w-0 flex flex-col sm:flex-row sm:items-center sm:gap-2.5">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-[#1F1218] hidden lg:inline">
                  Aitrina
                </span>
                <span className="text-xs text-[#5C4B51] hidden md:inline truncate">
                  The Autonomous Career Agent
                </span>
              </div>

              <span
                className={clsx(
                  'inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border w-fit',
                  connected === null
                    ? 'bg-[#F7F3F0] text-[#5C4B51] border-[#E8DFDA]'
                    : connected
                      ? 'bg-[#E8FBF4] text-[#008C5E] border-[#00D492]/40'
                      : 'bg-rose-50 text-[#E11D48] border-rose-200',
                )}
              >
                <span
                  className={clsx(
                    'w-1.5 h-1.5 rounded-full',
                    connected === null
                      ? 'bg-[#9B8990] animate-pulse'
                      : connected
                        ? 'bg-[#00B87C] animate-pulse'
                        : 'bg-[#E11D48]',
                  )}
                />
                {connected === null ? 'Connecting…' : connected ? 'API Live' : 'API Offline'}
              </span>
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2.5 shrink-0">
            {demoError && (
              <span className="hidden md:inline-flex items-center gap-1 text-xs font-medium text-[#E11D48] bg-rose-50 border border-rose-200 px-2.5 py-1.5 rounded-lg">
                <AlertCircle className="w-3.5 h-3.5" /> {demoError}
              </span>
            )}

            <button
              type="button"
              onClick={handleLoadDemo}
              disabled={demoLoading}
              className="btn-primary py-2 px-4 text-xs sm:text-sm"
            >
              {demoLoading ? (
                <>
                  <span className="loading-spinner" /> Loading Demo…
                </>
              ) : (
                <>
                  <Zap className="w-4 h-4 text-[#F5DEC4]" />
                  <span className="hidden sm:inline">Load Demo Student Profile</span>
                  <span className="sm:hidden">Demo</span>
                </>
              )}
            </button>

            {/* Collapsed Agent Brain Pill Button */}
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className={clsx(
                'relative inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-all duration-200',
                isAgentWorking
                  ? 'bg-[#FBF2E8] text-[#5A002C] border-[#5A002C]/40 shadow-sm shadow-[#5A002C]/10 animate-pulse-soft'
                  : 'bg-[#FFFFFF] text-[#1F1218] border-[#E8DFDA] hover:border-[#5A002C]/40 hover:bg-[#FBF2E8]/60',
              )}
              title="Open Agent Brain Execution Trace"
            >
              <span className="relative flex h-2 w-2">
                {isAgentWorking && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#5A002C] opacity-75" />
                )}
                <span
                  className={clsx(
                    'relative inline-flex rounded-full h-2 w-2',
                    isAgentWorking ? 'bg-[#5A002C]' : 'bg-[#00B87C]',
                  )}
                />
              </span>
              <Brain className="w-4 h-4 text-[#5A002C]" />
              <span>Agent Brain</span>
              <span className="text-[#9B8990]">•</span>
              <span className="text-[#5A002C] tabular-nums">
                {traces.length} {traces.length === 1 ? 'step' : 'steps'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Guided 5-Step Journey Bar + Career Readiness */}
      <JourneyStepper
        steps={journeySteps}
        activeStep={activeTab}
        onSelectStep={setActiveTab}
        readinessPct={readinessPct}
      />

      {/* Friendly Live Agent Status Banner */}
      {activeStatus && (
        <div className="bg-[#5A002C] text-[#F5DEC4] text-xs sm:text-sm font-medium animate-fade-in">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-center gap-2.5">
            <Activity className="w-4 h-4 animate-pulse shrink-0 text-[#00D492]" />
            <span>{activeStatus}</span>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {activeTab === 'profile' && (
          <ProfileTab
            profile={profile}
            onProfileLoaded={setProfile}
            appendTrace={appendTrace}
            setAgentStatus={setActiveStatus}
            onNextStep={() => setActiveTab('opportunities')}
          />
        )}
        {activeTab === 'opportunities' && (
          <OpportunitiesTab
            profile={profile}
            jobs={jobs}
            gaps={gaps}
            onScoutComplete={(newJobs, newGaps) => {
              setJobs(Array.isArray(newJobs) ? newJobs : []);
              setGaps(Array.isArray(newGaps) ? newGaps : []);
            }}
            onGapsUpdated={newGaps => setGaps(Array.isArray(newGaps) ? newGaps : [])}
            appendTrace={appendTrace}
            setAgentStatus={setActiveStatus}
            onNextStep={() => setActiveTab('roadmap')}
          />
        )}
        {activeTab === 'roadmap' && (
          <RoadmapTab
            gaps={gaps}
            roadmap={roadmap}
            microProject={microProject}
            checklist={roadmapChecklist}
            onToggleTask={toggleRoadmapTask}
            onRoadmapLoaded={(rm, mp) => {
              setRoadmap(Array.isArray(rm) ? rm : []);
              if (mp) setMicroProject(mp);
            }}
            onMicroLoaded={setMicroProject}
            appendTrace={appendTrace}
            setAgentStatus={setActiveStatus}
            onNextStep={() => setActiveTab('interview')}
          />
        )}
        {activeTab === 'interview' && (
          <InterviewTab
            jobs={jobs}
            state={interviewState}
            onStateChange={setInterviewState}
            appendTrace={appendTrace}
            setAgentStatus={setActiveStatus}
            onNextStep={() => setActiveTab('apply')}
          />
        )}
        {activeTab === 'apply' && (
          <ApplyTab
            hasProfile={profile !== null}
            discoveredJobs={jobs}
            onEnsureDemoProfile={() => loadDemoData(false)}
            queue={safeQueue}
            kanban={safeKanban}
            onQueueChange={q => setApprovalQueue(Array.isArray(q) ? q : [])}
            onKanbanChange={kb => setKanban(normalizeKanban(kb))}
            appendTrace={appendTrace}
            setAgentStatus={setActiveStatus}
          />
        )}
      </main>

      {/* Collapsible Agent Brain Slide-Over Drawer */}
      <AgentSidebar
        open={sidebarOpen}
        traces={traces}
        activeStatus={activeStatus}
        onClose={() => setSidebarOpen(false)}
        onClear={() => setTraces([])}
      />
    </div>
  );
}
