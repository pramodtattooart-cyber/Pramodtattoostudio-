'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  limit,
  query,
  setDoc,
} from 'firebase/firestore';
import {
  Award,
  CheckCircle2,
  Clock,
  Crown,
  History,
  Loader2,
  Palette,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { useCollection, useDoc, useFirestore, useUser } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import {
  AgentAwardRecord,
  AgentPerformanceMetrics,
  AwardAuditLog,
  AwardSystemConfig,
  GraphicStylePreset,
  MedalGraphicKey,
  approvePendingAward,
  buildAwardDocId,
  buildEligibleNewAwards,
  computeAgentPerformanceMetrics,
  getIsoWeekPeriodKey,
  getMonthPeriodKey,
  getMonthPeriodLabel,
  mergeAwardConfig,
  parseAwardDateMs,
  persistVerifiedAwards,
  revokeAwardWithAudit,
} from '@/lib/awards-system';
import { MedalGraphic, StarLevelDisplay } from '@/components/awards/MedalGraphics';

const GRAPHIC_KEY_OPTIONS: { value: MedalGraphicKey; label: string }[] = [
  { value: 'platinum_star', label: 'Platinum Star' },
  { value: 'gold_medal', label: 'Gold Medal' },
  { value: 'silver_medal', label: 'Silver Medal' },
  { value: 'bronze_medal', label: 'Bronze Medal' },
  { value: 'rising_badge', label: 'Rising Performer Emblem' },
  { value: 'improvement_badge', label: 'Improvement Badge' },
  { value: 'trophy_month', label: 'Gold Monthly Trophy' },
  { value: 'trophy_week', label: 'Silver Weekly Trophy' },
  { value: 'milestone_diamond', label: 'Milestone Diamond' },
  { value: 'quality_shield', label: 'Quality Shield' },
  { value: 'satisfaction_star', label: 'Satisfaction Star' },
  { value: 'consistent_flame', label: 'Consistency Flame' },
  { value: 'rising_star', label: 'Rising Star' },
  { value: 'platinum_crown', label: 'Platinum Crown' },
  { value: 'zero_dup_seal', label: 'Zero Duplicate Seal' },
  { value: 'best_rate_crown', label: 'Best Rate Crown' },
];

export default function AdminAwardsManagementPage() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  // Live collections
  const candidatesQuery = useMemo(
    () => (db ? query(collection(db, 'candidates'), limit(500)) : null),
    [db]
  );
  const vendorsQuery = useMemo(
    () => (db ? query(collection(db, 'vendors'), limit(1000)) : null),
    [db]
  );
  const awardsQuery = useMemo(
    () => (db ? query(collection(db, 'agent_awards'), limit(1000)) : null),
    [db]
  );
  const auditLogsQuery = useMemo(
    () => (db ? query(collection(db, 'award_audit_logs'), limit(400)) : null),
    [db]
  );
  const configRef = useMemo(() => (db ? doc(db, 'site_settings', 'award_config') : null), [db]);

  const { data: rawCandidates, loading: candidatesLoading } = useCollection<any>(candidatesQuery);
  const { data: rawVendors } = useCollection<any>(vendorsQuery);
  const { data: rawAwards } = useCollection<AgentAwardRecord>(awardsQuery);
  const { data: rawAuditLogs } = useCollection<AwardAuditLog>(auditLogsQuery);
  const { data: rawConfig } = useDoc<any>(configRef);

  const liveConfig = useMemo(() => mergeAwardConfig(rawConfig), [rawConfig]);
  const [draftConfig, setDraftConfig] = useState<AwardSystemConfig>(liveConfig);
  const [savingConfig, setSavingConfig] = useState(false);

  useEffect(() => {
    setDraftConfig(liveConfig);
  }, [liveConfig]);

  const awards: AgentAwardRecord[] = useMemo(() => {
    return [...((rawAwards || []) as AgentAwardRecord[])].sort(
      (a, b) => parseAwardDateMs(b.awardedAt) - parseAwardDateMs(a.awardedAt)
    );
  }, [rawAwards]);

  const auditLogs: AwardAuditLog[] = useMemo(() => {
    return [...((rawAuditLogs || []) as AwardAuditLog[])].sort(
      (a, b) => parseAwardDateMs(b.createdAt) - parseAwardDateMs(a.createdAt)
    );
  }, [rawAuditLogs]);

  // Group vendors & awards by candidateUid
  const vendorsByAgent = useMemo(() => {
    const map = new Map<string, any[]>();
    (rawVendors || []).forEach((v: any) => {
      const uid = String(v?.candidateUid || '');
      if (!uid) return;
      const arr = map.get(uid) || [];
      arr.push(v);
      map.set(uid, arr);
    });
    return map;
  }, [rawVendors]);

  const awardsByAgent = useMemo(() => {
    const map = new Map<string, AgentAwardRecord[]>();
    awards.forEach((a) => {
      const arr = map.get(a.candidateUid) || [];
      arr.push(a);
      map.set(a.candidateUid, arr);
    });
    return map;
  }, [awards]);

  const agentMetricsList: AgentPerformanceMetrics[] = useMemo(() => {
    return (rawCandidates || [])
      .map((cand: any) =>
        computeAgentPerformanceMetrics(
          cand,
          vendorsByAgent.get(String(cand.uid || cand.id || '')) || [],
          liveConfig
        )
      )
      .sort((a, b) => {
        if (b.performanceScore !== a.performanceScore) {
          return b.performanceScore - a.performanceScore;
        }
        return b.verifiedVendors - a.verifiedVendors;
      });
  }, [rawCandidates, vendorsByAgent, liveConfig]);

  // Monthly & Weekly Winner Rankings (verified score + verified vendor count)
  const monthlyRankings = useMemo(() => {
    return [...agentMetricsList]
      .filter((m) => m.monthlyVerifiedVendors > 0 || m.verifiedVendors > 0)
      .sort((a, b) => {
        const scoreA = a.monthlyVerifiedVendors * 10 + a.performanceScore;
        const scoreB = b.monthlyVerifiedVendors * 10 + b.performanceScore;
        return scoreB - scoreA;
      })
      .slice(0, 10);
  }, [agentMetricsList]);

  const weeklyRankings = useMemo(() => {
    return [...agentMetricsList]
      .filter((m) => m.weeklyVerifiedVendors > 0 || m.verifiedVendors > 0)
      .sort((a, b) => {
        const scoreA = a.weeklyVerifiedVendors * 12 + a.performanceScore;
        const scoreB = b.weeklyVerifiedVendors * 12 + b.performanceScore;
        return scoreB - scoreA;
      })
      .slice(0, 10);
  }, [agentMetricsList]);

  const pendingReviewAwards = useMemo(
    () => awards.filter((a) => a.status === 'Pending Review'),
    [awards]
  );

  // Filters & Action State
  const [agentSearch, setAgentSearch] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'ALL' | 'Active' | 'Pending Review' | 'Revoked'>('ALL');
  const [syncingAll, setSyncingAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Revocation Dialog State (mandatory reason required)
  const [revokeTarget, setRevokeTarget] = useState<AgentAwardRecord | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revoking, setRevoking] = useState(false);

  const filteredAgents = useMemo(() => {
    const q = agentSearch.trim().toLowerCase();
    if (!q) return agentMetricsList;
    return agentMetricsList.filter(
      (m) =>
        m.candidateName.toLowerCase().includes(q) ||
        m.candidateId.toLowerCase().includes(q) ||
        m.referralId.toLowerCase().includes(q) ||
        m.currentTier.name.toLowerCase().includes(q)
    );
  }, [agentMetricsList, agentSearch]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return awards.filter((a) => {
      if (historyStatusFilter !== 'ALL' && a.status !== historyStatusFilter) return false;
      if (!q) return true;
      return (
        a.candidateName.toLowerCase().includes(q) ||
        a.title.toLowerCase().includes(q) ||
        a.periodLabel.toLowerCase().includes(q) ||
        a.candidateId.toLowerCase().includes(q)
      );
    });
  }, [awards, historySearch, historyStatusFilter]);

  const activeAwardsCount = useMemo(
    () => awards.filter((a) => a.status === 'Active').length,
    [awards]
  );
  const revokedAwardsCount = useMemo(
    () => awards.filter((a) => a.status === 'Revoked').length,
    [awards]
  );

  const handleEvaluateAllAgents = async () => {
    if (!db || !user) return;
    setSyncingAll(true);
    try {
      let totalIssued = 0;
      for (const m of agentMetricsList) {
        const existing = awardsByAgent.get(m.candidateUid) || [];
        const newOnes = buildEligibleNewAwards(m, existing, liveConfig, {
          source: 'verified_system',
        });
        if (newOnes.length > 0) {
          const persisted = await persistVerifiedAwards(db, newOnes, {
            actorUid: user.uid,
            actorEmail: user.email || 'admin',
            writeAuditLog: true,
          });
          totalIssued += persisted.length;
        }
      }

      await addDoc(collection(db, 'award_audit_logs'), {
        action: 'BATCH_EVALUATED',
        reason: `Evaluated ${agentMetricsList.length} agents against verified backend performance rules.`,
        actorUid: user.uid,
        actorEmail: user.email || 'admin',
        details: `${totalIssued} new verified award(s) issued (duplicates prevented).`,
        createdAt: new Date().toISOString(),
      }).catch(() => {});

      toast({
        title: totalIssued > 0 ? `${totalIssued} Verified Award(s) Issued` : 'All Agents Up to Date',
        description:
          totalIssued > 0
            ? 'New performance medals and verified achievements have been saved and notified.'
            : 'No new qualifying awards were pending — duplicate protection kept all records clean.',
      });
    } catch (err) {
      console.error('Batch award evaluation error:', err);
      toast({
        title: 'Evaluation Failed',
        description: 'Could not evaluate agent awards. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setSyncingAll(false);
    }
  };

  const handleSyncSingleAgent = async (m: AgentPerformanceMetrics) => {
    if (!db || !user) return;
    setBusyId(m.candidateUid);
    try {
      const existing = awardsByAgent.get(m.candidateUid) || [];
      const newOnes = buildEligibleNewAwards(m, existing, liveConfig, {
        source: 'verified_system',
      });
      if (newOnes.length === 0) {
        toast({
          title: 'No New Awards Eligible',
          description: `${m.candidateName} already has all currently qualified medals for this period.`,
        });
        return;
      }
      const created = await persistVerifiedAwards(db, newOnes, {
        actorUid: user.uid,
        actorEmail: user.email || 'admin',
        writeAuditLog: true,
      });
      toast({
        title: `${created.length} Award(s) Issued to ${m.candidateName}`,
        description: created.map((c) => c.title).join(', '),
      });
    } catch (err) {
      console.error('Single agent sync failed:', err);
      toast({ title: 'Sync Failed', variant: 'destructive' });
    } finally {
      setBusyId(null);
    }
  };

  const handleGrantPeriodWinner = async (
    m: AgentPerformanceMetrics,
    awardKey: 'top_agent_month' | 'top_agent_week'
  ) => {
    if (!db || !user) return;
    const ach = liveConfig.specialAchievements.find((a) => a.key === awardKey);
    if (!ach) return;

    const periodKey =
      awardKey === 'top_agent_month' ? getMonthPeriodKey() : getIsoWeekPeriodKey();
    const docId = buildAwardDocId(m.candidateUid, awardKey, periodKey);

    if (awards.some((a) => a.id === docId)) {
      toast({
        title: 'Already Awarded for This Period',
        description: `${m.candidateName} already holds ${ach.title} for ${getMonthPeriodLabel(periodKey)}. Duplicate awards are blocked.`,
      });
      return;
    }

    setBusyId(`${awardKey}_${m.candidateUid}`);
    try {
      const rewardAmount = liveConfig.separateRewardEnabled
        ? Number(liveConfig.separateRewardAmounts?.[awardKey] || 0)
        : 0;
      const newAward: AgentAwardRecord = {
        id: docId,
        candidateUid: m.candidateUid,
        candidateName: m.candidateName,
        candidateId: m.candidateId,
        awardKind: 'special_achievement',
        awardKey,
        title: ach.title,
        medalTierKey: '',
        starLevel: m.starLevel,
        graphicKey: ach.graphicKey,
        periodKey,
        periodLabel: getMonthPeriodLabel(periodKey),
        scoreAtAward: m.performanceScore,
        verifiedVendorsAtAward: m.verifiedVendors,
        verificationRateAtAward: m.verificationRate,
        reason: `Congratulations! You have achieved "${ach.title}" for ${getMonthPeriodLabel(periodKey)}. Your verified performance score is ${m.performanceScore}/100 with ${m.verifiedVendors} verified vendor(s).`,
        status: 'Active',
        source: 'admin_approved',
        awardedAt: new Date().toISOString(),
        acknowledged: false,
        reviewedBy: user.email || 'admin',
        reviewedAt: new Date().toISOString(),
        rewardPaid: false,
        separateRewardAmount: rewardAmount,
      };

      const persisted = await persistVerifiedAwards(db, [newAward], {
        actorUid: user.uid,
        actorEmail: user.email || 'admin',
        writeAuditLog: true,
      });

      toast({
        title: persisted.length > 0 ? `${ach.title} Awarded!` : 'Already Exists',
        description:
          persisted.length > 0
            ? `${m.candidateName} has been notified with a congratulatory popup.`
            : 'Duplicate prevented.',
      });
    } catch (err) {
      console.error('Winner grant error:', err);
      toast({ title: 'Grant Failed', variant: 'destructive' });
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveReview = async (award: AgentAwardRecord) => {
    if (!db || !user) return;
    setBusyId(award.id);
    try {
      await approvePendingAward(db, award, user.uid, user.email || 'admin');
      toast({
        title: 'Award Approved & Published',
        description: `${award.title} for ${award.candidateName} is now Active and notified.`,
      });
    } catch (err) {
      console.error('Approve error:', err);
      toast({ title: 'Approval Failed', variant: 'destructive' });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmRevoke = async () => {
    if (!db || !user || !revokeTarget) return;
    if (revokeReason.trim().length < 5) {
      toast({
        title: 'Mandatory Reason Required',
        description: 'Please enter a clear revocation reason (at least 5 characters) for the audit log.',
        variant: 'destructive',
      });
      return;
    }

    setRevoking(true);
    try {
      await revokeAwardWithAudit(
        db,
        revokeTarget,
        revokeReason,
        user.uid,
        user.email || 'admin'
      );
      toast({
        title: 'Award Revoked & Logged',
        description: `${revokeTarget.title} revoked for ${revokeTarget.candidateName} with immutable audit entry.`,
      });
      setRevokeTarget(null);
      setRevokeReason('');
    } catch (err: any) {
      console.error('Revoke error:', err);
      toast({
        title: 'Revocation Failed',
        description: err?.message || 'Could not revoke award.',
        variant: 'destructive',
      });
    } finally {
      setRevoking(false);
    }
  };

  const handleSaveConfig = async () => {
    if (!db || !user) return;
    setSavingConfig(true);
    try {
      const nowIso = new Date().toISOString();
      const payload: AwardSystemConfig = {
        ...draftConfig,
        updatedAt: nowIso,
        updatedBy: user.email || 'admin',
      };
      await setDoc(doc(db, 'site_settings', 'award_config'), payload, { merge: true });
      await addDoc(collection(db, 'award_audit_logs'), {
        action: 'CONFIG_UPDATED',
        reason: 'Admin updated performance medal thresholds, names, graphics, or achievement criteria.',
        actorUid: user.uid,
        actorEmail: user.email || 'admin',
        details: `Graphic Style: ${payload.graphicStyle} · Separate Rewards Enabled: ${payload.separateRewardEnabled ? 'Yes' : 'No'}`,
        createdAt: nowIso,
      }).catch(() => {});

      toast({
        title: 'Award Configuration Saved!',
        description: 'All performance medal ranges, names, graphics, and achievement criteria are now live.',
      });
    } catch (err) {
      console.error('Save award config failed:', err);
      toast({
        title: 'Save Failed',
        description: 'Could not update award configuration.',
        variant: 'destructive',
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const currentMonthLabel = getMonthPeriodLabel(getMonthPeriodKey());
  const currentWeekLabel = getMonthPeriodLabel(getIsoWeekPeriodKey());

  if (candidatesLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-[65vh] gap-4">
        <Loader2 className="w-10 h-10 animate-spin text-amber-600" />
        <p className="text-xs font-black uppercase tracking-[0.3em] text-slate-500">
          Loading Agent Awards &amp; Medal Control...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-20 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-amber-400/20 text-amber-200 border border-amber-300/40 text-[10px] font-black uppercase tracking-widest">
                <Trophy className="w-3.5 h-3.5 mr-1.5" /> Admin Award Control
              </Badge>
              <Badge className="bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 text-[10px] font-black uppercase tracking-widest">
                <ShieldCheck className="w-3.5 h-3.5 mr-1.5" /> Wallet Commission Isolated
              </Badge>
            </div>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight uppercase">
              Agent Awards &amp; Medal Management
            </h1>
            <p className="text-xs sm:text-sm font-semibold text-slate-300 max-w-2xl">
              Configure performance score ranges, medal graphics, and achievement criteria; review monthly/weekly winners; approve special awards; and revoke erroneous medals with mandatory audit logging.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Button
              type="button"
              disabled={syncingAll}
              onClick={handleEvaluateAllAgents}
              className="h-12 px-5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs uppercase tracking-wider shadow-lg"
            >
              {syncingAll ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Evaluating Agents...
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4 mr-2" /> Evaluate &amp; Sync Verified Awards
                </>
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Top KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-2xl border border-slate-200 bg-white shadow-xs">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                Tracked Agents
              </p>
              <p className="text-3xl font-black text-slate-900 tabular-nums mt-1">
                {agentMetricsList.length}
              </p>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-amber-200 bg-amber-50/40 shadow-xs">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-amber-800">
                Active Verified Awards
              </p>
              <p className="text-3xl font-black text-amber-950 tabular-nums mt-1">
                {activeAwardsCount}
              </p>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-amber-200/80 text-amber-900 flex items-center justify-center">
              <Trophy className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-sky-200 bg-sky-50/40 shadow-xs">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-sky-800">
                Pending Admin Review
              </p>
              <p className="text-3xl font-black text-sky-950 tabular-nums mt-1">
                {pendingReviewAwards.length}
              </p>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-sky-200/80 text-sky-900 flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-rose-200 bg-rose-50/40 shadow-xs">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-rose-800">
                Revoked (Audited)
              </p>
              <p className="text-3xl font-black text-rose-950 tabular-nums mt-1">
                {revokedAwardsCount}
              </p>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-rose-200/80 text-rose-900 flex items-center justify-center">
              <ShieldAlert className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Management Tabs */}
      <Tabs defaultValue="agents" className="space-y-6">
        <TabsList className="flex flex-wrap h-auto gap-1.5 bg-white border border-slate-200 p-1.5 rounded-2xl shadow-xs">
          <TabsTrigger value="agents" className="rounded-xl font-black text-xs uppercase px-4 py-2.5">
            <Users className="w-3.5 h-3.5 mr-1.5" /> Agents &amp; Medals
          </TabsTrigger>
          <TabsTrigger value="winners" className="rounded-xl font-black text-xs uppercase px-4 py-2.5">
            <Crown className="w-3.5 h-3.5 mr-1.5" /> Monthly &amp; Weekly Winners
          </TabsTrigger>
          <TabsTrigger value="reviews" className="rounded-xl font-black text-xs uppercase px-4 py-2.5">
            <Clock className="w-3.5 h-3.5 mr-1.5" /> Pending Reviews
            {pendingReviewAwards.length > 0 && (
              <span className="ml-1.5 px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[10px]">
                {pendingReviewAwards.length}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="history" className="rounded-xl font-black text-xs uppercase px-4 py-2.5">
            <Award className="w-3.5 h-3.5 mr-1.5" /> Award History &amp; Revoke
          </TabsTrigger>
          <TabsTrigger value="config" className="rounded-xl font-black text-xs uppercase px-4 py-2.5">
            <Settings className="w-3.5 h-3.5 mr-1.5" /> Thresholds &amp; Graphics
          </TabsTrigger>
          <TabsTrigger value="audit" className="rounded-xl font-black text-xs uppercase px-4 py-2.5">
            <History className="w-3.5 h-3.5 mr-1.5" /> Audit Log
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: ALL AGENTS & THEIR MEDALS */}
        <TabsContent value="agents" className="space-y-4">
          <Card className="rounded-3xl border border-slate-200 bg-white shadow-sm">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4">
              <div>
                <CardTitle className="text-lg font-black uppercase text-slate-900">
                  All Agents &amp; Verified Performance Medals
                </CardTitle>
                <CardDescription className="text-xs font-semibold">
                  Scores combine KYC verification, training completion, verified vendor rate, duplicate-free quality, consistency, and ratings.
                </CardDescription>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={agentSearch}
                  onChange={(e) => setAgentSearch(e.target.value)}
                  placeholder="Search agent name, ID, medal..."
                  className="pl-10 h-10 rounded-xl bg-slate-50 border-slate-200 font-semibold text-xs"
                />
              </div>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead>
                  <tr className="border-y border-slate-200 bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-600">
                    <th className="py-3 px-4">Agent</th>
                    <th className="py-3 px-4">Current Medal &amp; Stars</th>
                    <th className="py-3 px-4">Verified Score</th>
                    <th className="py-3 px-4">Vendors / Rate</th>
                    <th className="py-3 px-4">Duplicates</th>
                    <th className="py-3 px-4">Total Earned</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredAgents.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500 font-bold">
                        No matching agents found.
                      </td>
                    </tr>
                  ) : (
                    filteredAgents.map((m) => {
                      const agentActiveAwards = (awardsByAgent.get(m.candidateUid) || []).filter(
                        (a) => a.status === 'Active'
                      );
                      return (
                        <tr key={m.candidateUid} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3.5 px-4">
                            <p className="font-black text-slate-900">{m.candidateName}</p>
                            <p className="text-[11px] font-mono font-bold text-slate-500">
                              {m.candidateId} · {m.referralId}
                            </p>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <MedalGraphic
                                graphicKey={m.currentTier.graphicKey}
                                stylePreset={liveConfig.graphicStyle}
                                size="xs"
                              />
                              <div>
                                <p className="font-black text-slate-900">{m.currentTier.name}</p>
                                <StarLevelDisplay stars={m.starLevel} size="sm" />
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="text-base font-black text-indigo-700 tabular-nums">
                              {m.performanceScore}/100
                            </span>
                          </td>
                          <td className="py-3.5 px-4 tabular-nums">
                            <p className="font-black text-slate-900">
                              {m.verifiedVendors} / {m.totalVendors} Verified
                            </p>
                            <p className="text-[11px] font-bold text-emerald-700">
                              {m.verificationRate}% Approval Rate
                            </p>
                          </td>
                          <td className="py-3.5 px-4 tabular-nums">
                            <span
                              className={cn(
                                'px-2 py-0.5 rounded-md font-black text-[11px]',
                                m.duplicateVendors === 0
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                              )}
                            >
                              {m.duplicateVendors === 0 ? '0 (Clean)' : `${m.duplicateVendors} Flagged`}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="font-black text-slate-900 tabular-nums">
                              {agentActiveAwards.length} Award(s)
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busyId === m.candidateUid}
                              onClick={() => handleSyncSingleAgent(m)}
                              className="h-9 rounded-xl font-black text-[11px] uppercase border-slate-300"
                            >
                              {busyId === m.candidateUid ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <>
                                  <Sparkles className="w-3.5 h-3.5 mr-1.5 text-amber-600" /> Sync
                                </>
                              )}
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: MONTHLY & WEEKLY WINNERS */}
        <TabsContent value="winners" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Top Agent of the Month */}
          <Card className="rounded-3xl border border-amber-200 bg-white shadow-sm">
            <CardHeader className="border-b border-amber-100 bg-amber-50/40 rounded-t-3xl">
              <div className="flex items-center gap-3">
                <MedalGraphic
                  graphicKey="trophy_month"
                  stylePreset={liveConfig.graphicStyle}
                  size="sm"
                />
                <div>
                  <CardTitle className="text-base font-black uppercase text-slate-900">
                    Top Agent of the Month
                  </CardTitle>
                  <CardDescription className="text-xs font-bold text-amber-800">
                    Period: {currentMonthLabel} · Ranked by verified score &amp; monthly verified vendors
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-4 divide-y divide-slate-100">
              {monthlyRankings.length === 0 ? (
                <p className="py-8 text-center text-xs font-bold text-slate-500">
                  No agents with verified vendor activity yet.
                </p>
              ) : (
                monthlyRankings.map((m, idx) => {
                  const alreadyAwarded = awards.some(
                    (a) =>
                      a.id === buildAwardDocId(m.candidateUid, 'top_agent_month', getMonthPeriodKey()) &&
                      a.status !== 'Revoked'
                  );
                  return (
                    <div
                      key={m.candidateUid}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={cn(
                            'w-7 h-7 rounded-lg flex items-center justify-center font-black text-xs shrink-0',
                            idx === 0
                              ? 'bg-amber-400 text-slate-950'
                              : idx === 1
                                ? 'bg-slate-300 text-slate-900'
                                : idx === 2
                                  ? 'bg-orange-300 text-slate-950'
                                  : 'bg-slate-100 text-slate-600'
                          )}
                        >
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-black text-slate-900 truncate">
                            {m.candidateName}
                          </p>
                          <p className="text-[11px] font-semibold text-slate-600 tabular-nums">
                            Score {m.performanceScore}/100 · {m.monthlyVerifiedVendors} Verified This Month ({m.verifiedVendors} Total)
                          </p>
                        </div>
                      </div>

                      {alreadyAwarded ? (
                        <Badge className="bg-emerald-100 text-emerald-800 border-none text-[10px] font-black uppercase shrink-0">
                          <CheckCircle2 className="w-3 h-3 mr-1" /> Awarded
                        </Badge>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          disabled={busyId === `top_agent_month_${m.candidateUid}`}
                          onClick={() => handleGrantPeriodWinner(m, 'top_agent_month')}
                          className="h-9 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-[11px] uppercase shrink-0"
                        >
                          {busyId === `top_agent_month_${m.candidateUid}` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            'Award Month Trophy'
                          )}
                        </Button>
                      )}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          {/* Top Agent of the Week */}
          <Card className="rounded-3xl border border-indigo-200 bg-white shadow-sm">
            <CardHeader className="border-b border-indigo-100 bg-indigo-50/40 rounded-t-3xl">
              <div className="flex items-center gap-3">
                <MedalGraphic
                  graphicKey="trophy_week"
                  stylePreset={liveConfig.graphicStyle}
                  size="sm"
                />
                <div>
                  <CardTitle className="text-base font-black uppercase text-slate-900">
                    Top Agent of the Week
                  </CardTitle>
                  <CardDescription className="text-xs font-bold text-indigo-800">
                    Period: {currentWeekLabel} · Ranked by verified score &amp; weekly verified vendors
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-4 divide-y divide-slate-100">
              {weeklyRankings.length === 0 ? (
                <p className="py-8 text-center text-xs font-bold text-slate-500">
                  No agents with verified vendor activity yet.
                </p>
              ) : (
                weeklyRankings.map((m, idx) => {
                  const alreadyAwarded = awards.some(
                    (a) =>
                      a.id === buildAwardDocId(m.candidateUid, 'top_agent_week', getIsoWeekPeriodKey()) &&
                      a.status !== 'Revoked'
                  );
                  return (
                    <div
                      key={m.candidateUid}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={cn(
                            'w-7 h-7 rounded-lg flex items-center justify-center font-black text-xs shrink-0',
                            idx === 0
                              ? 'bg-indigo-600 text-white'
                              : idx === 1
                                ? 'bg-slate-300 text-slate-900'
                                : 'bg-slate-100 text-slate-600'
                          )}
                        >
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-black text-slate-900 truncate">
                            {m.candidateName}
                          </p>
                          <p className="text-[11px] font-semibold text-slate-600 tabular-nums">
                            Score {m.performanceScore}/100 · {m.weeklyVerifiedVendors} Verified This Week ({m.verifiedVendors} Total)
                          </p>
                        </div>
                      </div>

                      {alreadyAwarded ? (
                        <Badge className="bg-emerald-100 text-emerald-800 border-none text-[10px] font-black uppercase shrink-0">
                          <CheckCircle2 className="w-3 h-3 mr-1" /> Awarded
                        </Badge>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          disabled={busyId === `top_agent_week_${m.candidateUid}`}
                          onClick={() => handleGrantPeriodWinner(m, 'top_agent_week')}
                          className="h-9 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[11px] uppercase shrink-0"
                        >
                          {busyId === `top_agent_week_${m.candidateUid}` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            'Award Week Trophy'
                          )}
                        </Button>
                      )}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: PENDING MANUAL REVIEWS */}
        <TabsContent value="reviews">
          <Card className="rounded-3xl border border-slate-200 bg-white shadow-sm">
            <CardHeader>
              <CardTitle className="text-lg font-black uppercase text-slate-900">
                Special Awards Pending Manual Admin Review
              </CardTitle>
              <CardDescription className="text-xs font-semibold">
                Approve verified special awards to publish them and trigger the worker congratulatory popup, or revoke with a mandatory reason.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {pendingReviewAwards.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
                  <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                  <p className="text-sm font-black text-slate-800">All Caught Up</p>
                  <p className="text-xs font-semibold text-slate-500 mt-1">
                    There are currently no special awards awaiting manual Admin approval.
                  </p>
                </div>
              ) : (
                pendingReviewAwards.map((aw) => (
                  <div
                    key={aw.id}
                    className="rounded-2xl border border-sky-200 bg-sky-50/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <MedalGraphic
                        graphicKey={aw.graphicKey}
                        stylePreset={liveConfig.graphicStyle}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-black text-slate-900">{aw.title}</p>
                          <Badge className="bg-sky-600 text-white border-none text-[10px] font-black uppercase">
                            {aw.periodLabel}
                          </Badge>
                        </div>
                        <p className="text-xs font-bold text-indigo-800 mt-0.5">
                          Agent: {aw.candidateName} ({aw.candidateId}) · Score: {aw.scoreAtAward}/100 · {aw.verifiedVendorsAtAward} Verified Vendors
                        </p>
                        <p className="text-xs font-medium text-slate-600 mt-1">{aw.reason}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        disabled={busyId === aw.id}
                        onClick={() => handleApproveReview(aw)}
                        className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase"
                      >
                        {busyId === aw.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <>
                            <CheckCircle2 className="w-4 h-4 mr-1.5" /> Approve
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setRevokeTarget(aw);
                          setRevokeReason('');
                        }}
                        className="h-10 px-4 rounded-xl border-rose-300 text-rose-700 hover:bg-rose-50 font-black text-xs uppercase"
                      >
                        <XCircle className="w-4 h-4 mr-1.5" /> Reject / Revoke
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: FULL AWARD HISTORY & REVOCATION */}
        <TabsContent value="history">
          <Card className="rounded-3xl border border-slate-200 bg-white shadow-sm">
            <CardHeader className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4">
              <div>
                <CardTitle className="text-lg font-black uppercase text-slate-900">
                  Complete Award History &amp; Revocation Control
                </CardTitle>
                <CardDescription className="text-xs font-semibold">
                  Historical awards are permanently preserved. Revoking an award requires a mandatory reason and writes an immutable audit log.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-60">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Filter by agent, medal..."
                    className="pl-9 h-10 rounded-xl bg-slate-50 border-slate-200 text-xs font-semibold"
                  />
                </div>
                {(['ALL', 'Active', 'Pending Review', 'Revoked'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setHistoryStatusFilter(st)}
                    className={cn(
                      'px-3 py-2 rounded-xl text-[11px] font-black uppercase transition-colors cursor-pointer',
                      historyStatusFilter === st
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    )}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead>
                  <tr className="border-y border-slate-200 bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-600">
                    <th className="py-3 px-4">Award</th>
                    <th className="py-3 px-4">Agent</th>
                    <th className="py-3 px-4">Period &amp; Date</th>
                    <th className="py-3 px-4">Verified Metrics</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Admin Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredHistory.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-500 font-bold">
                        No awards found for the selected filters.
                      </td>
                    </tr>
                  ) : (
                    filteredHistory.map((aw) => {
                      const ms = parseAwardDateMs(aw.awardedAt);
                      const dateStr = ms
                        ? new Date(ms).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })
                        : 'Recent';

                      return (
                        <tr key={aw.id} className="hover:bg-slate-50/80">
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <div className={cn(aw.status === 'Revoked' && 'opacity-45 grayscale')}>
                                <MedalGraphic
                                  graphicKey={aw.graphicKey}
                                  stylePreset={liveConfig.graphicStyle}
                                  size="xs"
                                />
                              </div>
                              <div>
                                <p className="font-black text-slate-900">{aw.title}</p>
                                <p className="text-[10px] font-bold uppercase text-slate-500">
                                  {aw.awardKind === 'performance_medal'
                                    ? 'Performance Medal'
                                    : 'Special Achievement'}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-black text-slate-900">{aw.candidateName}</p>
                            <p className="text-[11px] font-mono text-slate-500">{aw.candidateId}</p>
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-black text-slate-800">{aw.periodLabel}</p>
                            <p className="text-[11px] font-semibold text-slate-500">{dateStr}</p>
                          </td>
                          <td className="py-3.5 px-4 tabular-nums">
                            <p className="font-black text-slate-900">Score {aw.scoreAtAward}/100</p>
                            <p className="text-[11px] font-semibold text-slate-500">
                              {aw.verifiedVendorsAtAward} Verified · {aw.verificationRateAtAward}%
                            </p>
                          </td>
                          <td className="py-3.5 px-4">
                            {aw.status === 'Active' ? (
                              <Badge className="bg-emerald-100 text-emerald-800 border-none text-[10px] font-black uppercase">
                                Active
                              </Badge>
                            ) : aw.status === 'Pending Review' ? (
                              <Badge className="bg-sky-100 text-sky-800 border-none text-[10px] font-black uppercase">
                                Pending Review
                              </Badge>
                            ) : (
                              <div>
                                <Badge className="bg-rose-100 text-rose-800 border-none text-[10px] font-black uppercase">
                                  Revoked
                                </Badge>
                                {aw.revokedReason && (
                                  <p className="text-[10px] font-bold text-rose-700 mt-1 max-w-[200px] truncate" title={aw.revokedReason}>
                                    {aw.revokedReason}
                                  </p>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            {aw.status !== 'Revoked' ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setRevokeTarget(aw);
                                  setRevokeReason('');
                                }}
                                className="h-8 px-3 rounded-xl border-rose-300 text-rose-700 hover:bg-rose-50 font-black text-[11px] uppercase"
                              >
                                Revoke
                              </Button>
                            ) : (
                              <span className="text-[11px] font-bold text-slate-400">
                                Audited
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 5: CONFIGURE PERFORMANCE THRESHOLDS, GRAPHICS & ACHIEVEMENT CRITERIA */}
        <TabsContent value="config" className="space-y-6">
          {/* Global Medal Graphic Style Selector */}
          <Card className="rounded-3xl border border-slate-200 bg-white shadow-sm">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <CardTitle className="text-lg font-black uppercase text-slate-900 flex items-center gap-2">
                  <Palette className="w-5 h-5 text-indigo-600" /> Medal Graphics Theme
                </CardTitle>
                <CardDescription className="text-xs font-semibold">
                  Select the 3D metallic visual finish used across Worker Trophy Rooms and congratulatory popups.
                </CardDescription>
              </div>
              <Button
                type="button"
                disabled={savingConfig}
                onClick={handleSaveConfig}
                className="h-11 px-6 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase tracking-wider shadow-md"
              >
                {savingConfig ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving...
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4 mr-2" /> Save All Award Settings
                  </>
                )}
              </Button>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(
                [
                  {
                    key: 'classic_3d',
                    name: 'Classic 3D Metallic',
                    desc: 'Beveled gold, silver, bronze & platinum finishes with silk ribbons.',
                  },
                  {
                    key: 'royal_crest',
                    name: 'Royal Crest Ring',
                    desc: 'Ceremonial engraved halo ring with deeper royal ribbons.',
                  },
                  {
                    key: 'crystal_prism',
                    name: 'Crystal Prism Sheen',
                    desc: 'Cool high-gloss crystal highlights for Platinum and Diamond awards.',
                  },
                ] as { key: GraphicStylePreset; name: string; desc: string }[]
              ).map((preset) => {
                const active = draftConfig.graphicStyle === preset.key;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() =>
                      setDraftConfig((prev) => ({ ...prev, graphicStyle: preset.key }))
                    }
                    className={cn(
                      'rounded-2xl border-2 p-4 text-left flex items-center gap-4 transition-all cursor-pointer',
                      active
                        ? 'border-indigo-600 bg-indigo-50/70 shadow-sm'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    )}
                  >
                    <MedalGraphic
                      graphicKey="platinum_star"
                      stylePreset={preset.key}
                      size="sm"
                    />
                    <div>
                      <p className="text-sm font-black text-slate-900">{preset.name}</p>
                      <p className="text-xs font-medium text-slate-600 mt-0.5">{preset.desc}</p>
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          {/* 6 Performance Medal Thresholds & Names */}
          <Card className="rounded-3xl border border-slate-200 bg-white shadow-sm">
            <CardHeader>
              <CardTitle className="text-lg font-black uppercase text-slate-900">
                Performance Medal Levels &amp; Score Ranges
              </CardTitle>
              <CardDescription className="text-xs font-semibold">
                Customize medal names, score thresholds (0–100), star levels, and graphic icons.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {draftConfig.medalTiers.map((tier, idx) => (
                <div
                  key={tier.key}
                  className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
                >
                  <div className="md:col-span-1 flex justify-center">
                    <MedalGraphic
                      graphicKey={tier.graphicKey}
                      stylePreset={draftConfig.graphicStyle}
                      size="xs"
                    />
                  </div>
                  <div className="md:col-span-3 space-y-1">
                    <Label className="text-[10px] font-black uppercase text-slate-500">
                      Medal Name
                    </Label>
                    <Input
                      value={tier.name}
                      onChange={(e) => {
                        const next = [...draftConfig.medalTiers];
                        next[idx] = { ...tier, name: e.target.value };
                        setDraftConfig((prev) => ({ ...prev, medalTiers: next }));
                      }}
                      className="h-9 rounded-xl bg-white text-xs font-bold"
                    />
                  </div>
                  <div className="md:col-span-2 space-y-1">
                    <Label className="text-[10px] font-black uppercase text-slate-500">
                      Min Score
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={tier.minScore}
                      onChange={(e) => {
                        const next = [...draftConfig.medalTiers];
                        next[idx] = { ...tier, minScore: Number(e.target.value) };
                        setDraftConfig((prev) => ({ ...prev, medalTiers: next }));
                      }}
                      className="h-9 rounded-xl bg-white text-xs font-black tabular-nums"
                    />
                  </div>
                  <div className="md:col-span-2 space-y-1">
                    <Label className="text-[10px] font-black uppercase text-slate-500">
                      Max Score
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={tier.maxScore}
                      onChange={(e) => {
                        const next = [...draftConfig.medalTiers];
                        next[idx] = { ...tier, maxScore: Number(e.target.value) };
                        setDraftConfig((prev) => ({ ...prev, medalTiers: next }));
                      }}
                      className="h-9 rounded-xl bg-white text-xs font-black tabular-nums"
                    />
                  </div>
                  <div className="md:col-span-1 space-y-1">
                    <Label className="text-[10px] font-black uppercase text-slate-500">
                      Stars
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      max={5}
                      value={tier.starLevel}
                      onChange={(e) => {
                        const next = [...draftConfig.medalTiers];
                        next[idx] = {
                          ...tier,
                          starLevel: Math.max(0, Math.min(5, Number(e.target.value))),
                        };
                        setDraftConfig((prev) => ({ ...prev, medalTiers: next }));
                      }}
                      className="h-9 rounded-xl bg-white text-xs font-black tabular-nums"
                    />
                  </div>
                  <div className="md:col-span-3 space-y-1">
                    <Label className="text-[10px] font-black uppercase text-slate-500">
                      Medal Graphic
                    </Label>
                    <select
                      value={tier.graphicKey}
                      onChange={(e) => {
                        const next = [...draftConfig.medalTiers];
                        next[idx] = {
                          ...tier,
                          graphicKey: e.target.value as MedalGraphicKey,
                        };
                        setDraftConfig((prev) => ({ ...prev, medalTiers: next }));
                      }}
                      className="w-full h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-900"
                    >
                      {GRAPHIC_KEY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* 14 Special Achievement Criteria */}
          <Card className="rounded-3xl border border-slate-200 bg-white shadow-sm">
            <CardHeader>
              <CardTitle className="text-lg font-black uppercase text-slate-900">
                Special Achievement Criteria (14 Verified Awards)
              </CardTitle>
              <CardDescription className="text-xs font-semibold">
                Adjust verified vendor minimums, verification rates, manual review requirements, and graphics.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {draftConfig.specialAchievements.map((ach, idx) => (
                <div
                  key={ach.key}
                  className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center"
                >
                  <div className="lg:col-span-4 flex items-center gap-3">
                    <MedalGraphic
                      graphicKey={ach.graphicKey}
                      stylePreset={draftConfig.graphicStyle}
                      size="xs"
                    />
                    <div className="min-w-0 flex-1">
                      <Input
                        value={ach.title}
                        onChange={(e) => {
                          const next = [...draftConfig.specialAchievements];
                          next[idx] = { ...ach, title: e.target.value };
                          setDraftConfig((prev) => ({ ...prev, specialAchievements: next }));
                        }}
                        className="h-9 rounded-xl bg-white text-xs font-black"
                      />
                      <p className="text-[10px] font-bold uppercase text-slate-500 mt-1">
                        Period: {ach.periodType} · Category: {ach.category}
                      </p>
                    </div>
                  </div>

                  <div className="lg:col-span-2 space-y-1">
                    <Label className="text-[10px] font-black uppercase text-slate-500">
                      Min Verified Vendors
                    </Label>
                    <Input
                      type="number"
                      min={1}
                      value={ach.minVerifiedVendors}
                      onChange={(e) => {
                        const next = [...draftConfig.specialAchievements];
                        next[idx] = {
                          ...ach,
                          minVerifiedVendors: Math.max(1, Number(e.target.value)),
                        };
                        setDraftConfig((prev) => ({ ...prev, specialAchievements: next }));
                      }}
                      className="h-9 rounded-xl bg-white text-xs font-black tabular-nums"
                    />
                  </div>

                  <div className="lg:col-span-2 space-y-1">
                    <Label className="text-[10px] font-black uppercase text-slate-500">
                      Min Rate (%) / Score
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={ach.minVerificationRate ?? ach.minScore ?? 0}
                      onChange={(e) => {
                        const val = Math.max(0, Math.min(100, Number(e.target.value)));
                        const next = [...draftConfig.specialAchievements];
                        if (ach.minVerificationRate !== undefined) {
                          next[idx] = { ...ach, minVerificationRate: val };
                        } else {
                          next[idx] = { ...ach, minScore: val };
                        }
                        setDraftConfig((prev) => ({ ...prev, specialAchievements: next }));
                      }}
                      className="h-9 rounded-xl bg-white text-xs font-black tabular-nums"
                    />
                  </div>

                  <div className="lg:col-span-2 flex items-center justify-between lg:justify-start gap-2">
                    <Switch
                      checked={ach.requiresAdminApproval}
                      onCheckedChange={(checked) => {
                        const next = [...draftConfig.specialAchievements];
                        next[idx] = { ...ach, requiresAdminApproval: checked };
                        setDraftConfig((prev) => ({ ...prev, specialAchievements: next }));
                      }}
                    />
                    <span className="text-[11px] font-bold text-slate-700">Manual Review</span>
                  </div>

                  <div className="lg:col-span-2 flex items-center justify-between lg:justify-end gap-2">
                    <span className="text-[11px] font-bold text-slate-700">Enabled</span>
                    <Switch
                      checked={ach.enabled}
                      onCheckedChange={(checked) => {
                        const next = [...draftConfig.specialAchievements];
                        next[idx] = { ...ach, enabled: checked };
                        setDraftConfig((prev) => ({ ...prev, specialAchievements: next }));
                      }}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Strict Wallet Isolation Notice & Separate Optional Reward Toggle */}
          <Card className="rounded-3xl border border-emerald-200 bg-emerald-50/40 shadow-sm">
            <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-black text-emerald-950 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Separate Optional Medal Monetary Reward (Decoupled from Wallet Commission)
                </p>
                <p className="text-xs font-semibold text-emerald-900/80">
                  Medal awards never auto-pay wallet commission money. Keep this OFF unless Admin separately plans manual payout bonuses.
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <Switch
                  checked={draftConfig.separateRewardEnabled}
                  onCheckedChange={(checked) =>
                    setDraftConfig((prev) => ({ ...prev, separateRewardEnabled: checked }))
                  }
                />
                <span className="text-xs font-black uppercase text-emerald-950">
                  {draftConfig.separateRewardEnabled ? 'Enabled (Separate)' : 'Disabled (Default)'}
                </span>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 6: IMMUTABLE AUDIT LOG */}
        <TabsContent value="audit">
          <Card className="rounded-3xl border border-slate-200 bg-white shadow-sm">
            <CardHeader>
              <CardTitle className="text-lg font-black uppercase text-slate-900">
                Immutable Award &amp; Revocation Audit Log
              </CardTitle>
              <CardDescription className="text-xs font-semibold">
                Every award issuance, manual approval, revocation (with mandatory reason), and configuration change is permanently logged.
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100">
              {auditLogs.length === 0 ? (
                <p className="py-10 text-center text-xs font-bold text-slate-500">
                  No audit events recorded yet.
                </p>
              ) : (
                auditLogs.map((log, i) => {
                  const ms = parseAwardDateMs(log.createdAt);
                  const ts = ms
                    ? new Date(ms).toLocaleString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : 'Recent';

                  return (
                    <div
                      key={log.id || i}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            className={cn(
                              'border-none text-[10px] font-black uppercase',
                              log.action === 'REVOKED' || log.action === 'REJECTED'
                                ? 'bg-rose-100 text-rose-800'
                                : log.action === 'APPROVED' || log.action === 'GRANTED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-indigo-100 text-indigo-800'
                            )}
                          >
                            {log.action}
                          </Badge>
                          {log.awardTitle && (
                            <span className="text-xs font-black text-slate-900">
                              {log.awardTitle}
                            </span>
                          )}
                          {log.candidateName && (
                            <span className="text-xs font-bold text-indigo-700">
                              → {log.candidateName}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-slate-700">{log.reason}</p>
                        {log.details && (
                          <p className="text-[11px] font-medium text-slate-500">{log.details}</p>
                        )}
                      </div>
                      <div className="text-left sm:text-right shrink-0">
                        <p className="text-[11px] font-bold text-slate-700">{log.actorEmail}</p>
                        <p className="text-[10px] font-semibold text-slate-500">{ts}</p>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Mandatory-Reason Revocation Dialog */}
      <Dialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setRevokeTarget(null);
            setRevokeReason('');
          }
        }}
      >
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black uppercase text-rose-700 flex items-center gap-2">
              <ShieldAlert className="w-5 h-5" /> Revoke Agent Award
            </DialogTitle>
            <DialogDescription className="text-xs font-semibold text-slate-600">
              Revoking preserves the historical record as &quot;Revoked&quot; and creates an immutable audit log entry. A mandatory reason is required.
            </DialogDescription>
          </DialogHeader>

          {revokeTarget && (
            <div className="space-y-4 py-2">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1">
                <p className="font-black text-slate-900">{revokeTarget.title}</p>
                <p className="font-semibold text-slate-600">
                  Agent: {revokeTarget.candidateName} ({revokeTarget.candidateId})
                </p>
                <p className="font-semibold text-slate-500">
                  Period: {revokeTarget.periodLabel} · Score at award: {revokeTarget.scoreAtAward}/100
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="revoke-reason" className="text-xs font-black uppercase text-slate-700">
                  Mandatory Revocation Reason *
                </Label>
                <textarea
                  id="revoke-reason"
                  rows={3}
                  value={revokeReason}
                  onChange={(e) => setRevokeReason(e.target.value)}
                  placeholder="Explain why this medal/award is being revoked (e.g., duplicate vendor verification discovered during audit)..."
                  className="w-full rounded-xl border-2 border-slate-200 focus:border-rose-500 focus:outline-none p-3 text-xs font-semibold text-slate-900"
                />
                <p className="text-[11px] font-semibold text-slate-500">
                  Minimum 5 characters. Visible in the immutable Admin Audit Log.
                </p>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setRevokeTarget(null);
                setRevokeReason('');
              }}
              className="rounded-xl font-bold text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={revoking || revokeReason.trim().length < 5}
              onClick={handleConfirmRevoke}
              className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs uppercase"
            >
              {revoking ? (
                <>
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Revoking...
                </>
              ) : (
                'Confirm Revoke & Log'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
