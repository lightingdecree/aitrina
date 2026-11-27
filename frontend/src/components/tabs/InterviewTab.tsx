'use client';

import { useState, useRef, useCallback } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  ChevronRight,
  Loader2,
  RotateCcw,
  Star,
  Flame,
  Code2,
  Users,
  Sparkles,
  CheckCircle2,
  TrendingUp,
} from 'lucide-react';
import clsx from 'clsx';
import type {
  AgentTraceItem,
  InterviewQuestion,
  InterviewResult,
  EvaluationItem,
  StarScore,
  JobMatch,
} from '@/types';
import { getInterviewQuestions, evaluateAnswers } from '@/lib/api';

export interface InterviewState {
  mode: 'technical' | 'hr' | 'grill';
  selectedJobId: string;
  questions: InterviewQuestion[];
  answers: Record<string, string>;
  evaluations: EvaluationItem[];
  summary?: InterviewResult['summary'];
}

interface Props {
  jobs: JobMatch[];
  state: InterviewState;
  onStateChange: (updater: (prev: InterviewState) => InterviewState) => void;
  appendTrace: (items: AgentTraceItem[]) => void;
  setAgentStatus: (status: string | null) => void;
  onNextStep: () => void;
}

type Mode = 'technical' | 'hr' | 'grill';

const MODE_META: Record<
  Mode,
  { label: string; desc: string; icon: React.ReactNode; activeClass: string; badgeClass: string }
> = {
  technical: {
    label: 'Technical',
    desc: 'Algorithms, architecture, & core stack depth',
    icon: <Code2 className="w-4 h-4" />,
    activeClass: 'border-[#5A002C] bg-[#FBF2E8]/60 shadow-sm shadow-[#5A002C]/10',
    badgeClass: 'text-[#5A002C] bg-[#FBF2E8] border border-[#EEDCC7]',
  },
  hr: {
    label: 'HR / Behavioral',
    desc: 'STAR framework: Situation, Task, Action, Result',
    icon: <Users className="w-4 h-4" />,
    activeClass: 'border-[#00B87C] bg-[#E8FBF4]/60 shadow-sm shadow-[#00B87C]/10',
    badgeClass: 'text-[#008C5E] bg-[#E8FBF4] border border-[#00D492]/40',
  },
  grill: {
    label: 'Resume Grill Mode',
    desc: 'Voice-ready tough probes that stress-test claims',
    icon: <Flame className="w-4 h-4" />,
    activeClass: 'border-[#E11D48] bg-rose-50/60 shadow-sm shadow-rose-500/10',
    badgeClass: 'text-[#E11D48] bg-rose-100',
  },
};

function ScoreBar({
  label,
  score,
  max = 100,
}: {
  label: string;
  score: number;
  max?: number;
}) {
  const pct = Math.min(100, Math.max(0, Math.round((score / max) * 100)));
  const color =
    pct >= 75 ? 'bg-[#00B87C]' : pct >= 45 ? 'bg-amber-500' : 'bg-[#E11D48]';
  return (
    <div className="flex items-center gap-3">
      <span className="text-xs font-medium text-[#5C4B51] w-24 shrink-0">{label}</span>
      <div className="flex-1 h-2 bg-[#EDE5E0] rounded-full overflow-hidden">
        <div
          className={clsx('h-full rounded-full transition-all duration-700', color)}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-xs font-bold text-[#1F1218] w-10 text-right tabular-nums">
        {score}/{max}
      </span>
    </div>
  );
}

function StarScoreCard({ star }: { star: StarScore }) {
  const total = star.situation + star.task + star.action + star.result;
  return (
    <div className="bg-amber-50/60 border border-amber-200/80 rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-1.5">
          <Star className="w-4 h-4 text-[#D97706] fill-amber-400" />
          <span className="font-bold text-[#1F1218] text-xs uppercase tracking-wider">
            STAR Method Breakdown
          </span>
        </div>
        <span className="text-xs font-bold text-[#D97706] bg-amber-100 px-2 py-0.5 rounded-full">
          {total}/100
        </span>
      </div>
      <div className="space-y-2">
        <ScoreBar label="Situation" score={star.situation} max={25} />
        <ScoreBar label="Task" score={star.task} max={25} />
        <ScoreBar label="Action" score={star.action} max={25} />
        <ScoreBar label="Result" score={star.result} max={25} />
      </div>
    </div>
  );
}

function useSpeechToText(onChunk: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [speechError, setSpeechError] = useState('');
  const recogRef = useRef<any>(null);

  const supported =
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

  const start = useCallback(() => {
    if (!supported) return;
    setSpeechError('');
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any })
        .SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: any }).webkitSpeechRecognition;
    if (!SpeechRec) return;

    try {
      recogRef.current?.stop();
    } catch {
      // ignore
    }

    const recognition = new SpeechRec();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onresult = (event: any) => {
      let appended = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          appended += ' ' + event.results[i][0].transcript;
        }
      }
      if (appended.trim()) onChunk(appended.trim());
    };

    recognition.onerror = (event: any) => {
      setSpeechError(`Mic unavailable (${event?.error ?? 'permission'}) — type below instead.`);
      setListening(false);
    };

    recognition.onend = () => setListening(false);
    recogRef.current = recognition;
    recognition.start();
    setListening(true);
  }, [supported, onChunk]);

  const stop = useCallback(() => {
    try {
      recogRef.current?.stop();
    } catch {
      // ignore
    }
    setListening(false);
  }, []);

  return { listening, start, stop, supported, speechError };
}

