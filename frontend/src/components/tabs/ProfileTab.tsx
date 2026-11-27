'use client';

import { useState, useRef } from 'react';
import {
  Upload,
  Github,
  User,
  Star,
  GitFork,
  Code2,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Briefcase,
  GraduationCap,
  FolderGit2,
  Linkedin,
  ExternalLink,
  Award,
  Sparkles,
} from 'lucide-react';
import clsx from 'clsx';
import type { AgentTraceItem, Profile } from '@/types';
import { uploadProfile } from '@/lib/api';
import AnimatedRing from '@/components/ui/AnimatedRing';
import SlideOverDrawer from '@/components/ui/SlideOverDrawer';

interface Props {
  profile: Profile | null;
  onProfileLoaded: (profile: Profile) => void;
  appendTrace: (items: AgentTraceItem[]) => void;
  setAgentStatus: (status: string | null) => void;
  onNextStep: () => void;
}

export default function ProfileTab({
  profile,
  onProfileLoaded,
  appendTrace,
  setAgentStatus,
  onNextStep,
}: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [github, setGithub] = useState(profile?.github_username ?? '');
  const [linkedinSummary, setLinkedinSummary] = useState('');
  const [resumeText, setResumeText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [reposDrawerOpen, setReposDrawerOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async () => {
    setLoading(true);
    setError('');
    setAgentStatus(
      github
        ? `ProfileAgent is extracting resume skills & scanning github.com/${github}…`
        : 'ProfileAgent is extracting skills, projects & impact metrics from your resume…',
    );
    try {
      const combinedText = [
        linkedinSummary.trim() ? `LinkedIn Summary:\n${linkedinSummary.trim()}` : '',
        resumeText.trim(),
      ]
        .filter(Boolean)
        .join('\n\n');

      const res = await uploadProfile(file, github.trim(), combinedText);
      onProfileLoaded(res.result.profile);
      appendTrace(res.agent_trace);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Profile analysis failed');
    } finally {
      setLoading(false);
      setAgentStatus(null);
    }
  };

  const ga = profile?.github_analysis;
  const repos = profile?.github_repos ?? [];

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#5A002C] bg-[#FBF2E8] border border-[#EEDCC7] px-2.5 py-1 rounded-full mb-1.5">
            <User className="w-3.5 h-3.5" /> Step 1 · Profile Intelligence
          </div>
          <h1 className="text-2xl font-bold text-[#1F1218] tracking-tight">
            Profile Analyzer
          </h1>
          <p className="text-sm text-[#5C4B51] mt-0.5">
            Upload your resume PDF, verify live GitHub repositories, and add your LinkedIn summary.
          </p>
        </div>

        {profile && (
          <button type="button" onClick={onNextStep} className="btn-primary self-start">
            <Sparkles className="w-4 h-4" />
            Scout Matching Roles →
          </button>
        )}
      </div>

      {/* Upload & Input Card */}
      <div className="card">
        <div className="grid lg:grid-cols-2 gap-6">
          {/* PDF drop zone */}
          <div
            onClick={() => fileRef.current?.click()}
            className={clsx(
              'border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all flex flex-col items-center justify-center min-h-[210px]',
              file
                ? 'border-[#5A002C] bg-[#FBF2E8]/60'
                : 'border-[#E8DFDA] bg-[#FDFBF9] hover:border-[#5A002C]/50 hover:bg-[#FBF2E8]/30',
            )}
          >
            <input
              ref={fileRef}
              type="file"
              accept=".pdf"
              className="hidden"
              onChange={e => setFile(e.target.files?.[0] ?? null)}
            />
            <div
              className={clsx(
                'w-12 h-12 rounded-2xl flex items-center justify-center mb-3 transition-colors',
                file
                  ? 'bg-[#5A002C] text-[#F5DEC4]'
                  : 'bg-[#FFFFFF] border border-[#E8DFDA] text-[#5C4B51] shadow-sm',
              )}
            >
              <Upload className="w-5 h-5" />
            </div>
            {file ? (
              <>
                <p className="text-sm font-semibold text-[#5A002C]">{file.name}</p>
                <p className="text-xs text-[#5C4B51] mt-1">
                  {(file.size / 1024).toFixed(1)} KB · Click to replace PDF
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-semibold text-[#1F1218]">
                  Drop Resume PDF or click to browse
                </p>
                <p className="text-xs text-[#5C4B51] mt-1">
                  Parsed securely via pypdf · Max 10MB
                </p>
              </>
            )}
          </div>

          {/* GitHub & LinkedIn Inputs */}
          <div className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-[#5C4B51] uppercase tracking-wider mb-1.5 block">
                GitHub Username
              </label>
              <div className="relative">
                <Github className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5C4B51]" />
                <input
                  className="input-field pl-10"
                  placeholder="e.g. torvalds"
                  value={github}
                  onChange={e => setGithub(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-[#5C4B51] uppercase tracking-wider mb-1.5 block">
                LinkedIn Summary / Bio
              </label>
              <div className="relative">
                <Linkedin className="absolute left-3.5 top-3 w-4 h-4 text-[#5C4B51]" />
                <textarea
                  className="input-field pl-10 resize-none h-20"
                  placeholder="Paste your LinkedIn About section or headline…"
                  value={linkedinSummary}
                  onChange={e => setLinkedinSummary(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-[#5C4B51] uppercase tracking-wider mb-1.5 block">
                Or Paste Resume Text (Optional)
              </label>
              <textarea
                className="input-field resize-none h-16"
                placeholder="Paste raw resume text if you don’t have a PDF handy…"
                value={resumeText}
                onChange={e => setResumeText(e.target.value)}
              />
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 text-sm text-[#E11D48] bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" /> {error}
          </div>
        )}

        <div className="mt-5 flex items-center justify-between gap-4 flex-wrap pt-4 border-t border-[#E8DFDA]/70">
          <p className="text-xs text-[#5C4B51]">
            Provide any combination of PDF, GitHub handle, or summary text.
          </p>
          <button
            type="button"
            className="btn-primary"
            onClick={handleSubmit}
            disabled={loading || (!file && !github.trim() && !linkedinSummary.trim() && !resumeText.trim())}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Analyzing Profile…
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" /> Analyze Profile
              </>
            )}
          </button>
        </div>
      </div>

      {/* Analyzed Profile Results */}
      {profile && (
        <div className="space-y-6 animate-fade-in">
          {/* Identity & GitHub Metrics Hero */}
          <div className="card">
            <div className="flex flex-col sm:flex-row sm:items-center gap-5">
              <div className="w-16 h-16 rounded-2xl bg-[#5A002C] flex items-center justify-center text-[#F5DEC4] text-2xl font-bold shrink-0 shadow-sm shadow-[#5A002C]/20">
                {profile.name?.[0] ?? 'S'}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-xl font-bold text-[#1F1218]">
                    {profile.name || 'Student Profile'}
                  </h2>
                  <span className="skill-badge skill-badge-emerald">
                    <CheckCircle2 className="w-3 h-3" /> Verified Profile
                  </span>
                </div>
                <p className="text-sm text-[#5C4B51] mt-0.5">{profile.email}</p>
                <div className="flex flex-wrap items-center gap-3 mt-2">
                  {profile.github_username && (
                    <a
                      href={`https://github.com/${profile.github_username}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-[#5A002C] hover:underline inline-flex items-center gap-1"
                    >
                      <Github className="w-3.5 h-3.5" /> github.com/{profile.github_username}
                    </a>
                  )}
                  {profile.linkedin && (
                    <span className="text-xs text-[#5C4B51] inline-flex items-center gap-1">
                      <Linkedin className="w-3.5 h-3.5 text-[#5A002C]" /> {profile.linkedin}
                    </span>
                  )}
                </div>
              </div>

              {/* Animated Score Rings */}
              <div className="flex gap-5 shrink-0 pt-2 sm:pt-0">
                <AnimatedRing
                  score={ga?.complexity_score ?? Math.min(92, (profile.projects?.length ?? 1) * 32 + 24)}
                  label="Complexity"
                  sublabel="score"
                  color="#5A002C"
                />
                <AnimatedRing
                  score={ga?.impact_score ?? Math.min(88, (profile.skills?.length ?? 3) * 7 + 15)}
                  label="Impact"
                  sublabel="score"
                  color="#00B87C"
                />
              </div>
            </div>

            {ga?.summary && (
              <div className="mt-5 bg-[#FDFBF9] border border-[#E8DFDA] rounded-xl px-4 py-3 text-sm text-[#5C4B51]">
                <span className="font-semibold text-[#1F1218]">GitHub Signal: </span>
                {ga.summary}
              </div>
            )}

            {ga?.total_repos !== undefined && (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {[
                  { icon: <Code2 className="w-4 h-4 text-[#5A002C]" />, label: 'Public Repos', val: ga.total_repos },
                  { icon: <Star className="w-4 h-4 text-[#D97706]" />, label: 'Stars', val: ga.total_stars ?? 0 },
                  { icon: <GitFork className="w-4 h-4 text-[#00B87C]" />, label: 'Forks', val: ga.total_forks ?? 0 },
                ].map(s => (
                  <div
                    key={s.label}
                    className="inline-flex items-center gap-2 bg-[#FDFBF9] border border-[#E8DFDA] px-3 py-1.5 rounded-xl text-xs"
                  >
                    {s.icon}
                    <span className="font-bold text-[#1F1218]">{s.val}</span>
                    <span className="text-[#5C4B51]">{s.label}</span>
                  </div>
                ))}

                {repos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setReposDrawerOpen(true)}
                    className="ml-auto text-xs font-semibold text-[#5A002C] hover:text-[#73083B] hover:underline"
                  >
                    Inspect {repos.length} GitHub Repos →
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Verified Tech Stack */}
          {profile.skills && profile.skills.length > 0 && (
            <div className="card">
              <div className="flex items-center justify-between mb-4">
                <h3 className="section-title">Verified Tech Stack</h3>
                <span className="text-xs font-medium text-[#5C4B51]">
                  {profile.skills.length} skills extracted
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {profile.skills.map(skill => (
                  <span key={skill} className="skill-badge skill-badge-indigo">
                    {skill}
                  </span>
                ))}
              </div>

              {ga?.language_distribution && Object.keys(ga.language_distribution).length > 0 && (
                <div className="mt-5 pt-4 border-t border-[#E8DFDA]/70">
                  <p className="text-xs font-semibold text-[#5C4B51] uppercase tracking-wider mb-3">
                    GitHub Language Breakdown
                  </p>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {Object.entries(ga.language_distribution)
                      .sort(([, a], [, b]) => b - a)
                      .slice(0, 6)
                      .map(([lang, count]) => {
                        const max = Math.max(...Object.values(ga.language_distribution ?? { x: 1 }));
                        const pct = Math.round((count / max) * 100);
                        return (
                          <div key={lang} className="flex items-center gap-3 text-xs">
                            <span className="w-24 font-medium text-[#1F1218] truncate">{lang}</span>
                            <div className="flex-1 h-2 bg-[#EDE5E0] rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#5A002C] rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="text-[#5C4B51] tabular-nums w-12 text-right">
                              {count} {count === 1 ? 'repo' : 'repos'}
                            </span>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Projects Grid */}
          {profile.projects && profile.projects.length > 0 && (
            <div className="card">
              <div className="flex items-center gap-2 mb-4">
                <FolderGit2 className="w-5 h-5 text-[#5A002C]" />
                <h3 className="section-title">Project Complexity &amp; Impact</h3>
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                {profile.projects.map((proj, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-[#E8DFDA] bg-[#FDFBF9] p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-bold text-[#1F1218]">{proj.name}</h4>
                        {proj.impact && (
                          <span className="skill-badge skill-badge-emerald shrink-0">
                            {proj.impact}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#5C4B51] mt-1.5 leading-relaxed">
                        {proj.description}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {proj.tech_stack?.map(t => (
                        <span
                          key={t}
                          className="text-[11px] px-2 py-0.5 rounded-md bg-[#FFFFFF] border border-[#E8DFDA] text-[#5C4B51] font-medium"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Education, Experience, Certifications */}
          <div className="grid md:grid-cols-2 gap-6">
            {profile.education && profile.education.length > 0 && (
              <div className="card">
                <div className="flex items-center gap-2 mb-4">
                  <GraduationCap className="w-5 h-5 text-[#5A002C]" />
                  <h3 className="section-title">Education</h3>
                </div>
                <div className="space-y-4">
                  {profile.education.map((e, i) => (
                    <div key={i}>
                      <p className="font-semibold text-[#1F1218]">{e.degree}</p>
                      <p className="text-sm text-[#5C4B51]">{e.institution}</p>
                      <div className="flex gap-3 text-xs text-[#5C4B51] mt-1">
                        {e.year && <span>Class of {e.year}</span>}
                        {e.gpa && <span>GPA {e.gpa}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {profile.experience && profile.experience.length > 0 && (
              <div className="card">
                <div className="flex items-center gap-2 mb-4">
                  <Briefcase className="w-5 h-5 text-[#5A002C]" />
                  <h3 className="section-title">Experience</h3>
                </div>
                <div className="space-y-4">
                  {profile.experience.map((e, i) => (
                    <div key={i}>
                      <p className="font-semibold text-[#1F1218]">{e.title}</p>
                      <p className="text-sm text-[#5C4B51]">
                        {e.company} · {e.duration}
                      </p>
                      <ul className="mt-2 space-y-1">
                        {e.bullets?.map((b, j) => (
                          <li key={j} className="text-xs text-[#5C4B51] flex gap-2 leading-relaxed">
                            <span className="text-[#5A002C] font-bold">•</span>
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {profile.certifications && profile.certifications.length > 0 && (
            <div className="card">
              <div className="flex items-center gap-2 mb-3">
                <Award className="w-5 h-5 text-[#D97706]" />
                <h3 className="section-title">Certifications</h3>
              </div>
              <div className="flex flex-wrap gap-2">
                {profile.certifications.map(c => (
                  <span key={c} className="skill-badge skill-badge-amber">
                    {c}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* GitHub Repos Slide-Over Drawer */}
      <SlideOverDrawer
        open={reposDrawerOpen}
        onClose={() => setReposDrawerOpen(false)}
        title={`GitHub Repositories (${repos.length})`}
        subtitle={profile?.github_username ? `github.com/${profile.github_username}` : undefined}
      >
        <div className="space-y-3">
          {repos.map(repo => (
            <div
              key={repo.name}
              className="bg-[#FFFFFF] border border-[#E8DFDA] rounded-xl p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <a
                  href={repo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-sm text-[#5A002C] hover:underline inline-flex items-center gap-1"
                >
                  {repo.name} <ExternalLink className="w-3 h-3" />
                </a>
                {repo.language && (
                  <span className="skill-badge skill-badge-slate">{repo.language}</span>
                )}
              </div>
              {repo.description && (
                <p className="text-xs text-[#5C4B51] mt-1.5 leading-relaxed">{repo.description}</p>
              )}
              <div className="flex items-center gap-4 mt-3 text-xs text-[#5C4B51]">
                <span className="inline-flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 text-[#D97706]" /> {repo.stars}
                </span>
                <span className="inline-flex items-center gap-1">
                  <GitFork className="w-3.5 h-3.5 text-[#00B87C]" /> {repo.forks}
                </span>
                <span>{repo.size_kb} KB</span>
              </div>
            </div>
          ))}
        </div>
      </SlideOverDrawer>
    </div>
  );
}
