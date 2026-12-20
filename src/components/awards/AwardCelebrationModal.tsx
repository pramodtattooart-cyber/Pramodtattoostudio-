'use client';

import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Calendar, CheckCircle2, ShieldCheck, Sparkles, Trophy } from 'lucide-react';
import { MedalGraphic, StarLevelDisplay } from '@/components/awards/MedalGraphics';
import type { AgentAwardRecord, GraphicStylePreset } from '@/lib/awards-system';
import { parseAwardDateMs } from '@/lib/awards-system';

interface AwardCelebrationModalProps {
  award: AgentAwardRecord | null;
  graphicStyle?: GraphicStylePreset;
  onAcknowledge: (awardId: string) => Promise<void> | void;
}

export function AwardCelebrationModal({
  award,
  graphicStyle = 'classic_3d',
  onAcknowledge,
}: AwardCelebrationModalProps) {
  const [closing, setClosing] = useState(false);

  if (!award) return null;

  const awardDateMs = parseAwardDateMs(award.awardedAt);
  const formattedDate = awardDateMs
    ? new Date(awardDateMs).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      })
    : 'Today';

  const handleConfirm = async () => {
    setClosing(true);
    try {
      await onAcknowledge(award.id);
    } finally {
      setClosing(false);
    }
  };

  return (
    <Dialog open={Boolean(award)} onOpenChange={(open) => !open && handleConfirm()}>
      <DialogContent className="max-w-lg rounded-[32px] border-2 border-amber-300/80 bg-gradient-to-b from-amber-50/90 via-white to-sky-50/70 p-0 overflow-hidden shadow-2xl">
        {/* Top metallic celebration banner */}
        <div className="relative bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-6 pt-8 pb-10 text-center text-white overflow-hidden">
          <div
            className="pointer-events-none absolute inset-0 opacity-30"
            style={{
              backgroundImage:
                'radial-gradient(circle at 20% 25%, #F59E0B 0%, transparent 45%), radial-gradient(circle at 80% 30%, #38BDF8 0%, transparent 45%)',
            }}
          />
          <div className="relative z-10 flex flex-col items-center">
            <Badge className="bg-amber-400/20 text-amber-200 border border-amber-300/40 px-3.5 py-1 text-[10px] font-black uppercase tracking-[0.2em]">
              <Sparkles className="w-3.5 h-3.5 mr-1.5" />
              Verified Performance Award
            </Badge>

            <div className="mt-5 mb-3 animate-in zoom-in-75 duration-500">
              <MedalGraphic
                graphicKey={award.graphicKey}
                stylePreset={graphicStyle}
                size="xl"
                animated
              />
            </div>

            {award.starLevel > 0 && (
              <div className="mb-2">
                <StarLevelDisplay stars={award.starLevel} size="md" />
              </div>
            )}

            <DialogHeader className="space-y-1 text-center sm:text-center">
              <DialogTitle className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                Congratulations!
              </DialogTitle>
              <DialogDescription className="text-sm sm:text-base font-bold text-amber-200">
                You have achieved the {award.title}
              </DialogDescription>
            </DialogHeader>
          </div>
        </div>

        {/* Details body */}
        <div className="px-6 py-6 space-y-5">
          <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs space-y-2">
            <p className="text-[11px] font-black uppercase tracking-wider text-indigo-700 flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5" /> Reason for Earning
            </p>
            <p className="text-sm font-semibold text-slate-800 leading-relaxed">
              {award.reason}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                Performance Score
              </p>
              <p className="text-xl font-black text-slate-900 tabular-nums mt-0.5">
                {award.scoreAtAward}/100
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <Calendar className="w-3 h-3" /> Award Date
              </p>
              <p className="text-sm font-black text-slate-900 mt-1">{formattedDate}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
            <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>
              Saved permanently in your My Medals &amp; Achievements history ({award.periodLabel}).
            </span>
          </div>

          <Button
            type="button"
            disabled={closing}
            onClick={handleConfirm}
            className="w-full h-12 rounded-2xl bg-gradient-to-r from-indigo-600 via-blue-600 to-emerald-600 hover:from-indigo-700 hover:to-emerald-700 text-white font-black text-sm uppercase tracking-wider shadow-lg"
          >
            <CheckCircle2 className="w-4 h-4 mr-2" />
            {closing ? 'Saving...' : 'Awesome! View My Medals'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
