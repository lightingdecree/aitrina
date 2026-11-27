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
    <div className="bg-[#FFFFFF] border-b border-[#E8DFDA]">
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
                      ? 'bg-[#5A002C] border-[#5A002C] text-[#F5DEC4] shadow-sm shadow-[#5A002C]/15'
                      : isCompleted
                        ? 'bg-[#E8FBF4] border-[#00D492]/40 text-[#008C5E] hover:bg-[#DCF8EE]'
                        : 'bg-[#FFFFFF] border-transparent text-[#5C4B51] hover:text-[#1F1218] hover:bg-[#FBF2E8]/70',
                  )}
                >
                  <span
                    className={clsx(
                      'w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold transition-all',
                      isActive
                        ? 'bg-[#F5DEC4] text-[#5A002C]'
                        : isCompleted
                          ? 'bg-[#00B87C] text-white'
                          : 'bg-[#EDE5E0] text-[#5C4B51] group-hover:bg-[#E2D6CF]',
                    )}
                  >
                    {isCompleted && !isActive ? (
                      <Check className="w-3 h-3 stroke-[3]" />
                    ) : isCompleted && isActive ? (
                      <Check className="w-3 h-3 stroke-[3]" />
                    ) : (
                      step.num
                    )}
                  </span>
                  <span className="whitespace-nowrap">{step.label}</span>
                </button>

                {idx < steps.length - 1 && (
                  <ChevronRight className="w-3.5 h-3.5 text-[#D8CBC4] shrink-0" />
                )}
              </div>
            );
          })}
        </nav>

        {/* Career Readiness Progress Bar */}
        <div className="flex items-center gap-3 shrink-0 bg-[#FDFBF9] border border-[#E8DFDA] rounded-xl px-3.5 py-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1F1218]">
            <Sparkles className="w-3.5 h-3.5 text-[#5A002C]" />
            <span>Career Readiness</span>
          </div>
          <div className="w-28 sm:w-36 h-2 bg-[#EDE5E0] rounded-full overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#5A002C] via-[#00B87C] to-[#00D492] transition-all duration-700 ease-out"
              style={{ width: `${Math.min(100, Math.max(0, readinessPct))}%` }}
            />
          </div>
          <span className="text-xs font-bold text-[#5A002C] tabular-nums min-w-[34px] text-right">
            {readinessPct}%
          </span>
          <span className="hidden xl:inline text-[11px] text-[#5C4B51]">
            ({completedCount}/5)
          </span>
        </div>
      </div>
    </div>
  );
}
