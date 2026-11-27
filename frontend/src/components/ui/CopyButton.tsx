'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import clsx from 'clsx';

interface CopyButtonProps {
  text: string;
  label?: string;
  className?: string;
}

export default function CopyButton({ text, label = 'Copy', className }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored gracefully
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={clsx(
        'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all duration-150',
        copied
          ? 'bg-[#E8FBF4] text-[#008C5E] border-[#00D492]/50 scale-[1.02]'
          : 'bg-[#FFFFFF] text-[#5C4B51] border-[#E8DFDA] hover:border-[#5A002C]/40 hover:text-[#5A002C] hover:bg-[#FBF2E8]/60',
        className,
      )}
    >
      {copied ? (
        <>
          <Check className="w-3.5 h-3.5 text-[#00B87C]" />
          Copied!
        </>
      ) : (
        <>
          <Copy className="w-3.5 h-3.5" />
          {label}
        </>
      )}
    </button>
  );
}
