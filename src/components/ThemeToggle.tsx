'use client';

import { Sun, Moon } from 'lucide-react';
import { useThemeMode } from '@/contexts/ThemeContext';
import { cn } from '@/lib/utils';

interface ThemeToggleProps {
  className?: string;
  compact?: boolean;
}

export function ThemeToggle({ className, compact = false }: ThemeToggleProps) {
  const { isNight, toggleTheme } = useThemeMode();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isNight ? 'Switch to Day Mode' : 'Switch to Night Mode'}
      title={isNight ? 'Switch to Day Mode' : 'Switch to Night Mode'}
      className={cn(
        'relative inline-flex items-center gap-2 rounded-2xl border-2 px-3 py-2 font-black text-[11px] uppercase tracking-wider transition-all duration-200 cursor-pointer active:translate-y-0.5 shrink-0',
        isNight
          ? 'bg-slate-900 border-indigo-500/60 text-amber-300 shadow-[0_4px_0_0_#1e1b4b,0_10px_20px_-6px_rgba(99,102,241,0.45)] hover:border-amber-400'
          : 'bg-white border-sky-200 text-slate-900 shadow-[0_4px_0_0_#bae6fd,0_10px_20px_-6px_rgba(2,132,199,0.22)] hover:border-indigo-400',
        className
      )}
    >
      <span
        className={cn(
          'w-6 h-6 rounded-xl flex items-center justify-center transition-transform duration-300',
          isNight
            ? 'bg-amber-400/20 text-amber-300'
            : 'bg-indigo-100 text-indigo-700'
        )}
      >
        {isNight ? <Sun className="w-4 h-4 stroke-[2.5]" /> : <Moon className="w-4 h-4 stroke-[2.5]" />}
      </span>
      {!compact && (
        <span className="font-black">
          {isNight ? 'DAY' : 'NIGHT'}
        </span>
      )}
    </button>
  );
}
