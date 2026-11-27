'use client';

import { useEffect, useState } from 'react';

interface AnimatedRingProps {
  score: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  sublabel?: string;
  color?: string;
}

export default function AnimatedRing({
  score,
  size = 64,
  strokeWidth = 5,
  label,
  sublabel = 'match',
  color,
}: AnimatedRingProps) {
  const targetPct = Math.min(100, Math.max(0, Math.round(score)));
  const [animatedPct, setAnimatedPct] = useState(0);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setAnimatedPct(targetPct);
    });
    return () => cancelAnimationFrame(id);
  }, [targetPct]);

  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (animatedPct / 100) * circumference;

  const strokeColor =
    color ??
    (targetPct >= 70 ? '#00B87C' : targetPct >= 40 ? '#D97706' : '#E11D48');

  return (
    <div className="flex flex-col items-center gap-1.5 shrink-0">
      <div className="relative" style={{ width: size, height: size }}>
        <svg className="-rotate-90 w-full h-full" viewBox={`0 0 ${size} ${size}`}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="#EDE5E0"
            strokeWidth={strokeWidth}
            fill="none"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            fill="none"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            className="transition-all duration-1000 ease-out"
          />
        </svg>
        <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
          <span className="text-sm font-bold text-[#1F1218]">
            {targetPct}
            {sublabel === 'match' ? '%' : ''}
          </span>
          {sublabel && (
            <span className="text-[9px] font-medium text-[#5C4B51] uppercase tracking-wider mt-0.5">
              {sublabel}
            </span>
          )}
        </span>
      </div>
      {label && (
        <span className="text-xs font-medium text-[#5C4B51] text-center">{label}</span>
      )}
    </div>
  );
}
