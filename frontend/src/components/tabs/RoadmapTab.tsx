'use client';

import { useState, useMemo } from 'react';
import {
  Map,
  CheckSquare,
  Square,
  ExternalLink,
  Zap,
  Loader2,
  ChevronDown,
  ChevronUp,
  ArrowUpRight,
  Sparkles,
  Target,
  FolderTree,
  Clock,
} from 'lucide-react';
import clsx from 'clsx';
import type { AgentTraceItem, WeekItem, MicroProject, GapItem } from '@/types';
import { generateRoadmap, generateMicroProject } from '@/lib/api';
import SlideOverDrawer from '@/components/ui/SlideOverDrawer';
import CopyButton from '@/components/ui/CopyButton';

interface Props {
  gaps: GapItem[];
  roadmap: WeekItem[];
  microProject: MicroProject | null;
  checklist: Record<string, boolean>;
  onToggleTask: (taskKey: string) => void;
  onRoadmapLoaded: (roadmap: WeekItem[], micro: MicroProject | null) => void;
  onMicroLoaded: (micro: MicroProject) => void;
  appendTrace: (items: AgentTraceItem[]) => void;
  setAgentStatus: (status: string | null) => void;
  onNextStep: () => void;
}

const DEFAULT_MICRO_SKILLS = ['Docker', 'Kubernetes', 'System Design', 'PyTorch', 'FastAPI'];

const TIME_SLOTS = [
  'Sat 09:00–13:00',
  'Sat 14:00–18:00',
  'Sun 09:00–13:00',
  'Sun 14:00–18:00',
];

function buildFolderTree(skill: string, mp: MicroProject): string {
  const slug = (skill || mp.title || 'micro-project')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'weekend-sprint';

  const sLower = skill.toLowerCase();
  if (sLower.includes('docker')) {
    return `${slug}-starter/
├── Dockerfile
├── docker-compose.yml
├── .dockerignore
├── app/
│   ├── main.py
│   └── healthcheck.py
├── tests/
│   └── test_container.py
└── README.md`;
  }
  if (sLower.includes('kubernetes') || sLower.includes('k8s')) {
    return `${slug}-k8s-lab/
├── k8s/
│   ├── deployment.yaml
│   ├── service.yaml
│   ├── hpa.yaml
│   └── configmap.yaml
├── src/
│   └── server.py
├── scripts/
│   └── load_test.sh
└── README.md`;
  }
  if (sLower.includes('system design')) {
    return `${slug}-architecture/
├── docs/
│   ├── architecture.mmd
│   └── capacity-plan.md
├── services/
│   ├── api_gateway.py
│   ├── rate_limiter.py
│   └── cache_layer.py
├── benchmarks/
│   └── locustfile.py
└── README.md`;
  }
  return `${slug}-sprint/
├── src/
│   ├── __init__.py
│   ├── core.py
│   └── cli.py
├── tests/
│   └── test_core.py
├── benchmarks/
│   └── run_eval.py
├── requirements.txt
└── README.md`;
}

