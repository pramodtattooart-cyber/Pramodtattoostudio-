'use client';

import { CheckCircle2, Clock, AlertTriangle, XCircle } from 'lucide-react';
import { CLIENT_STATUS_CONFIG, VERIFICATION_CONFIG } from './notebook-constants';
import type { NotebookClientStatus, VerificationState } from '@/types/notebook';
import { cn } from '@/lib/utils';

export function ClientStatusBadge({
  status,
  size = 'md',
}: {
  status: NotebookClientStatus;
  size?: 'sm' | 'md';
}) {
  const cfg = CLIENT_STATUS_CONFIG[status] || CLIENT_STATUS_CONFIG.NEW;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-xl border font-black uppercase tracking-wider whitespace-nowrap shrink-0',
        size === 'sm' ? 'px-2.5 py-0.5 text-[10px]' : 'px-3 py-1 text-[11px]',
        cfg.badgeClass
      )}
    >
      {cfg.showTick && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
      <span>{cfg.label}</span>
    </span>
  );
}

export function VerificationBadge({
  state,
  prefix,
  size = 'sm',
}: {
  state: VerificationState;
  prefix?: string;
  size?: 'sm' | 'md';
}) {
  const cfg = VERIFICATION_CONFIG[state] || VERIFICATION_CONFIG.PENDING;
  const Icon =
    state === 'VERIFIED'
      ? CheckCircle2
      : state === 'REJECTED'
      ? XCircle
      : state === 'CORRECTION_REQUIRED'
      ? AlertTriangle
      : Clock;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-xl border font-black uppercase tracking-wider whitespace-nowrap shrink-0',
        size === 'sm' ? 'px-2.5 py-0.5 text-[10px]' : 'px-3 py-1 text-[11px]',
        cfg.badgeClass
      )}
    >
      <Icon className="h-3 w-3 shrink-0" />
      <span>{prefix ? `${prefix}: ${cfg.label}` : cfg.label}</span>
    </span>
  );
}
