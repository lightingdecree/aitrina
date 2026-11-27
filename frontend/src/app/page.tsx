'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Zap,
  Brain,
  AlertCircle,
  Compass,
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
        'Loading Demo Student Profile (Alex Chen) → scouting 24 internships & building roadmap…',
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
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-[#FFFFFF]/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Brand & Status */}
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#4F46E5] text-white flex items-center justify-center shadow-sm shadow-indigo-600/20 shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <span className="font-bold text-base tracking-tight text-[#0F172A]">
                  CareerPilot
                </span>
                <span
                  className={clsx(
                    'inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border',
                    connected === null
                      ? 'bg-slate-50 text-slate-600 border-slate-200'
                      : connected
                        ? 'bg-emerald-50 text-[#059669] border-emerald-200'
                        : 'bg-rose-50 text-[#E11D48] border-rose-200',
                  )}
                >
                  <span
                    className={clsx(
                      'w-1.5 h-1.5 rounded-full',
                      connected === null
                        ? 'bg-slate-400 animate-pulse'
                        : connected
                          ? 'bg-[#059669] animate-pulse'
                          : 'bg-[#E11D48]',
                    )}
                  />
                  {connected === null ? 'Connecting…' : connected ? 'API Live' : 'API Offline'}
                </span>
              </div>
              <p className="text-xs text-slate-500 hidden sm:block truncate">
                The Autonomous Career Agent
              </p>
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
                  <Zap className="w-4 h-4 text-amber-300" />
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
                  ? 'bg-indigo-50 text-[#4F46E5] border-indigo-300 shadow-sm shadow-indigo-500/15 animate-pulse-soft'
                  : 'bg-[#FFFFFF] text-[#0F172A] border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50',
              )}
              title="Open Agent Brain Execution Trace"
            >
              <span className="relative flex h-2 w-2">
                {isAgentWorking && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#4F46E5] opacity-75" />
                )}
                <span
                  className={clsx(
                    'relative inline-flex rounded-full h-2 w-2',
                    isAgentWorking ? 'bg-[#4F46E5]' : 'bg-[#059669]',
                  )}
                />
              </span>
              <Brain className="w-4 h-4 text-[#4F46E5]" />
              <span>Agent Brain</span>
              <span className="text-slate-400">•</span>
              <span className="text-[#4F46E5] tabular-nums">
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
        <div className="bg-[#4F46E5] text-white text-xs sm:text-sm font-medium animate-fade-in">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-center gap-2.5">
            <Activity className="w-4 h-4 animate-pulse shrink-0" />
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
