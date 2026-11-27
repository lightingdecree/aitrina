'use client';

import { useState, useEffect } from 'react';
import clsx from 'clsx';
import {
  ChevronDown,
  ChevronUp,
  Brain,
  X,
  Clock,
  AlertCircle,
  CheckCircle2,
  Trash2,
  Activity,
} from 'lucide-react';
import type { AgentTraceItem } from '@/types';

const AGENT_COLORS: Record<string, string> = {
  ProfileAgent: 'bg-indigo-50 text-indigo-700 border-indigo-200/70',
  ScoutAgent: 'bg-sky-50 text-sky-700 border-sky-200/70',
  RoadmapAgent: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
  InterviewAgent: 'bg-amber-50 text-amber-700 border-amber-200/70',
  ApplicationAgent: 'bg-violet-50 text-violet-700 border-violet-200/70',
  DemoLoader: 'bg-slate-100 text-slate-700 border-slate-200',
  Memory: 'bg-orange-50 text-orange-700 border-orange-200/70',
};

function TraceCard({ item }: { item: AgentTraceItem }) {
  const [expanded, setExpanded] = useState(false);
  const badgeColor =
    AGENT_COLORS[item.agent] ?? 'bg-slate-100 text-slate-700 border-slate-200';

  return (
    <div
      className={clsx(
        'rounded-xl border text-xs transition-all duration-150 animate-fade-in bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]',
        item.error ? 'border-rose-200 bg-rose-50/40' : 'border-slate-200/80 hover:border-indigo-200',
      )}
    >
      <button
        type="button"
        className="w-full flex items-center gap-2.5 p-3 text-left"
        onClick={() => setExpanded(e => !e)}
      >
        <span
          className={clsx(
            'px-2 py-0.5 rounded-md text-[10px] font-bold border shrink-0',
            badgeColor,
          )}
        >
          {item.agent.replace('Agent', '').replace('Loader', '')}
        </span>

        <span className="font-mono text-slate-700 font-medium truncate flex-1">
          {item.tool}
        </span>

        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 tabular-nums shrink-0">
          <Clock className="w-3 h-3" />
          {item.latency_ms}ms
        </span>

        {item.error ? (
          <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
        ) : (
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
        )}

        {expanded ? (
          <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="px-3 pb-3 space-y-2 border-t border-slate-100 pt-2.5">
          <div>
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Input Summary
            </div>
            <div className="font-mono text-[11px] text-slate-700 bg-slate-50 border border-slate-100 rounded-lg p-2 break-words">
              {item.input}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Output Summary
            </div>
            <div
              className={clsx(
                'font-mono text-[11px] rounded-lg p-2 break-words border',
                item.error
                  ? 'text-rose-700 bg-rose-50 border-rose-100'
                  : 'text-slate-700 bg-slate-50 border-slate-100',
              )}
            >
              {item.output}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface Props {
  open: boolean;
  traces: AgentTraceItem[];
  activeStatus: string | null;
  onClose: () => void;
  onClear?: () => void;
}

export default function AgentSidebar({
  open,
  traces,
  activeStatus,
  onClose,
  onClear,
}: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const totalLatency = traces.reduce((acc, t) => acc + (t.latency_ms ?? 0), 0);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Subtle backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/20 backdrop-blur-[1px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over Agent Brain panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Agent Brain Execution Trace"
        className="relative z-10 w-full max-w-md bg-white h-full border-l border-slate-200 shadow-2xl flex flex-col animate-slide-in-right"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2.5 bg-white">
          <div className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center">
            <Brain className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-bold text-sm text-slate-900">Agent Brain</h2>
              <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-full">
                {traces.length} {traces.length === 1 ? 'step' : 'steps'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Live execution trace · {totalLatency}ms cumulative
            </p>
          </div>

          {traces.length > 0 && onClear && (
            <button
              type="button"
              onClick={onClear}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
              title="Clear trace history"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label="Close Agent Brain"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live running indicator */}
        {activeStatus && (
          <div className="mx-4 mt-4 px-3.5 py-2.5 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center gap-2.5 text-xs text-indigo-700">
            <Activity className="w-4 h-4 text-indigo-600 animate-pulse shrink-0" />
            <span className="font-medium leading-snug">{activeStatus}</span>
          </div>
        )}

        {/* Trace list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-slate-50/60">
          {traces.length === 0 ? (
            <div className="text-center py-20 text-slate-400 px-6">
              <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 flex items-center justify-center mx-auto mb-3 shadow-sm">
                <Brain className="w-6 h-6 text-slate-300" />
              </div>
              <p className="text-sm font-semibold text-slate-600">Agent Brain is standing by</p>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Every tool call, RAG lookup, scam scan, and Gemini evaluation appears here in real time.
              </p>
            </div>
          ) : (
            traces.map((item, i) => <TraceCard key={`${item.agent}-${item.tool}-${i}`} item={item} />)
          )}
        </div>
      </aside>
    </div>
  );
}
