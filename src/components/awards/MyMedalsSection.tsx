'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  collection,
  doc,
  limit,
  query,
  where,
} from 'firebase/firestore';
import {
  Award,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Lock,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  XCircle,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useCollection, useDoc, useFirestore, useUser } from '@/firebase';
import { cn } from '@/lib/utils';
import {
  AgentAwardRecord,
  acknowledgeAwardPopup,
  buildEligibleNewAwards,
  computeAgentPerformanceMetrics,
  getAchievementProgress,
  getMonthPeriodLabel,
  getNextAchievementTarget,
  getNextMedalProgress,
  getPreviousMonthPeriodKey,
  mergeAwardConfig,
  parseAwardDateMs,
  persistVerifiedAwards,
} from '@/lib/awards-system';
import { MedalGraphic, StarLevelDisplay } from '@/components/awards/MedalGraphics';
import { AwardCelebrationModal } from '@/components/awards/AwardCelebrationModal';

interface MyMedalsSectionProps {
  /** Compact mode for embedding in dashboard overview with link to full awards hub */
  compact?: boolean;
  /** Optional pre-loaded profile and vendors to avoid redundant queries */
  profileOverride?: any;
  vendorsOverride?: any[];
}

export function MyMedalsSection({
  compact = false,
  profileOverride,
  vendorsOverride,
}: MyMedalsSectionProps) {
  const { user } = useUser();
  const db = useFirestore();

  const shouldFetchProfile = profileOverride === undefined;
  const shouldFetchVendors = vendorsOverride === undefined;

  const profileRef = useMemo(
    () => (db && user && shouldFetchProfile ? doc(db, 'candidates', user.uid) : null),
    [db, user, shouldFetchProfile]
  );
  const { data: fetchedProfile } = useDoc<any>(profileRef);
  const profile = shouldFetchProfile ? fetchedProfile : profileOverride;

  const vendorsQuery = useMemo(
    () =>
      db && user && shouldFetchVendors
        ? query(collection(db, 'vendors'), where('candidateUid', '==', user.uid), limit(500))
        : null,
    [db, user, shouldFetchVendors]
  );
  const { data: fetchedVendors } = useCollection<any>(vendorsQuery);
  const vendors = useMemo(
    () => (shouldFetchVendors ? fetchedVendors || [] : vendorsOverride || []),
    [shouldFetchVendors, fetchedVendors, vendorsOverride]
  );

  const configRef = useMemo(() => (db ? doc(db, 'site_settings', 'award_config') : null), [db]);
  const { data: rawConfig } = useDoc<any>(configRef);
  const config = useMemo(() => mergeAwardConfig(rawConfig), [rawConfig]);

  const awardsQuery = useMemo(
    () =>
      db && user
        ? query(collection(db, 'agent_awards'), where('candidateUid', '==', user.uid), limit(250))
        : null,
    [db, user]
  );
  const { data: rawAwards, loading: awardsLoading } = useCollection<AgentAwardRecord>(awardsQuery);

  const awards: AgentAwardRecord[] = useMemo(() => {
    const list = (rawAwards || []) as AgentAwardRecord[];
    return [...list].sort((a, b) => parseAwardDateMs(b.awardedAt) - parseAwardDateMs(a.awardedAt));
  }, [rawAwards]);

  const metrics = useMemo(() => {
    if (!user) return null;
    return computeAgentPerformanceMetrics(
      {
        ...(profile || {}),
        uid: user.uid,
        name: profile?.name || user.displayName || user.email?.split('@')[0] || 'Agent',
      },
      vendors,
      config
    );
  }, [user, profile, vendors, config]);

  // Automatic verified award issuance (strictly deterministic & duplicate-free; never alters wallet)
  const syncSignatureRef = useRef<string>('');
  useEffect(() => {
    if (!db || !user || !metrics || awardsLoading) return;
    if (!profile) return; // wait until real candidate profile exists in backend

    const eligible = buildEligibleNewAwards(metrics, awards, config, {
      source: 'verified_system',
    });
    if (eligible.length === 0) return;

    const sig = eligible.map((a) => a.id).sort().join('|');
    if (syncSignatureRef.current === sig) return;
    syncSignatureRef.current = sig;

    persistVerifiedAwards(db, eligible).catch((err) => {
      console.error('Verified award sync skipped:', err);
    });
  }, [db, user, profile, metrics, awards, awardsLoading, config]);

  // Celebration modal queue for unacknowledged Active awards
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const activeCelebrationAward = useMemo(() => {
    return (
      awards.find(
        (a) =>
          a.status === 'Active' &&
          a.acknowledged !== true &&
          !dismissedIds.includes(a.id)
      ) || null
    );
  }, [awards, dismissedIds]);

  const handleAcknowledgePopup = async (awardId: string) => {
    setDismissedIds((prev) => (prev.includes(awardId) ? prev : [...prev, awardId]));
    if (!db) return;
    try {
      await acknowledgeAwardPopup(db, awardId);
    } catch (err) {
      console.error('Could not acknowledge award popup:', err);
    }
  };

  const summary = useMemo(() => {
    const activeAwards = awards.filter((a) => a.status === 'Active');
    const prevMonthKey = getPreviousMonthPeriodKey();

    const goldMedals = activeAwards.filter(
      (a) => a.awardKind === 'performance_medal' && a.medalTierKey === 'gold_medal'
    ).length;
    const silverMedals = activeAwards.filter(
      (a) => a.awardKind === 'performance_medal' && a.medalTierKey === 'silver_medal'
    ).length;
    const bronzeMedals = activeAwards.filter(
      (a) => a.awardKind === 'performance_medal' && a.medalTierKey === 'bronze_medal'
    ).length;
    const platinumStars = activeAwards.filter(
      (a) => a.awardKind === 'performance_medal' && a.medalTierKey === 'platinum_star'
    ).length;
    const specialAwards = activeAwards.filter(
      (a) => a.awardKind === 'special_achievement'
    ).length;
    const previousMonthAwards = activeAwards.filter((a) => a.periodKey === prevMonthKey);

    return {
      totalEarned: activeAwards.length,
      platinumStars,
      goldMedals,
      silverMedals,
      bronzeMedals,
      specialAwards,
      previousMonthKey: prevMonthKey,
      previousMonthLabel: getMonthPeriodLabel(prevMonthKey),
      previousMonthAwards,
    };
  }, [awards]);

  const [historyFilter, setHistoryFilter] = useState<'all' | 'medals' | 'special'>('all');

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'medals') {
      return awards.filter((a) => a.awardKind === 'performance_medal');
    }
    if (historyFilter === 'special') {
      return awards.filter((a) => a.awardKind === 'special_achievement');
    }
    return awards;
  }, [awards, historyFilter]);

  if (!metrics) return null;

  const nextMedal = getNextMedalProgress(metrics.performanceScore, config);
  const nextAchievement = getNextAchievementTarget(metrics, awards, config);

  const earnedAchievementMap = new Map<string, AgentAwardRecord>();
  awards.forEach((a) => {
    if (a.awardKind === 'special_achievement' && a.status !== 'Revoked') {
      const existing = earnedAchievementMap.get(a.awardKey);
      if (!existing || existing.status === 'Pending Review') {
        earnedAchievementMap.set(a.awardKey, a);
      }
    }
  });

  const visibleAchievements = compact
    ? config.specialAchievements.filter((a) => a.enabled).slice(0, 8)
    : config.specialAchievements.filter((a) => a.enabled);

  return (
    <section aria-labelledby="my-medals-heading" className="space-y-6">
      <AwardCelebrationModal
        award={activeCelebrationAward}
        graphicStyle={config.graphicStyle}
        onAcknowledge={handleAcknowledgePopup}
      />

      <Card className="rounded-3xl border-2 border-amber-200/80 bg-white shadow-lg overflow-hidden">
        {/* Hero Header */}
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-5 sm:px-8 py-6 text-white">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-center gap-4 sm:gap-5">
              <div className="rounded-2xl bg-white/10 border border-white/20 p-2 backdrop-blur-xs">
                <MedalGraphic
                  graphicKey={metrics.currentTier.graphicKey}
                  stylePreset={config.graphicStyle}
                  size="lg"
                  animated
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.2em] text-amber-300">
                    <Trophy className="w-3.5 h-3.5" /> MY MEDALS &amp; ACHIEVEMENTS
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-black uppercase text-emerald-200">
                    <ShieldCheck className="w-3 h-3" /> Verified Backend Score
                  </span>
                </div>
                <h2
                  id="my-medals-heading"
                  className="text-2xl sm:text-3xl font-black tracking-tight text-white"
                >
                  {metrics.currentTier.name}
                </h2>
                <div className="flex flex-wrap items-center gap-3 pt-0.5">
                  <StarLevelDisplay stars={metrics.starLevel} size="md" />
                  <span className="text-xs font-bold text-slate-300">
                    {metrics.starLevel} / 5 Star Level
                  </span>
                </div>
              </div>
            </div>

            {/* Verified Performance Score Gauge */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-4">
              <div className="rounded-2xl bg-white/10 border border-white/15 px-5 py-3.5 min-w-[160px]">
                <p className="text-[10px] font-black uppercase tracking-widest text-sky-200">
                  Performance Score
                </p>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-3xl font-black text-white tabular-nums">
                    {metrics.performanceScore}
                  </span>
                  <span className="text-sm font-bold text-slate-300">/100</span>
                </div>
                <p className="text-[11px] font-semibold text-emerald-300 mt-1 tabular-nums">
                  {metrics.verifiedVendors} Verified · {metrics.verificationRate}% Rate
                </p>
              </div>

              {compact && (
                <Button
                  asChild
                  className="h-12 px-5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs uppercase tracking-wider shadow-md"
                >
                  <Link href="/candidate/awards">
                    Full Trophy Room <ChevronRight className="w-4 h-4 ml-1" />
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </div>

        <CardContent className="p-5 sm:p-8 space-y-7">
          {/* 6 KPI Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4">
              <p className="text-[10px] font-black uppercase tracking-wider text-indigo-700">
                Total Awards Earned
              </p>
              <p className="text-2xl sm:text-3xl font-black text-slate-950 tabular-nums mt-1">
                {summary.totalEarned}
              </p>
              <p className="text-[11px] font-semibold text-slate-600 mt-0.5">
                {summary.platinumStars > 0 ? `${summary.platinumStars} Platinum` : 'Lifetime Active'}
              </p>
            </div>

            <div className="rounded-2xl border border-amber-300 bg-amber-50/80 p-4">
              <p className="text-[10px] font-black uppercase tracking-wider text-amber-800">
                Gold Medals
              </p>
              <p className="text-2xl sm:text-3xl font-black text-amber-900 tabular-nums mt-1">
                {summary.goldMedals}
              </p>
              <p className="text-[11px] font-semibold text-amber-700 mt-0.5">90–94 Score</p>
            </div>

            <div className="rounded-2xl border border-slate-300 bg-slate-100/80 p-4">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-700">
                Silver Medals
              </p>
              <p className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums mt-1">
                {summary.silverMedals}
              </p>
              <p className="text-[11px] font-semibold text-slate-600 mt-0.5">80–89 Score</p>
            </div>

            <div className="rounded-2xl border border-orange-300 bg-orange-50/80 p-4">
              <p className="text-[10px] font-black uppercase tracking-wider text-orange-800">
                Bronze Medals
              </p>
              <p className="text-2xl sm:text-3xl font-black text-orange-900 tabular-nums mt-1">
                {summary.bronzeMedals}
              </p>
              <p className="text-[11px] font-semibold text-orange-700 mt-0.5">70–79 Score</p>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4">
              <p className="text-[10px] font-black uppercase tracking-wider text-emerald-800">
                Special Awards
              </p>
              <p className="text-2xl sm:text-3xl font-black text-emerald-900 tabular-nums mt-1">
                {summary.specialAwards}
              </p>
              <p className="text-[11px] font-semibold text-emerald-700 mt-0.5">Trophies &amp; Seals</p>
            </div>

            <div className="rounded-2xl border border-sky-200 bg-sky-50/80 p-4">
              <p className="text-[10px] font-black uppercase tracking-wider text-sky-800">
                Prev. Month Awards
              </p>
              <p className="text-2xl sm:text-3xl font-black text-sky-950 tabular-nums mt-1">
                {summary.previousMonthAwards.length}
              </p>
              <p className="text-[11px] font-semibold text-sky-700 mt-0.5 truncate">
                {summary.previousMonthLabel}
              </p>
            </div>
          </div>

          {/* Next Medal Target & Progress Towards Next Achievement */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <MedalGraphic
                    graphicKey={
                      nextMedal.nextTier
                        ? nextMedal.nextTier.graphicKey
                        : metrics.currentTier.graphicKey
                    }
                    stylePreset={config.graphicStyle}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-black uppercase tracking-wider text-indigo-700 flex items-center gap-1">
                      <Target className="w-3.5 h-3.5" /> Next Medal Target
                    </p>
                    <p className="text-base font-black text-slate-900 truncate">
                      {nextMedal.nextTier
                        ? `${nextMedal.nextTier.name} (${nextMedal.nextTier.minScore}–${nextMedal.nextTier.maxScore})`
                        : 'Top Tier Reached — Platinum Star!'}
                    </p>
                  </div>
                </div>
                <span className="text-sm font-black text-indigo-700 tabular-nums shrink-0">
                  {nextMedal.progressPercent}%
                </span>
              </div>
              <Progress value={nextMedal.progressPercent} className="h-2.5 bg-slate-200" />
              <p className="text-xs font-semibold text-slate-600">
                {nextMedal.nextTier
                  ? `Gain ${nextMedal.pointsNeeded} more verified performance point(s) to unlock ${nextMedal.nextTier.name}.`
                  : 'Maintain verified vendor quality and zero duplicates to keep Platinum Star.'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <MedalGraphic
                    graphicKey={
                      nextAchievement.achievement
                        ? nextAchievement.achievement.graphicKey
                        : 'trophy_month'
                    }
                    stylePreset={config.graphicStyle}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-black uppercase tracking-wider text-emerald-700 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" /> Progress Towards Next Achievement
                    </p>
                    <p className="text-base font-black text-slate-900 truncate">
                      {nextAchievement.achievement
                        ? nextAchievement.achievement.title
                        : 'All Active Achievements Completed!'}
                    </p>
                  </div>
                </div>
                <span className="text-sm font-black text-emerald-700 tabular-nums shrink-0">
                  {nextAchievement.progressPercent}%
                </span>
              </div>
              <Progress value={nextAchievement.progressPercent} className="h-2.5 bg-slate-200" />
              <p className="text-xs font-semibold text-slate-600">{nextAchievement.progressText}</p>
            </div>
          </div>

          {/* Transparent Verified Performance Score Breakdown */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <p className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" /> Verified Quality Score Factors (Not Quantity Alone)
              </p>
              <span className="text-[11px] font-bold text-slate-500">
                Medals are separate from wallet commission
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {[
                ['KYC Verified', `${metrics.scoreBreakdown.kycScore}/20`],
                ['Training Done', `${metrics.scoreBreakdown.trainingScore}/15`],
                ['Approval Rate', `${metrics.scoreBreakdown.verificationRateScore}/30`],
                ['Zero Duplicates', `${metrics.scoreBreakdown.duplicateIntegrityScore}/15`],
                ['Consistency', `${metrics.scoreBreakdown.consistencyScore}/10`],
                ['Quality / Rating', `${metrics.scoreBreakdown.satisfactionScore}/10`],
              ].map(([label, val]) => (
                <div
                  key={label}
                  className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 text-center"
                >
                  <p className="text-[10px] font-bold text-slate-500 uppercase">{label}</p>
                  <p className="text-sm font-black text-slate-900 tabular-nums mt-0.5">{val}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Special Achievements Showcase */}
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base sm:text-lg font-black text-slate-900 uppercase tracking-tight">
                  Special Achievement Awards
                </h3>
                <p className="text-xs font-semibold text-slate-500">
                  Awarded automatically only when verified backend conditions are fulfilled.
                </p>
              </div>
              {compact && (
                <Link
                  href="/candidate/awards"
                  className="text-xs font-black text-indigo-700 hover:text-indigo-800 uppercase tracking-wider flex items-center gap-1"
                >
                  View All {config.specialAchievements.filter((a) => a.enabled).length} Awards
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {visibleAchievements.map((ach) => {
                const earnedRecord = earnedAchievementMap.get(ach.key);
                const isEarned = earnedRecord?.status === 'Active';
                const isPending = earnedRecord?.status === 'Pending Review';
                const prog = getAchievementProgress(ach, metrics);

                return (
                  <div
                    key={ach.key}
                    className={cn(
                      'rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-all',
                      isEarned
                        ? 'border-amber-300 bg-gradient-to-b from-amber-50/70 to-white shadow-sm'
                        : isPending
                          ? 'border-sky-300 bg-sky-50/40'
                          : 'border-slate-200 bg-slate-50/50'
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <div className={cn(!isEarned && !isPending && 'opacity-55 grayscale-[45%]')}>
                        <MedalGraphic
                          graphicKey={ach.graphicKey}
                          stylePreset={config.graphicStyle}
                          size="sm"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {isEarned ? (
                            <Badge className="bg-emerald-600 text-white border-none text-[9px] font-black uppercase">
                              <CheckCircle2 className="w-2.5 h-2.5 mr-1" /> Earned
                            </Badge>
                          ) : isPending ? (
                            <Badge className="bg-sky-600 text-white border-none text-[9px] font-black uppercase">
                              <Clock className="w-2.5 h-2.5 mr-1" /> Admin Review
                            </Badge>
                          ) : (
                            <Badge className="bg-slate-200 text-slate-700 border-none text-[9px] font-black uppercase">
                              <Lock className="w-2.5 h-2.5 mr-1" /> Locked
                            </Badge>
                          )}
                        </div>
                        <p className="text-sm font-black text-slate-900 leading-snug mt-1">
                          {ach.title}
                        </p>
                        <p className="text-[11px] font-medium text-slate-600 line-clamp-2 mt-0.5">
                          {ach.description}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="text-slate-600 truncate">
                          {isEarned
                            ? earnedRecord?.periodLabel || 'Verified'
                            : isPending
                              ? 'Awaiting Admin Approval'
                              : prog.progressText}
                        </span>
                        <span className="tabular-nums text-slate-800 shrink-0 ml-2">
                          {isEarned ? '100%' : `${prog.progressPercent}%`}
                        </span>
                      </div>
                      <Progress
                        value={isEarned ? 100 : prog.progressPercent}
                        className="h-1.5 bg-slate-200"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Previous Month Awards Spotlight */}
          <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black uppercase tracking-wider text-sky-950 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-sky-600" />
                Previous Month Awards ({summary.previousMonthLabel})
              </h3>
              <span className="text-xs font-black text-sky-800 tabular-nums">
                {summary.previousMonthAwards.length} Earned
              </span>
            </div>
            {summary.previousMonthAwards.length === 0 ? (
              <p className="text-xs font-semibold text-slate-600">
                No historical medals recorded for {summary.previousMonthLabel}. All monthly medals earned going forward are preserved permanently here.
              </p>
            ) : (
              <div className="flex flex-wrap gap-3">
                {summary.previousMonthAwards.map((aw) => (
                  <div
                    key={aw.id}
                    className="flex items-center gap-2.5 rounded-xl bg-white border border-sky-200 px-3.5 py-2 shadow-xs"
                  >
                    <MedalGraphic
                      graphicKey={aw.graphicKey}
                      stylePreset={config.graphicStyle}
                      size="xs"
                    />
                    <div>
                      <p className="text-xs font-black text-slate-900">{aw.title}</p>
                      <p className="text-[10px] font-bold text-slate-500 tabular-nums">
                        Score {aw.scoreAtAward}/100
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Permanent Award History (Read-only — preserves historical medals even if score changes) */}
          <div className="space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-black text-slate-900 uppercase tracking-tight flex items-center gap-2">
                  <Award className="w-5 h-5 text-indigo-600" /> Permanent Award History
                </h3>
                <p className="text-xs font-semibold text-slate-500">
                  Historical medals remain preserved even when your current monthly score changes.
                </p>
              </div>
              <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start">
                {(
                  [
                    ['all', 'All'],
                    ['medals', 'Performance Medals'],
                    ['special', 'Special Awards'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setHistoryFilter(key)}
                    className={cn(
                      'px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wide transition-colors cursor-pointer',
                      historyFilter === key
                        ? 'bg-white text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filteredHistory.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                <p className="text-sm font-black text-slate-700">No Awards Recorded Yet</p>
                <p className="text-xs font-semibold text-slate-500 mt-1">
                  Complete your KYC, training, and verified vendor onboardings to unlock your first verified medal.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white overflow-hidden">
                {(compact ? filteredHistory.slice(0, 6) : filteredHistory).map((aw) => {
                  const dateMs = parseAwardDateMs(aw.awardedAt);
                  const dateStr = dateMs
                    ? new Date(dateMs).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })
                    : 'Recent';

                  return (
                    <div
                      key={aw.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div className={cn(aw.status === 'Revoked' && 'opacity-45 grayscale')}>
                          <MedalGraphic
                            graphicKey={aw.graphicKey}
                            stylePreset={config.graphicStyle}
                            size="xs"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-black text-slate-900">{aw.title}</p>
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                              {aw.periodLabel}
                            </span>
                            {aw.status === 'Active' ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                                <CheckCircle2 className="w-3 h-3" /> Verified
                              </span>
                            ) : aw.status === 'Pending Review' ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-sky-100 text-sky-800">
                                <Clock className="w-3 h-3" /> Pending Review
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-rose-100 text-rose-800">
                                <XCircle className="w-3 h-3" /> Revoked
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-medium text-slate-600 mt-1">{aw.reason}</p>
                          {aw.status === 'Revoked' && aw.revokedReason && (
                            <p className="text-xs font-bold text-rose-700 mt-1">
                              Admin Revocation Reason: {aw.revokedReason}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="text-left sm:text-right shrink-0 pl-13 sm:pl-0">
                        <p className="text-xs font-black text-slate-900 tabular-nums">
                          Score: {aw.scoreAtAward}/100
                        </p>
                        <p className="text-[11px] font-semibold text-slate-500 mt-0.5">{dateStr}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
