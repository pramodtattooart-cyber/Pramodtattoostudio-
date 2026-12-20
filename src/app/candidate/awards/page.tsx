'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MyMedalsSection } from '@/components/awards/MyMedalsSection';

export default function CandidateAwardsPage() {
  return (
    <div className="space-y-6 pb-16 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.2em] text-amber-700 flex items-center gap-1.5">
            <Trophy className="w-4 h-4" /> Agent Recognition &amp; Trophy Room
          </p>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight uppercase mt-1">
            MY MEDALS &amp; ACHIEVEMENTS
          </h1>
          <p className="text-xs sm:text-sm font-semibold text-slate-600 mt-0.5">
            Verified performance medals, star ratings, milestones, and permanent recognition history.
          </p>
        </div>

        <Button
          asChild
          variant="outline"
          className="h-11 rounded-2xl border-2 border-slate-200 bg-white font-black text-xs uppercase tracking-wider self-start sm:self-auto"
        >
          <Link href="/candidate/performance">
            <ArrowLeft className="w-4 h-4 mr-1.5" /> Back to Performance
          </Link>
        </Button>
      </div>

      <MyMedalsSection />
    </div>
  );
}