function useTTS() {
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const speak = useCallback(
    (id: string, text: string) => {
      if (!supported) return;
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      utt.rate = 0.95;
      utt.onend = () => setSpeakingId(null);
      utt.onerror = () => setSpeakingId(null);
      setSpeakingId(id);
      window.speechSynthesis.speak(utt);
    },
    [supported],
  );

  const cancel = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
  }, []);

  return { speakingId, speak, cancel, supported };
}

export default function InterviewTab({
  jobs,
  state,
  onStateChange,
  appendTrace,
  setAgentStatus,
  onNextStep,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [evalLoading, setEvalLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeMicQ, setActiveMicQ] = useState<string | null>(null);
  const activeMicRef = useRef<string | null>(null);

  const handleVoiceChunk = useCallback(
    (chunk: string) => {
      const qId = activeMicRef.current;
      if (!qId) return;
      onStateChange(prev => ({
        ...prev,
        answers: {
          ...prev.answers,
          [qId]: prev.answers[qId] ? `${prev.answers[qId]} ${chunk}` : chunk,
        },
      }));
    },
    [onStateChange],
  );

  const { listening, start, stop, supported: sttSupported, speechError } =
    useSpeechToText(handleVoiceChunk);
  const { speakingId, speak, cancel: cancelTTS } = useTTS();

  const handleGenerate = async () => {
    setLoading(true);
    setError('');
    cancelTTS();
    stop();
    setAgentStatus(
      `InterviewAgent is crafting ${state.mode === 'grill' ? 'Resume Grill Mode' : state.mode.toUpperCase()} questions tailored to your profile…`,
    );
    try {
      const res = await getInterviewQuestions(
        state.mode,
        state.selectedJobId || undefined,
      );
      onStateChange(prev => ({
        ...prev,
        questions: res.result.questions ?? [],
        answers: {},
        evaluations: [],
        summary: undefined,
      }));
      appendTrace(res.agent_trace);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to generate questions');
    } finally {
      setLoading(false);
      setAgentStatus(null);
    }
  };

  const handleEvaluate = async () => {
    if (state.questions.length === 0) return;
    setEvalLoading(true);
    setError('');
    stop();
    setAgentStatus(
      'InterviewAgent is scoring your responses for Technical Accuracy, Clarity & STAR alignment…',
    );
    try {
      const payload = state.questions.map(q => ({
        question_id: q.id,
        question: q.question,
        answer: state.answers[q.id] ?? '',
        type: q.type,
        expected_keywords: q.expected_keywords ?? [],
        ideal_answer_hint: q.ideal_answer_hint ?? '',
      }));
      const res = await evaluateAnswers(payload);
      onStateChange(prev => ({
        ...prev,
        evaluations: res.result.evaluations ?? [],
        summary: res.result.summary,
      }));
      appendTrace(res.agent_trace);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Evaluation failed');
    } finally {
      setEvalLoading(false);
      setAgentStatus(null);
    }
  };

  const toggleMic = (qId: string) => {
    if (listening && activeMicQ === qId) {
      stop();
      setActiveMicQ(null);
      activeMicRef.current = null;
    } else {
      activeMicRef.current = qId;
      setActiveMicQ(qId);
      start();
    }
  };

  const realJobs = jobs.filter(j => j.trust_score >= 30);
  const isGrill = state.mode === 'grill';

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#5A002C] bg-[#FBF2E8] border border-[#EEDCC7] px-2.5 py-1 rounded-full mb-1.5">
            <Mic className="w-3.5 h-3.5" /> Step 4 · Voice Mock Interviewer
          </div>
          <h1 className="text-2xl font-bold text-[#1F1218] tracking-tight">
            Voice Mock Interviewer
          </h1>
          <p className="text-sm text-[#5C4B51] mt-0.5">
            Practice out loud with Web Speech mic + TTS, or type answers for STAR &amp; accuracy grading.
          </p>
        </div>

        {state.evaluations.length > 0 && (
          <button type="button" onClick={onNextStep} className="btn-emerald self-start">
            <Sparkles className="w-4 h-4" /> Auto-Apply Pipeline →
          </button>
        )}
      </div>

      {/* Mode Selector Card */}
      <div className="card space-y-5">
        <div className="grid sm:grid-cols-3 gap-3">
          {(Object.entries(MODE_META) as [Mode, (typeof MODE_META)[Mode]][]).map(
            ([m, meta]) => {
              const active = state.mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => onStateChange(prev => ({ ...prev, mode: m }))}
                  className={clsx(
                    'rounded-2xl p-4 text-left border-2 transition-all duration-150',
                    active
                      ? meta.activeClass
                      : 'border-[#E8DFDA] bg-[#FFFFFF] hover:border-[#5A002C]/30',
                  )}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className={clsx('p-2 rounded-xl', meta.badgeClass)}>
                      {meta.icon}
                    </span>
                    {m === 'grill' && (
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#E11D48] bg-rose-50 px-2 py-0.5 rounded-full">
                        Voice Ready
                      </span>
                    )}
                  </div>
                  <div className="font-bold text-sm text-[#1F1218]">{meta.label}</div>
                  <div className="text-xs text-[#5C4B51] mt-0.5 leading-relaxed">
                    {meta.desc}
                  </div>
                </button>
              );
            },
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2 border-t border-[#E8DFDA]/70">
          {realJobs.length > 0 && (
            <select
              value={state.selectedJobId}
              onChange={e =>
                onStateChange(prev => ({ ...prev, selectedJobId: e.target.value }))
              }
              className="input-field sm:max-w-xs"
            >
              <option value="">General Target Role</option>
              {realJobs.map(j => (
                <option key={j.id} value={j.id}>
                  {j.title} @ {j.company}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            className={clsx(
              'btn-primary',
              isGrill && 'bg-[#E11D48] hover:bg-rose-700 text-white shadow-rose-600/15',
            )}
            onClick={handleGenerate}
            disabled={loading}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Crafting Questions…
              </>
            ) : (
              <>
                <ChevronRight className="w-4 h-4" />
                {isGrill ? 'Start Resume Grill' : 'Generate Questions'}
              </>
            )}
          </button>

          {speakingId && (
            <button type="button" className="btn-secondary" onClick={cancelTTS}>
              <VolumeX className="w-4 h-4 text-[#E11D48]" /> Stop Audio
            </button>
          )}

          {!sttSupported && (
            <span className="text-xs text-[#D97706] bg-amber-50 border border-amber-200 px-3 py-2 rounded-xl inline-flex items-center gap-1.5">
              <MicOff className="w-3.5 h-3.5" /> Mic unavailable in this browser — text input ready
            </span>
          )}
        </div>

        {(error || speechError) && (
          <div className="text-sm text-[#E11D48] bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5">
            {error || speechError}
          </div>
        )}
      </div>

      {/* Session Summary Card */}
      {state.summary && (
        <div
          className={clsx(
            'card border-2 flex flex-col sm:flex-row sm:items-center gap-4',
            state.summary.average_score >= 70
              ? 'border-[#00D492] bg-[#E8FBF4]/50'
              : state.summary.average_score >= 50
                ? 'border-amber-300 bg-amber-50/40'
                : 'border-rose-300 bg-rose-50/40',
          )}
        >
          <div className="w-16 h-16 rounded-2xl bg-[#FFFFFF] border border-[#E8DFDA] flex items-center justify-center text-2xl font-black text-[#1F1218] shadow-sm shrink-0">
            {state.summary.average_score}
          </div>
          <div className="flex-1">
            <p className="text-base font-bold text-[#1F1218]">
              Verdict: {state.summary.verdict}
            </p>
            <p className="text-sm text-[#5C4B51]">
              Average score across {state.summary.total_questions} evaluated responses
            </p>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={() =>
              onStateChange(prev => ({
                ...prev,
                evaluations: [],
                summary: undefined,
                answers: {},
              }))
            }
          >
            <RotateCcw className="w-4 h-4" /> Retry Session
          </button>
        </div>
      )}

      {/* Question Cards */}
      {state.questions.length > 0 ? (
        <div className="space-y-4">
          {state.questions.map((q, idx) => {
            const evalItem = state.evaluations.find(e => e.question_id === q.id);
            const ev = evalItem?.evaluation;
            const isMicActive = listening && activeMicQ === q.id;
            const isSpeaking = speakingId === q.id;

            return (
              <div key={q.id} className="card space-y-4">
                <div className="flex items-start gap-3.5">
                  <div
                    className={clsx(
                      'w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold shrink-0',
                      q.type === 'grill'
                        ? 'bg-rose-50 text-[#E11D48] border border-rose-200'
                        : 'bg-[#FBF2E8] text-[#5A002C] border border-[#EEDCC7]',
                    )}
                  >
                    Q{idx + 1}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1.5">
                      <span
                        className={clsx(
                          'text-[10px] font-bold uppercase px-2 py-0.5 rounded-full',
                          q.difficulty === 'hard'
                            ? 'bg-rose-50 text-[#E11D48]'
                            : q.difficulty === 'medium'
                              ? 'bg-amber-50 text-[#D97706]'
                              : 'bg-[#E8FBF4] text-[#008C5E]',
                        )}
                      >
                        {q.difficulty}
                      </span>
                      {q.topic && (
                        <span className="skill-badge skill-badge-slate">{q.topic}</span>
                      )}
                      {q.framework && (
                        <span className="skill-badge skill-badge-amber">{q.framework}</span>
                      )}
                    </div>

                    <p className="text-base font-semibold text-[#1F1218] leading-relaxed">
                      {q.question}
                    </p>

                    {q.why_this_is_tough && (
                      <p className="text-xs text-[#E11D48] mt-1.5 font-medium">
                        Grill Focus: {q.why_this_is_tough}
                      </p>
                    )}
                  </div>

                  {/* Read Aloud TTS */}
                  <button
                    type="button"
                    onClick={() => (isSpeaking ? cancelTTS() : speak(q.id, q.question))}
                    className={clsx(
                      'btn-secondary px-3 py-2 text-xs shrink-0',
                      isSpeaking && 'border-[#5A002C]/40 bg-[#FBF2E8] text-[#5A002C]',
                    )}
                    title="Read question aloud"
                  >
                    {isSpeaking ? (
                      <>
                        <VolumeX className="w-3.5 h-3.5" /> Mute
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5" /> Read Aloud
                      </>
                    )}
                  </button>
                </div>

                {/* Answer box + Pulsing Mic button */}
                <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-start">
                  <textarea
                    className="input-field flex-1 h-24 resize-none"
                    placeholder="Speak with the mic button or type your response here…"
                    value={state.answers[q.id] ?? ''}
                    onChange={e =>
                      onStateChange(prev => ({
                        ...prev,
                        answers: { ...prev.answers, [q.id]: e.target.value },
                      }))
                    }
                  />

                  <div className="flex sm:flex-col items-center justify-center gap-2 shrink-0">
                    <div className="relative">
                      {isMicActive && (
                        <span
                          className={clsx(
                            'absolute -inset-1.5 rounded-full animate-ping opacity-60',
                            isGrill ? 'bg-rose-400' : 'bg-[#5A002C]/60',
                          )}
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => toggleMic(q.id)}
                        disabled={!sttSupported}
                        className={clsx(
                          'relative w-12 h-12 rounded-full flex items-center justify-center border transition-all shadow-sm disabled:opacity-40 disabled:cursor-not-allowed',
                          isMicActive
                            ? isGrill
                              ? 'bg-[#E11D48] text-white border-[#E11D48] shadow-rose-500/30'
                              : 'bg-[#5A002C] text-[#F5DEC4] border-[#5A002C] shadow-[#5A002C]/30'
                            : isGrill
                              ? 'bg-rose-50 text-[#E11D48] border-rose-200 hover:bg-rose-100'
                              : 'bg-[#FFFFFF] text-[#5C4B51] border-[#E8DFDA] hover:border-[#5A002C]/40 hover:text-[#5A002C]',
                        )}
                        title={isMicActive ? 'Stop recording' : 'Record voice answer'}
                      >
                        {isMicActive ? (
                          <MicOff className="w-5 h-5" />
                        ) : (
                          <Mic className="w-5 h-5" />
                        )}
                      </button>
                    </div>
                    <span
                      className={clsx(
                        'text-[11px] font-semibold',
                        isMicActive
                          ? isGrill
                            ? 'text-[#E11D48]'
                            : 'text-[#5A002C]'
                          : 'text-[#5C4B51]',
                      )}
                    >
                      {isMicActive ? 'Listening…' : 'Voice'}
                    </span>
                  </div>
                </div>

                {/* Line-by-line Evaluation Feedback */}
                {ev && (
                  <div className="pt-4 border-t border-[#E8DFDA]/70 space-y-4 animate-fade-in">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span
                          className={clsx(
                            'skill-badge font-bold',
                            ev.verdict === 'Excellent'
                              ? 'skill-badge-emerald'
                              : ev.verdict === 'Good'
                                ? 'skill-badge-indigo'
                                : ev.verdict === 'Needs Work'
                                  ? 'skill-badge-amber'
                                  : 'skill-badge-rose',
                          )}
                        >
                          {ev.verdict}
                        </span>
                        <span className="text-xs font-semibold text-[#5C4B51]">
                          Overall Score: {ev.overall_score}/100
                        </span>
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-4">
                      <div className="bg-[#FDFBF9] border border-[#E8DFDA] rounded-xl p-4 space-y-3">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#5C4B51]">
                          Core Metrics
                        </p>
                        <ScoreBar label="Accuracy" score={ev.accuracy_score} />
                        <ScoreBar label="Clarity" score={ev.clarity_score} />
                      </div>
                      <StarScoreCard star={ev.star_score} />
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3 text-xs">
                      <div className="bg-[#E8FBF4]/70 border border-[#00D492]/40 rounded-xl p-3.5">
                        <p className="font-bold text-[#008C5E] mb-1.5 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Strengths
                        </p>
                        <ul className="space-y-1">
                          {ev.strengths?.map((s, i) => (
                            <li key={i} className="text-[#1F1218]">• {s}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5">
                        <p className="font-bold text-[#D97706] mb-1.5 flex items-center gap-1">
                          <TrendingUp className="w-3.5 h-3.5" /> Improvements
                        </p>
                        <ul className="space-y-1">
                          {ev.improvements?.map((s, i) => (
                            <li key={i} className="text-[#1F1218]">• {s}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {ev.ideal_answer_summary && (
                      <div className="bg-[#FBF2E8] border border-[#EEDCC7] rounded-xl p-3.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#5A002C] mb-1">
                          Model Answer Strategy
                        </p>
                        <p className="text-xs text-[#1F1218] leading-relaxed">
                          {ev.ideal_answer_summary}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={handleEvaluate}
            disabled={evalLoading || Object.values(state.answers).every(a => !a.trim())}
            className="btn-primary w-full py-3.5 text-base"
          >
            {evalLoading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" /> Evaluating Responses…
              </>
            ) : (
              <>
                <Star className="w-5 h-5" /> Evaluate Answers (STAR &amp; Accuracy)
              </>
            )}
          </button>
        </div>
      ) : (
        <div className="card text-center py-16">
          <div className="w-12 h-12 rounded-2xl bg-[#FBF2E8] text-[#5A002C] flex items-center justify-center mx-auto mb-3">
            <Mic className="w-6 h-6" />
          </div>
          <p className="font-semibold text-[#1F1218]">
            Select an interview mode and click Generate Questions
          </p>
          <p className="text-sm text-[#5C4B51] mt-1">
            Includes Web Speech mic capture, Read Aloud TTS, and STAR evaluation.
          </p>
        </div>
      )}
    </div>
  );
}
