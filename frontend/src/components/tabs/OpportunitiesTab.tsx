'use client';

import { useState, useMemo } from 'react';
import {
  Search,
  ShieldCheck,
  ShieldAlert,
  TrendingUp,
  AlertTriangle,
  ExternalLink,
  Loader2,
  RefreshCw,
  FileText,
  ArrowUpRight,
  Sparkles,
  CheckCircle2,
  XCircle,
  Star,
} from 'lucide-react';
import clsx from 'clsx';
import type { AgentTraceItem, JobMatch, GapItem, Profile } from '@/types';
import { scoutJobs, getGaps } from '@/lib/api';
import AnimatedRing from '@/components/ui/AnimatedRing';
import SlideOverDrawer from '@/components/ui/SlideOverDrawer';

interface Props {
  profile: Profile | null;
  jobs: JobMatch[];
  gaps: GapItem[];
  onScoutComplete: (jobs: JobMatch[], gaps: GapItem[]) => void;
  onGapsUpdated: (gaps: GapItem[]) => void;
  appendTrace: (items: AgentTraceItem[]) => void;
  setAgentStatus: (status: string | null) => void;
  onNextStep: () => void;
}

type JobFilter = 'all' | 'top' | 'verified' | 'scam';

const COMMON_SKILLS = [
  'Python', 'TypeScript', 'JavaScript', 'React', 'Node.js', 'FastAPI', 'SQL',
  'PostgreSQL', 'Docker', 'Kubernetes', 'PyTorch', 'TensorFlow', 'AWS', 'GCP',
  'System Design', 'GraphQL', 'Go', 'Rust', 'C++', 'Java', 'Spark', 'Airflow',
  'Git', 'REST APIs', 'CI/CD', 'Terraform', 'RAG', 'LLMs', 'Statistics',
];

function TrustBadge({ score }: { score: number }) {
  const isHigh = score >= 70;
  const isMed = score >= 40;
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border',
        isHigh
          ? 'bg-[#E8FBF4] text-[#008C5E] border-[#00D492]/40'
          : isMed
            ? 'bg-amber-50 text-[#D97706] border-amber-200'
            : 'bg-rose-50 text-[#E11D48] border-rose-200',
      )}
    >
      {isHigh ? <ShieldCheck className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}
      {score}% Trust
    </span>
  );
}

interface CustomJdAnalysis {
  matchScore: number;
  trustScore: number;
  redFlags: string[];
  matched: string[];
  missingMustHaves: string[];
  niceToHaves: string[];
  rawText: string;
}

function analyzeCustomJdText(text: string, profileSkills: string[]): CustomJdAnalysis {
  const lower = text.toLowerCase();
  const profileLower = profileSkills.map(s => s.toLowerCase());

  const detectedSkills = COMMON_SKILLS.filter(s => lower.includes(s.toLowerCase()));
  const skillsPool = detectedSkills.length > 0 ? detectedSkills : ['Python', 'SQL', 'System Design', 'Docker'];

  const matched = skillsPool.filter(s =>
    profileLower.some(ps => ps.includes(s.toLowerCase()) || s.toLowerCase().includes(ps)),
  );
  const missing = skillsPool.filter(s => !matched.includes(s));

  const splitIdx = Math.ceil(missing.length * 0.65);
  const missingMustHaves = missing.slice(0, splitIdx);
  const niceToHaves = missing.slice(splitIdx);

  const redFlags: string[] = [];
  if (/fee|deposit|bitcoin|crypto payment|send money/.test(lower)) {
    redFlags.push('Requests upfront fee or cryptocurrency payment');
  }
  if (/telegram|whatsapp|dm us/.test(lower)) {
    redFlags.push('Recruits via informal messaging apps instead of ATS');
  }
  if (/no interview|no experience needed|\$500\/hr|\$200\/hr/.test(lower)) {
    redFlags.push('Unrealistic compensation or no-interview claim');
  }

  const matchScore = Math.round((matched.length / Math.max(skillsPool.length, 1)) * 100);
  const trustScore = Math.max(10, 96 - redFlags.length * 32);

  return {
    matchScore,
    trustScore,
    redFlags,
    matched,
    missingMustHaves,
    niceToHaves,
    rawText: text,
  };
}

