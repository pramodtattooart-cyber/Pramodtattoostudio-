'use client';

import { cn } from '@/lib/utils';

interface BrandLogoProps {
  variant?: 'full' | 'compact' | 'icon';
  className?: string;
  imageClassName?: string;
}

/**
 * Official Dukaango Job Hub brand mark rendered cleanly across Website Header,
 * Footer, Dashboards, and Auth pages.
 */
export function BrandLogo({
  variant = 'full',
  className,
  imageClassName,
}: BrandLogoProps) {
  if (variant === 'icon') {
    return (
      <img
        src="/icon.svg"
        alt="Dukaango Job Hub"
        referrerPolicy="no-referrer"
        className={cn('h-10 w-10 rounded-xl object-contain shrink-0 shadow-sm', className, imageClassName)}
      />
    );
  }

  return (
    <div
      className={cn(
        'inline-flex items-center rounded-2xl bg-white/95 dark:bg-white px-2.5 py-1 shadow-sm border border-slate-200/80 dark:border-slate-700/60 shrink-0',
        variant === 'compact' ? 'px-2 py-0.5 rounded-xl' : '',
        className
      )}
    >
      <img
        src="/dukaango-logo.svg"
        alt="Dukaango Job Hub"
        referrerPolicy="no-referrer"
        className={cn(
          variant === 'compact' ? 'h-8 sm:h-9 w-auto' : 'h-10 sm:h-12 w-auto',
          'block object-contain select-none',
          imageClassName
        )}
      />
    </div>
  );
}
