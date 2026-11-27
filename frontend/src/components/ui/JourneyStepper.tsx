'use client';

import clsx from 'clsx';
import { Check, ChevronRight, Sparkles } from 'lucide-react';

export type StepId = 'profile' | 'opportunities' | 'roadmap' | 'interview' | 'apply';

export interface JourneyStep {
  id: StepId;
  num: number;
  label: string;
  completed: boolean;
}

interface JourneyStepperProps {
  steps: JourneyStep[];
  activeStep: StepId;
  onSelectStep: (id: StepId) => void;
  readinessPct: number;
}

export default function JourneyStepper({
  steps,
  activeStep,
  onSelectStep,
  readinessPct,
}: JourneyStepperProps) {
  const completedCount = steps.filter(s => s.completed).length;

  return (
    <div className="bg-[#FFFFFF] border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        {/* 5-Step Horizontal Stepper */}
        <nav
          aria-label="Career journey progress"
          className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto pb-1 lg:pb-0"
        >
          {steps.map((step, idx) => {
            const isActive = step.id === activeStep;
            const isCompleted = step.completed;

            return (
              <div key={step.id} className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectStep(step.id)}
                  className={clsx(
                    'group flex items-center gap-2 px-3 py-1.5 rounded-full text-xs sm:text-sm font-semibold transition-all duration-150 border',
                    isActive
                      ? 'bg-indigo-50 border-indigo-200 text-[#4F46E5] shadow-sm'
                      : isCompleted
                        ? 'bg-emerald-50/80 border-emerald-200 text-[#059669] hover:bg-emerald-50'
                        : 'bg-[#FFFFFF] border-transparent text-slate-600 hover:text-[#0F172A] hover:bg-slate-50',
                  )}
                >
                  <span
                    className={clsx(
                      'w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold transition-all',
                      isCompleted
                        ? 'bg-[#059669] text-white'
                        : isActive
                          ? 'bg-[#4F46E5] text-white'
                          : 'bg-slate-200 text-slate-700 group-hover:bg-slate-300',
                    )}
                  >
                    {isCompleted ? <Check className="w-3 h-3 stroke-[3]" /> : step.num}
                  </span>
                  <span className="whitespace-nowrap">{step.label}</span>
                </button>

                {idx < steps.length - 1 && (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                )}
              </div>
            );
          })}
        </nav>

        {/* Career Readiness Progress Bar */}
        <div className="flex items-center gap-3 shrink-0 bg-[#F8FAFC] border border-slate-200 rounded-xl px-3.5 py-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
            <Sparkles className="w-3.5 h-3.5 text-[#4F46E5]" />
            <span>Career Readiness</span>
          </div>
          <div className="w-28 sm:w-36 h-2 bg-slate-200 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#4F46E5] to-[#059669] transition-all duration-700 ease-out"
              style={{ width: `${Math.min(100, Math.max(0, readinessPct))}%` }}
            />
          </div>
          <span className="text-xs font-bold text-[#4F46E5] tabular-nums min-w-[34px] text-right">
            {readinessPct}%
          </span>
          <span className="hidden xl:inline text-[11px] text-slate-500">
            ({completedCount}/5)
          </span>
        </div>
      </div>
    </div>
  );
}