export default function OpportunitiesTab({
  profile,
  jobs,
  gaps,
  onScoutComplete,
  onGapsUpdated,
  appendTrace,
  setAgentStatus,
  onNextStep,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [gapLoading, setGapLoading] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<JobFilter>('all');
  const [selectedJob, setSelectedJob] = useState<JobMatch | null>(null);
  const [customJdOpen, setCustomJdOpen] = useState(false);
  const [jdPaste, setJdPaste] = useState('');
  const [customResult, setCustomResult] = useState<CustomJdAnalysis | null>(null);

  const handleScout = async () => {
    setLoading(true);
    setError('');
    setAgentStatus(
      'ScoutAgent is running Gemini vector search & Ghost-Job scam detection across 24 listings…',
    );
    try {
      const res = await scoutJobs(profile?.github_username || undefined, true);
      onScoutComplete(res.result.matched_jobs, res.result.gaps);
      appendTrace(res.agent_trace);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Scout failed');
    } finally {
      setLoading(false);
      setAgentStatus(null);
    }
  };

  const handleGapRefresh = async () => {
    setGapLoading(true);
    setAgentStatus('ScoutAgent is refreshing your JD Skill Gap Matrix…');
    try {
      const res = await getGaps();
      onGapsUpdated(res.result.gaps);
      appendTrace(res.agent_trace);
    } catch {
      // keep existing gaps
    } finally {
      setGapLoading(false);
      setAgentStatus(null);
    }
  };

  const handleAnalyzeCustomJd = () => {
    if (!jdPaste.trim()) return;
    const analysis = analyzeCustomJdText(jdPaste, profile?.skills ?? ['Python', 'React', 'SQL', 'Docker']);
    setCustomResult(analysis);
  };

  const counts = useMemo(() => ({
    all: jobs.length,
    top: jobs.filter(j => j.match_score >= 60 && j.trust_score >= 30).length,
    verified: jobs.filter(j => j.trust_score >= 70).length,
    scam: jobs.filter(j => j.trust_score < 30).length,
  }), [jobs]);

  const filteredJobs = useMemo(() => {
    if (filter === 'top') return jobs.filter(j => j.match_score >= 60 && j.trust_score >= 30);
    if (filter === 'verified') return jobs.filter(j => j.trust_score >= 70);
    if (filter === 'scam') return jobs.filter(j => j.trust_score < 30);
    return jobs;
  }, [jobs, filter]);

  // Aggregate Matched, Missing Must-Haves, and Nice-to-Haves for the Gap Matrix summary
  const matrixSummary = useMemo(() => {
    const matchedSet = new Set<string>(profile?.skills ?? []);
    jobs
      .filter(j => j.trust_score >= 30)
      .forEach(j => j.matched_skills?.forEach(s => matchedSet.add(s)));

    const mustHaves = gaps.filter(g => g.urgency === 'High').map(g => g.skill);
    const niceToHaves = gaps.filter(g => g.urgency !== 'High').map(g => g.skill);

    return {
      matched: Array.from(matchedSet).slice(0, 12),
      mustHaves,
      niceToHaves,
    };
  }, [profile, jobs, gaps]);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#5A002C] bg-[#FBF2E8] border border-[#EEDCC7] px-2.5 py-1 rounded-full mb-1.5">
            <Search className="w-3.5 h-3.5" /> Step 2 · Opportunities &amp; Gap Matrix
          </div>
          <h1 className="text-2xl font-bold text-[#1F1218] tracking-tight">
            RAG Job Scout &amp; Scam Shield
          </h1>
          <p className="text-sm text-[#5C4B51] mt-0.5">
            Semantic matching across tech internships with 0–100% Trust Scoring and live skill gap mapping.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setCustomJdOpen(true)}
            className="btn-secondary"
          >
            <FileText className="w-4 h-4 text-[#5A002C]" />
            Paste Custom JD
          </button>
          <button
            type="button"
            onClick={handleScout}
            disabled={loading}
            className="btn-primary"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Scouting…
              </>
            ) : (
              <>
                <TrendingUp className="w-4 h-4" /> Run RAG Scout
              </>
            )}
          </button>
          {gaps.length > 0 && (
            <button type="button" onClick={onNextStep} className="btn-emerald">
              <Sparkles className="w-4 h-4" /> Build Roadmap →
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="text-sm text-[#E11D48] bg-rose-50 border border-rose-200 rounded-xl px-4 py-3">
          {error}
        </div>
      )}

      {/* Filter Pills & Summary Strip */}
      {jobs.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-[#FFFFFF] border border-[#E8DFDA] rounded-2xl px-5 py-3.5 shadow-[0_1px_3px_rgba(31,18,24,0.03)]">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `All (${counts.all})` },
                { id: 'top', label: `Top Matches (${counts.top})` },
                { id: 'verified', label: `Verified (${counts.verified})` },
                { id: 'scam', label: `Scam Flagged (${counts.scam})` },
              ] as const
            ).map(pill => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilter(pill.id)}
                className={clsx(
                  'pill-filter',
                  filter === pill.id ? 'pill-filter-active' : 'pill-filter-inactive',
                )}
              >
                {pill.id === 'scam' && <AlertTriangle className="w-3 h-3" />}
                {pill.id === 'verified' && <ShieldCheck className="w-3 h-3" />}
                {pill.label}
              </button>
            ))}
          </div>
          <span className="text-xs text-[#5C4B51]">
            Click any role to open full JD &amp; gap drawer
          </span>
        </div>
      )}

      {/* Concise Summary Job Cards Grid */}
      {filteredJobs.length > 0 ? (
        <div className="grid md:grid-cols-2 gap-4">
          {filteredJobs.map(job => {
            const isScam = job.trust_score < 30;
            return (
              <div
                key={job.id}
                onClick={() => setSelectedJob(job)}
                className={clsx(
                  'card-hover cursor-pointer flex flex-col justify-between gap-4',
                  isScam && 'border-rose-200 bg-rose-50/30 hover:border-rose-300',
                )}
              >
                <div className="flex items-start gap-4">
                  <AnimatedRing score={job.match_score} size={60} strokeWidth={5} />

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-[#1F1218] leading-snug">
                        {isScam && (
                          <AlertTriangle className="w-4 h-4 text-[#E11D48] inline mr-1.5 -mt-0.5" />
                        )}
                        {job.title}
                      </h3>
                    </div>

                    <p className="text-sm text-[#5C4B51] mt-0.5">
                      {job.company} · <span className="text-[#857278]">{job.location}</span>
                    </p>

                    <div className="flex flex-wrap items-center gap-2 mt-2.5">
                      <TrustBadge score={job.trust_score} />
                      <span className="skill-badge skill-badge-slate">
                        {Math.round(job.similarity_score * 100)}% semantic
                      </span>
                      {job.stipend && (
                        <span className="text-xs font-medium text-[#5C4B51]">{job.stipend}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Concise preview footer */}
                <div className="pt-3 border-t border-[#E8DFDA]/70 flex items-center justify-between gap-2">
                  {isScam ? (
                    <span className="text-xs font-medium text-[#E11D48] truncate">
                      🚩 {job.red_flags?.[0] ?? 'Flagged as ghost/scam listing'}
                    </span>
                  ) : (
                    <div className="flex items-center gap-1.5 overflow-hidden">
                      {job.matched_skills.slice(0, 2).map(s => (
                        <span key={s} className="skill-badge skill-badge-emerald shrink-0">
                          {s}
                        </span>
                      ))}
                      {job.missing_skills.slice(0, 1).map(s => (
                        <span key={s} className="skill-badge skill-badge-rose shrink-0">
                          -{s}
                        </span>
                      ))}
                    </div>
                  )}

                  <span className="text-xs font-semibold text-[#5A002C] inline-flex items-center gap-1 shrink-0">
                    Details <ArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card text-center py-16">
          <div className="w-12 h-12 rounded-2xl bg-[#FBF2E8] text-[#5A002C] flex items-center justify-center mx-auto mb-3">
            <TrendingUp className="w-6 h-6" />
          </div>
          <p className="font-semibold text-[#1F1218]">
            {jobs.length === 0 ? 'No opportunities scouted yet' : 'No jobs match this filter'}
          </p>
          <p className="text-sm text-[#5C4B51] mt-1">
            {jobs.length === 0
              ? 'Click "Run RAG Scout" or "Load Demo Student Profile" in the top bar.'
              : 'Try switching back to "All" filter pills above.'}
          </p>
        </div>
      )}

      {/* JD Gap Matrix */}
      {gaps.length > 0 && (
        <div className="card space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="section-title">JD Skill Gap Matrix</h2>
              <p className="text-sm text-[#5C4B51] mt-0.5">
                Cross-referenced against your verified profile and target internships.
              </p>
            </div>
            <button
              type="button"
              onClick={handleGapRefresh}
              disabled={gapLoading}
              className="btn-secondary self-start"
            >
              <RefreshCw className={clsx('w-3.5 h-3.5', gapLoading && 'animate-spin')} />
              Refresh Gaps
            </button>
          </div>

          {/* 3-Column Overview: Matched / Missing Must-Haves / Nice-to-Haves */}
          <div className="grid md:grid-cols-3 gap-4">
            <div className="rounded-xl bg-[#E8FBF4]/70 border border-[#00D492]/40 p-4">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#008C5E] mb-3">
                <CheckCircle2 className="w-4 h-4" /> Matched Skills ({matrixSummary.matched.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {matrixSummary.matched.map(s => (
                  <span key={s} className="skill-badge skill-badge-emerald bg-[#FFFFFF]">
                    {s}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-rose-50/70 border border-rose-200/80 p-4">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#E11D48] mb-3">
                <XCircle className="w-4 h-4" /> Missing Must-Haves ({matrixSummary.mustHaves.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {matrixSummary.mustHaves.length > 0 ? (
                  matrixSummary.mustHaves.map(s => (
                    <span key={s} className="skill-badge skill-badge-rose bg-[#FFFFFF]">
                      {s}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-[#5C4B51]">No high-priority gaps!</span>
                )}
              </div>
            </div>

            <div className="rounded-xl bg-[#FBF2E8]/80 border border-[#EEDCC7] p-4">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5A002C] mb-3">
                <Star className="w-4 h-4" /> Nice-to-Haves ({matrixSummary.niceToHaves.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {matrixSummary.niceToHaves.length > 0 ? (
                  matrixSummary.niceToHaves.map(s => (
                    <span key={s} className="skill-badge skill-badge-amber bg-[#FFFFFF]">
                      {s}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-[#5C4B51]">All bonus skills covered!</span>
                )}
              </div>
            </div>
          </div>

          {/* Priority Demand Cards */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {gaps.map(gap => (
              <div
                key={gap.id}
                className="rounded-xl border border-[#E8DFDA] bg-[#FDFBF9] p-4"
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="font-bold text-sm text-[#1F1218]">{gap.skill}</span>
                  <span
                    className={clsx(
                      'text-[10px] px-2 py-0.5 rounded-full font-bold',
                      gap.urgency === 'High'
                        ? 'bg-rose-100 text-[#E11D48]'
                        : gap.urgency === 'Medium'
                          ? 'bg-amber-100 text-[#D97706]'
                          : 'bg-[#F7F3F0] text-[#5C4B51]',
                    )}
                  >
                    {gap.urgency}
                  </span>
                </div>
                <div className="h-1.5 bg-[#EDE5E0] rounded-full overflow-hidden mb-1.5">
                  <div
                    className="h-full rounded-full bg-[#5A002C] transition-all duration-700"
                    style={{ width: `${Math.min(100, gap.frequency * 22)}%` }}
                  />
                </div>
                <p className="text-xs text-[#5C4B51] mb-2">
                  Required by {gap.frequency} matched {gap.frequency === 1 ? 'role' : 'roles'}
                </p>
                <div className="flex flex-wrap gap-1">
                  {gap.jobs_requiring.slice(0, 2).map((j, i) => (
                    <span
                      key={i}
                      className="text-[10px] text-[#5C4B51] bg-[#FFFFFF] border border-[#E8DFDA] px-2 py-0.5 rounded-md truncate max-w-full"
                    >
                      {j}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full JD & Gap Breakdown Slide-Over Drawer */}
      <SlideOverDrawer
        open={selectedJob !== null}
        onClose={() => setSelectedJob(null)}
        title={selectedJob?.title ?? ''}
        subtitle={
          selectedJob
            ? `${selectedJob.company} · ${selectedJob.location} · ${selectedJob.stipend}`
            : undefined
        }
        badge={selectedJob ? <TrustBadge score={selectedJob.trust_score} /> : undefined}
        footer={
          selectedJob && selectedJob.trust_score >= 30 && selectedJob.apply_link ? (
            <a
              href={selectedJob.apply_link}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary"
            >
              Apply on Company Portal <ExternalLink className="w-4 h-4" />
            </a>
          ) : (
            <button type="button" onClick={() => setSelectedJob(null)} className="btn-secondary">
              Close
            </button>
          )
        }
      >
        {selectedJob && (
          <>
            <div className="bg-[#FFFFFF] border border-[#E8DFDA] rounded-2xl p-5 flex items-center gap-5">
              <AnimatedRing score={selectedJob.match_score} size={76} strokeWidth={6} />
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="skill-badge skill-badge-indigo">
                    Semantic Similarity: {Math.round(selectedJob.similarity_score * 100)}%
                  </span>
                  <span className="skill-badge skill-badge-slate">
                    Posted {selectedJob.posted_days_ago}d ago
                  </span>
                </div>
                <p className="text-sm text-[#5C4B51] leading-relaxed">
                  {selectedJob.match_summary}
                </p>
              </div>
            </div>

            {selectedJob.red_flags && selectedJob.red_flags.length > 0 && (
              <div className="bg-rose-50 border border-rose-200 rounded-2xl p-5">
                <div className="flex items-center gap-2 text-sm font-bold text-[#E11D48] mb-2">
                  <ShieldAlert className="w-4 h-4" /> Ghost-Job &amp; Scam Detector Red Flags
                </div>
                <ul className="space-y-1.5">
                  {selectedJob.red_flags.map((flag, i) => (
                    <li key={i} className="text-sm text-[#E11D48] flex items-start gap-2">
                      <span>•</span>
                      <span>{flag}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid sm:grid-cols-3 gap-4">
              <div className="bg-[#FFFFFF] border border-[#E8DFDA] rounded-2xl p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#008C5E] mb-2.5">
                  Matched Skills
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedJob.matched_skills.length > 0 ? (
                    selectedJob.matched_skills.map(s => (
                      <span key={s} className="skill-badge skill-badge-emerald">
                        {s}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-[#5C4B51]">None yet</span>
                  )}
                </div>
              </div>

              <div className="bg-[#FFFFFF] border border-[#E8DFDA] rounded-2xl p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#E11D48] mb-2.5">
                  Missing Must-Haves
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedJob.missing_skills.length > 0 ? (
                    selectedJob.missing_skills.map(s => (
                      <span key={s} className="skill-badge skill-badge-rose">
                        {s}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-[#5C4B51]">All covered!</span>
                  )}
                </div>
              </div>

              <div className="bg-[#FFFFFF] border border-[#E8DFDA] rounded-2xl p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#D97706] mb-2.5">
                  Nice-to-Haves / Core
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedJob.skills_required.map(s => (
                    <span key={s} className="skill-badge skill-badge-amber">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </SlideOverDrawer>

      {/* Custom JD Analyzer Slide-Over Drawer */}
      <SlideOverDrawer
        open={customJdOpen}
        onClose={() => setCustomJdOpen(false)}
        title="Custom JD Analyzer"
        subtitle="Paste any job description to compare skills and check scam red flags."
      >
        <div className="bg-[#FFFFFF] border border-[#E8DFDA] rounded-2xl p-5 space-y-4">
          <textarea
            className="input-field h-40 resize-none"
            placeholder="Paste a full job description here (requirements, stipend, application link)…"
            value={jdPaste}
            onChange={e => setJdPaste(e.target.value)}
          />
          <button
            type="button"
            onClick={handleAnalyzeCustomJd}
            disabled={!jdPaste.trim()}
            className="btn-primary w-full"
          >
            <Sparkles className="w-4 h-4" /> Analyze JD Fit &amp; Trust Score
          </button>
        </div>

        {customResult && (
          <div className="space-y-4 animate-fade-in">
            <div className="bg-[#FFFFFF] border border-[#E8DFDA] rounded-2xl p-5 flex items-center gap-5">
              <AnimatedRing score={customResult.matchScore} size={72} strokeWidth={6} />
              <div>
                <TrustBadge score={customResult.trustScore} />
                <p className="text-sm text-[#5C4B51] mt-2">
                  Matched {customResult.matched.length} skills against your current profile.
                </p>
              </div>
            </div>

            {customResult.redFlags.length > 0 && (
              <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 space-y-1">
                <p className="text-xs font-bold text-[#E11D48] uppercase">Scam Signals Detected</p>
                {customResult.redFlags.map((f, i) => (
                  <p key={i} className="text-sm text-[#E11D48]">• {f}</p>
                ))}
              </div>
            )}

            <div className="grid sm:grid-cols-3 gap-3">
              <div className="bg-[#FFFFFF] border border-[#E8DFDA] rounded-xl p-4">
                <p className="text-xs font-bold text-[#008C5E] uppercase mb-2">Matched</p>
                <div className="flex flex-wrap gap-1.5">
                  {customResult.matched.map(s => (
                    <span key={s} className="skill-badge skill-badge-emerald">{s}</span>
                  ))}
                </div>
              </div>
              <div className="bg-[#FFFFFF] border border-[#E8DFDA] rounded-xl p-4">
                <p className="text-xs font-bold text-[#E11D48] uppercase mb-2">Missing Must-Haves</p>
                <div className="flex flex-wrap gap-1.5">
                  {customResult.missingMustHaves.map(s => (
                    <span key={s} className="skill-badge skill-badge-rose">{s}</span>
                  ))}
                </div>
              </div>
              <div className="bg-[#FFFFFF] border border-[#E8DFDA] rounded-xl p-4">
                <p className="text-xs font-bold text-[#D97706] uppercase mb-2">Nice-to-Haves</p>
                <div className="flex flex-wrap gap-1.5">
                  {customResult.niceToHaves.map(s => (
                    <span key={s} className="skill-badge skill-badge-amber">{s}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}