export default function RoadmapTab({
  gaps,
  roadmap,
  microProject,
  checklist,
  onToggleTask,
  onRoadmapLoaded,
  onMicroLoaded,
  appendTrace,
  setAgentStatus,
  onNextStep,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [microLoading, setMicroLoading] = useState(false);
  const [activeSkill, setActiveSkill] = useState<string>('');
  const [error, setError] = useState('');
  const [openWeek, setOpenWeek] = useState<number>(1);
  const [microDrawerOpen, setMicroDrawerOpen] = useState(false);
  const [sprintChecklist, setSprintChecklist] = useState<Record<string, boolean>>({});

  // Merge missing skills from gaps + core preset pills
  const skillPills = useMemo(() => {
    const gapSkills = (Array.isArray(gaps) ? gaps : [])
      .map(g => g?.skill)
      .filter((s): s is string => Boolean(s));
    const merged: string[] = [];
    for (const s of [...gapSkills, ...DEFAULT_MICRO_SKILLS]) {
      if (!merged.some(m => m.toLowerCase() === s.toLowerCase())) {
        merged.push(s);
      }
    }
    return merged.slice(0, 6);
  }, [gaps]);

  const handleGenerate = async () => {
    setLoading(true);
    setError('');
    setAgentStatus(
      'RoadmapAgent is querying curated learning resources & building your 6-week plan…',
    );
    try {
      const res = await generateRoadmap(true);
      onRoadmapLoaded(res?.result?.roadmap ?? [], res?.result?.micro_project ?? null);
      appendTrace(res?.agent_trace ?? []);
      if ((res?.result?.roadmap ?? []).length > 0) {
        setOpenWeek(res.result.roadmap[0].week);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to generate roadmap');
    } finally {
      setLoading(false);
      setAgentStatus(null);
    }
  };

  const handleMicro = async (skillOverride?: string) => {
    const chosenSkill = skillOverride || skillPills[0] || 'Python';
    setActiveSkill(chosenSkill);
    setMicroLoading(true);
    setError('');
    setAgentStatus(
      `RoadmapAgent is building a 48-hour "${chosenSkill}" weekend micro-project spec…`,
    );
    try {
      const res = await generateMicroProject(chosenSkill);
      if (res?.result?.micro_project) {
        onMicroLoaded(res.result.micro_project);
        setSprintChecklist({});
        setMicroDrawerOpen(true);
      }
      appendTrace(res?.agent_trace ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to generate micro-project');
    } finally {
      setMicroLoading(false);
      setAgentStatus(null);
    }
  };

  const toggleSprintItem = (key: string) => {
    setSprintChecklist(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const totalTasks = roadmap.reduce((acc, w) => acc + (w.daily_tasks?.length ?? 0), 0);
  const completedTasks = roadmap.reduce((acc, w) => {
    const doneInWeek = (w.daily_tasks ?? []).filter(
      (_, i) => checklist[`w${w.week}-d${i}`],
    ).length;
    return acc + doneInWeek;
  }, 0);
  const completionPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const currentSpecSkill =
    activeSkill || microProject?.tech_stack?.[0] || skillPills[0] || 'Python';
  const folderTree = microProject ? buildFolderTree(currentSpecSkill, microProject) : '';

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#008C5E] bg-[#E8FBF4] border border-[#00D492]/40 px-2.5 py-1 rounded-full mb-1.5">
            <Map className="w-3.5 h-3.5" /> Step 3 · Skill Upskilling Plan
          </div>
          <h1 className="text-2xl font-bold text-[#1F1218] tracking-tight">
            Learning Roadmap
          </h1>
          <p className="text-sm text-[#5C4B51] mt-0.5">
            RAG-grounded weekly milestones plus instant 48-hour weekend micro-project specs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => handleMicro()}
            disabled={microLoading}
          >
            {microLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Building Plan…
              </>
            ) : (
              <>
                <Zap className="w-4 h-4 text-[#D97706]" /> Generate 48-Hour Micro-Project
              </>
            )}
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={handleGenerate}
            disabled={loading}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Generating…
              </>
            ) : (
              <>
                <Map className="w-4 h-4" /> Generate Roadmap
              </>
            )}
          </button>
          {roadmap.length > 0 && (
            <button type="button" onClick={onNextStep} className="btn-emerald">
              <Sparkles className="w-4 h-4" /> Mock Interview →
            </button>
          )}
        </div>
      </div>

      {/* Clickable Missing-Skill Pills Strip */}
      <div className="card p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#5C4B51] shrink-0">
          <Zap className="w-3.5 h-3.5 text-[#D97706]" />
          <span>48-Hour Sprint by Skill:</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {skillPills.map(skill => {
            const isSelected =
              activeSkill.toLowerCase() === skill.toLowerCase() && microProject !== null;
            return (
              <button
                key={skill}
                type="button"
                disabled={microLoading}
                onClick={() => handleMicro(skill)}
                className={clsx(
                  'pill-filter cursor-pointer',
                  isSelected ? 'pill-filter-active' : 'pill-filter-inactive',
                )}
              >
                {microLoading && activeSkill === skill ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <span>+</span>
                )}
                {skill}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="text-sm text-[#E11D48] bg-rose-50 border border-rose-200 rounded-xl px-4 py-3">
          {error}
        </div>
      )}

      {/* Overall Completion Bar + Concise Micro-Project Summary Banner */}
      {(roadmap.length > 0 || microProject) && (
        <div className="grid lg:grid-cols-2 gap-4">
          {roadmap.length > 0 && (
            <div className="card flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-sm font-bold text-[#1F1218]">
                  Overall Roadmap Progress
                </span>
                <span className="text-sm font-bold text-[#5A002C] tabular-nums">
                  {completionPct}% ({completedTasks}/{totalTasks})
                </span>
              </div>
              <div className="h-2.5 bg-[#EDE5E0] rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#5A002C] via-[#00B87C] to-[#00D492] transition-all duration-500"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
              <p className="text-xs text-[#5C4B51] mt-2.5">
                Check off daily milestones below to boost your Career Readiness score.
              </p>
            </div>
          )}

          {microProject && (
            <div className="card border-[#EEDCC7] bg-gradient-to-br from-[#FBF2E8]/70 via-[#FFFFFF] to-[#E8FBF4]/40 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5A002C] bg-[#FBF2E8] border border-[#EEDCC7] px-2.5 py-0.5 rounded-full">
                    <Zap className="w-3 h-3 text-[#D97706]" /> {microProject.hours_estimate ?? 48}h Weekend Spec
                  </div>
                  <button
                    type="button"
                    onClick={() => setMicroDrawerOpen(true)}
                    className="text-xs font-semibold text-[#5A002C] hover:underline inline-flex items-center gap-1"
                  >
                    Open Full Spec <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <h3 className="font-bold text-[#1F1218] mt-2">{microProject.title}</h3>
                <p className="text-xs text-[#5C4B51] mt-1 line-clamp-2">{microProject.tagline}</p>
              </div>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex flex-wrap gap-1.5">
                  {microProject.tech_stack?.slice(0, 3).map(t => (
                    <span key={t} className="skill-badge skill-badge-indigo bg-[#FFFFFF]">
                      {t}
                    </span>
                  ))}
                </div>
                {microProject.resume_bullet && (
                  <CopyButton text={microProject.resume_bullet} label="Copy Resume Bullet" />
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Week-by-Week Accordion Cards */}
      {roadmap.length > 0 ? (
        <div className="space-y-3">
          {roadmap.map(week => {
            const isOpen = openWeek === week.week;
            const tasks = week.daily_tasks ?? [];
            const doneCount = tasks.filter((_, i) => checklist[`w${week.week}-d${i}`]).length;
            const weekPct = tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : 0;

            return (
              <div
                key={week.week}
                className="card p-0 overflow-hidden transition-all duration-150 hover:border-[#5A002C]/40"
              >
                <button
                  type="button"
                  onClick={() => setOpenWeek(isOpen ? -1 : week.week)}
                  className="w-full px-6 py-4 flex items-center gap-4 text-left hover:bg-[#FDFBF9] transition-colors"
                >
                  <div
                    className={clsx(
                      'w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 transition-colors',
                      weekPct === 100
                        ? 'bg-[#00B87C] text-white'
                        : 'bg-[#FBF2E8] text-[#5A002C] border border-[#EEDCC7]',
                    )}
                  >
                    W{week.week}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-[#1F1218]">{week.theme}</h3>
                    </div>
                    <div className="flex items-center gap-3 mt-1.5">
                      <div className="w-32 sm:w-44 h-1.5 bg-[#EDE5E0] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#00B87C] rounded-full transition-all duration-500"
                          style={{ width: `${weekPct}%` }}
                        />
                      </div>
                      <span className="text-xs text-[#5C4B51] tabular-nums">
                        {doneCount}/{tasks.length} tasks
                      </span>
                    </div>
                  </div>

                  <div className="hidden md:flex flex-wrap gap-1.5">
                    {week.focus_skills?.slice(0, 3).map(s => (
                      <span key={s} className="skill-badge skill-badge-indigo">
                        {s}
                      </span>
                    ))}
                  </div>

                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-[#5C4B51] shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#5C4B51] shrink-0" />
                  )}
                </button>

                {isOpen && (
                  <div className="px-6 pb-6 pt-3 border-t border-[#E8DFDA]/70 space-y-4 animate-fade-in">
                    <div className="divide-y divide-[#E8DFDA]/60">
                      {tasks.map((task, idx) => {
                        const key = `w${week.week}-d${idx}`;
                        const checked = !!checklist[key];
                        return (
                          <div
                            key={key}
                            onClick={() => onToggleTask(key)}
                            className={clsx(
                              'flex items-start gap-3 py-3 cursor-pointer group transition-opacity',
                              checked && 'opacity-60',
                            )}
                          >
                            {checked ? (
                              <CheckSquare className="w-4 h-4 text-[#00B87C] mt-0.5 shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 text-[#C7B3AA] group-hover:text-[#5A002C] mt-0.5 shrink-0" />
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2.5 flex-wrap">
                                <span className="text-xs font-bold text-[#5C4B51] w-9 shrink-0">
                                  {task.day}
                                </span>
                                <span
                                  className={clsx(
                                    'text-sm text-[#1F1218]',
                                    checked && 'line-through',
                                  )}
                                >
                                  {task.task}
                                </span>
                                <span className="text-xs text-[#5C4B51] ml-auto">
                                  {task.duration_min} min
                                </span>
                              </div>
                              {task.resource_url && (
                                <a
                                  href={task.resource_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={e => e.stopPropagation()}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#5A002C] hover:underline mt-1 ml-11"
                                >
                                  <ExternalLink className="w-3 h-3" /> Open Resource
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {week.checkpoint && (
                      <div className="bg-[#E8FBF4]/70 border border-[#00D492]/40 rounded-xl p-4 flex items-start gap-3">
                        <Target className="w-4 h-4 text-[#008C5E] mt-0.5 shrink-0" />
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-[#008C5E]">
                            Week {week.week} Checkpoint
                          </p>
                          <p className="text-sm text-[#1F1218] mt-0.5">{week.checkpoint}</p>
                        </div>
                      </div>
                    )}

                    {week.resources && week.resources.length > 0 && (
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-[#5C4B51] mb-2">
                          Curated Free Resources
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {week.resources.map((r, i) => (
                            <a
                              key={i}
                              href={r.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A002C] bg-[#FBF2E8] border border-[#EEDCC7] px-3 py-1.5 rounded-full hover:bg-[#F5E6D5] transition-colors"
                            >
                              <ExternalLink className="w-3 h-3" />
                              {r.title}
                              {r.platform && <span className="text-[#5C4B51]">· {r.platform}</span>}
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card text-center py-20">
          <div className="w-12 h-12 rounded-2xl bg-[#FBF2E8] text-[#5A002C] flex items-center justify-center mx-auto mb-3">
            <Map className="w-6 h-6" />
          </div>
          <p className="font-semibold text-[#1F1218]">No learning roadmap generated yet</p>
          <p className="text-sm text-[#5C4B51] mt-1">
            Click &quot;Generate Roadmap&quot; or select any missing skill above for a 48-hour weekend project.
          </p>
        </div>
      )}

      {/* 48-Hour Weekend Spec Slide-Over Drawer */}
      <SlideOverDrawer
        open={microDrawerOpen && microProject !== null}
        onClose={() => setMicroDrawerOpen(false)}
        title={microProject?.title ?? '48-Hour Micro-Project'}
        subtitle={`Skill Focus: ${currentSpecSkill}`}
        badge={
          microProject && (
            <span className="skill-badge skill-badge-amber">
              {microProject.hours_estimate ?? 48}h Weekend Spec
            </span>
          )
        }
      >
        {microProject && (
          <>
            {/* Goal */}
            <div className="bg-[#FFFFFF] border border-[#E8DFDA] rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#5A002C]">
                <Target className="w-4 h-4" />
                <span>Weekend Goal</span>
              </div>
              <p className="text-sm font-semibold text-[#1F1218] leading-relaxed">
                {microProject.tagline}
              </p>
              {microProject.why_this_matters && (
                <p className="text-xs text-[#5C4B51] leading-relaxed pt-2 border-t border-[#E8DFDA]/70">
                  <span className="font-semibold text-[#1F1218]">Why it matters: </span>
                  {microProject.why_this_matters}
                </p>
              )}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {microProject.tech_stack?.map(t => (
                  <span key={t} className="skill-badge skill-badge-indigo">
                    {t}
                  </span>
                ))}
              </div>
            </div>

            {/* Folder Structure Tree */}
            <div className="bg-[#FFFFFF] border border-[#E8DFDA] rounded-2xl p-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#5C4B51]">
                  <FolderTree className="w-4 h-4 text-[#5A002C]" />
                  <span>Folder Structure</span>
                </div>
                <CopyButton text={folderTree} label="Copy Tree" />
              </div>
              <pre className="text-xs font-mono text-[#1F1218] bg-[#FDFBF9] border border-[#E8DFDA] rounded-xl p-4 overflow-x-auto leading-relaxed">
                {folderTree}
              </pre>
            </div>

            {/* Hour-by-Hour Sat–Sun Checklist */}
            {microProject.phases && microProject.phases.length > 0 && (
              <div className="bg-[#FFFFFF] border border-[#E8DFDA] rounded-2xl p-5 space-y-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#5C4B51]">
                  <Clock className="w-4 h-4 text-[#D97706]" />
                  <span>Hour-by-Hour Sat–Sun Checklist</span>
                </div>
                <div className="space-y-3">
                  {microProject.phases.map((phase, pIdx) => {
                    const slot = TIME_SLOTS[pIdx] ?? `Block ${pIdx + 1}`;
                    return (
                      <div
                        key={pIdx}
                        className="rounded-xl border border-[#E8DFDA] bg-[#FDFBF9] p-3.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#5A002C]">
                            {phase.phase}
                          </span>
                          <span className="text-[11px] font-semibold text-[#5C4B51] bg-[#FFFFFF] border border-[#E8DFDA] px-2 py-0.5 rounded-full">
                            {slot} ({phase.hours}h)
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {(phase.tasks ?? []).map((t, tIdx) => {
                            const key = `p${pIdx}-t${tIdx}`;
                            const done = !!sprintChecklist[key];
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() => toggleSprintItem(key)}
                                className={clsx(
                                  'w-full flex items-start gap-2.5 text-left text-xs py-1 transition-opacity',
                                  done ? 'opacity-60 line-through text-[#5C4B51]' : 'text-[#1F1218]',
                                )}
                              >
                                {done ? (
                                  <CheckSquare className="w-4 h-4 text-[#00B87C] shrink-0 mt-0.5" />
                                ) : (
                                  <Square className="w-4 h-4 text-[#C7B3AA] shrink-0 mt-0.5" />
                                )}
                                <span>{t}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 1-Click Copyable Resume Bullet Point */}
            {microProject.resume_bullet && (
              <div className="bg-[#E8FBF4]/70 border border-[#00D492]/40 rounded-2xl p-5">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#008C5E]">
                    1-Click Copyable Resume Bullet Point
                  </p>
                  <CopyButton text={microProject.resume_bullet} />
                </div>
                <p className="text-sm font-mono text-[#1F1218] leading-relaxed">
                  {microProject.resume_bullet}
                </p>
              </div>
            )}

            {microProject.deliverables && microProject.deliverables.length > 0 && (
              <div className="bg-[#FFFFFF] border border-[#E8DFDA] rounded-2xl p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-[#5C4B51] mb-2.5">
                  Weekend Deliverables
                </p>
                <ul className="space-y-1.5">
                  {microProject.deliverables.map((d, i) => (
                    <li key={i} className="text-sm text-[#1F1218] flex items-start gap-2">
                      <span className="text-[#00B87C] font-bold">✓</span>
                      <span>{d}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {microProject.resources && microProject.resources.length > 0 && (
              <div className="bg-[#FFFFFF] border border-[#E8DFDA] rounded-2xl p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-[#5C4B51] mb-2.5">
                  Reference Tutorials
                </p>
                <div className="flex flex-wrap gap-2">
                  {microProject.resources.map((r, i) => (
                    <a
                      key={i}
                      href={r.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A002C] bg-[#FBF2E8] border border-[#EEDCC7] px-3 py-1.5 rounded-full hover:bg-[#F5E6D5] transition-colors"
                    >
                      <ExternalLink className="w-3 h-3" /> {r.title}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </SlideOverDrawer>
    </div>
  );
}
