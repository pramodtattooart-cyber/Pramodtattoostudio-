'use client';

import { useState, useMemo } from 'react';
import { useFirestore, useCollection, useUser } from '@/firebase';
import { collection, doc, updateDoc, deleteDoc, query, limit } from 'firebase/firestore';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Users,
  Search,
  ShieldCheck,
  MoreHorizontal,
  CheckCircle2,
  XCircle,
  Clock,
  Download,
  Smartphone,
  Mail,
  Copy,
  Ban,
  UserCheck,
  Sliders,
  Gift,
  Loader2,
  ExternalLink,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import Link from 'next/link';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { evaluateAndSyncReferralEligibility } from '@/lib/referral-system';
import { isAdminEmail, isAdminRole } from '@/lib/rbac';

type AuthFilter = 'all' | 'google' | 'mobile' | 'email';
type StatusFilter = 'all' | 'active' | 'suspended' | 'verified' | 'pending';

interface AgentPermissions {
  canRefer: boolean;
  canWithdraw: boolean;
  canAddVendors: boolean;
}

function getAuthMethodMeta(agent: any): { label: string; category: 'google' | 'mobile' | 'email'; color: string } {
  const providers: string[] = Array.isArray(agent.authProviders) ? agent.authProviders : [];
  const raw = String(agent.authProvider || '').toLowerCase();
  const hasGoogle = providers.includes('google.com') || raw.includes('google');
  const hasPhone = providers.includes('phone') || raw.includes('phone') || Boolean(agent.phoneVerified);

  if (hasGoogle && hasPhone) {
    return { label: 'Google + Mobile OTP', category: 'google', color: 'bg-sky-100 text-sky-800 border-sky-200' };
  }
  if (hasGoogle) {
    return { label: 'Google OAuth', category: 'google', color: 'bg-blue-100 text-blue-800 border-blue-200' };
  }
  if (hasPhone) {
    return { label: 'Mobile OTP', category: 'mobile', color: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
  }
  return { label: 'Email & Password', category: 'email', color: 'bg-slate-100 text-slate-700 border-slate-200' };
}

function formatDate(val: any): string {
  if (!val) return '—';
  const ms = typeof val?.toMillis === 'function' ? val.toMillis() : Date.parse(String(val));
  if (!Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getInitials(name?: string, email?: string): string {
  const src = (name || email || 'AG').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

export default function UserManagementPage() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const candidatesRef = useMemo(
    () => (db && user ? query(collection(db, 'candidates'), limit(250)) : null),
    [db, user]
  );
  const referralsRef = useMemo(
    () => (db && user ? query(collection(db, 'candidate_referrals'), limit(250)) : null),
    [db, user]
  );
  const commissionsRef = useMemo(
    () => (db && user ? query(collection(db, 'referral_commissions'), limit(250)) : null),
    [db, user]
  );

  const { data: rawCandidates, loading } = useCollection<any>(candidatesRef);
  const { data: allReferrals } = useCollection<any>(referralsRef);
  const { data: allCommissions } = useCollection<any>(commissionsRef);

  const [searchTerm, setSearchTerm] = useState('');
  const [authFilter, setAuthFilter] = useState<AuthFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Permissions Modal
  const [permTarget, setPermTarget] = useState<any | null>(null);
  const [permState, setPermState] = useState<AgentPermissions>({
    canRefer: true,
    canWithdraw: true,
    canAddVendors: true,
  });
  const [savingPerms, setSavingPerms] = useState(false);

  // Agent Referral Records Modal
  const [referralModalAgent, setReferralModalAgent] = useState<any | null>(null);

  // Delete single / bulk non-admin records
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [deletingOne, setDeletingOne] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkConfirmText, setBulkConfirmText] = useState('');
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const isProtectedAdminRecord = (agent: any) => {
    const docId = agent?.id || agent?.uid || '';
    if (!docId) return true;
    if (user?.uid && docId === user.uid) return true;
    if (isAdminEmail(agent?.email)) return true;
    if (isAdminRole(agent?.role)) return true;
    return false;
  };

  const deleteAgentFirestoreRecords = async (agent: any) => {
    if (!db) return;
    const uid = String(agent?.id || agent?.uid || '').trim();
    if (!uid) return;
    // Delete primary candidate profile (throws if rule denies)
    await deleteDoc(doc(db, 'candidates', uid));

    // Best-effort cleanup of linked referral lookup & tracking docs
    const codes = Array.from(
      new Set(
        [
          String(agent?.referralId || '').trim().toUpperCase(),
          String(agent?.candidateId || '').trim().toUpperCase(),
          uid,
          uid.toUpperCase(),
        ].filter((c) => c.length >= 3)
      )
    );
    await Promise.all([
      deleteDoc(doc(db, 'workers', uid)).catch(() => {}),
      deleteDoc(doc(db, 'training_progress', uid)).catch(() => {}),
      deleteDoc(doc(db, 'candidate_referrals', uid)).catch(() => {}),
      deleteDoc(doc(db, 'referral_commissions', uid)).catch(() => {}),
      ...codes.map((code) => deleteDoc(doc(db, 'referral_codes', code)).catch(() => {})),
    ]);
  };

  const handleConfirmDeleteOne = async () => {
    if (!db || !deleteTarget || isProtectedAdminRecord(deleteTarget)) return;
    const targetName = deleteTarget.name || deleteTarget.email || deleteTarget.id;
    setDeletingOne(true);
    try {
      await deleteAgentFirestoreRecords(deleteTarget);
      toast({
        title: 'Account Record Removed',
        description: `${targetName} का रिकॉर्ड Admin Panel से हटा दिया गया है।`,
      });
      setDeleteTarget(null);
    } catch (err) {
      console.error('Error deleting agent record:', err);
      toast({
        title: 'Delete Failed',
        description: 'रिकॉर्ड हटाया नहीं जा सका। कृपया सुनिश्चित करें कि आप Admin अकाउंट से लॉगिन हैं।',
        variant: 'destructive',
      });
    } finally {
      setDeletingOne(false);
    }
  };

  const handleConfirmBulkDelete = async () => {
    if (!db || bulkConfirmText.trim().toUpperCase() !== 'DELETE') return;
    const removable = agents.filter((a) => !isProtectedAdminRecord(a));
    if (removable.length === 0) {
      setBulkDeleteOpen(false);
      return;
    }
    setBulkDeleting(true);
    let removedCount = 0;
    try {
      for (const rec of removable) {
        try {
          await deleteAgentFirestoreRecords(rec);
          removedCount += 1;
        } catch (err) {
          console.warn('Skipped deleting record:', rec?.id, err);
        }
      }
      toast({
        title: `${removedCount} Old Records Removed`,
        description: 'सभी पुराने नॉन-एडमिन रिकॉर्ड Admin Panel से हटा दिए गए हैं। (Admin अकाउंट सुरक्षित है।)',
      });
      setBulkDeleteOpen(false);
      setBulkConfirmText('');
    } finally {
      setBulkDeleting(false);
    }
  };

  const referralSummaryByUid = useMemo(() => {
    const map = new Map<string, { count: number; earned: number; records: any[] }>();
    for (const refDoc of allReferrals || []) {
      const uid = String(refDoc.referrerUid || '');
      if (!uid) continue;
      const entry = map.get(uid) || { count: 0, earned: 0, records: [] };
      entry.count += 1;
      entry.records.push(refDoc);
      map.set(uid, entry);
    }
    for (const comm of allCommissions || []) {
      const uid = String(comm.referrerUid || '');
      if (!uid) continue;
      if (['Approved', 'Paid'].includes(String(comm.status || ''))) {
        const entry = map.get(uid) || { count: 0, earned: 0, records: [] };
        entry.earned += Number(comm.amount || 0);
        map.set(uid, entry);
      }
    }
    return map;
  }, [allReferrals, allCommissions]);

  const agents = useMemo(() => {
    return [...(rawCandidates || [])].sort((a, b) => {
      const msA = Date.parse(String(a.createdAt || '')) || 0;
      const msB = Date.parse(String(b.createdAt || '')) || 0;
      return msB - msA;
    });
  }, [rawCandidates]);

  const removableAgentsCount = useMemo(
    () => agents.filter((a) => !isProtectedAdminRecord(a)).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [agents, user?.uid]
  );

  const stats = useMemo(() => {
    let google = 0;
    let mobile = 0;
    let verified = 0;
    let active = 0;
    let suspended = 0;
    for (const a of agents) {
      const meta = getAuthMethodMeta(a);
      if (meta.category === 'google') google += 1;
      if (meta.category === 'mobile' || Boolean(a.phoneVerified)) mobile += 1;
      if (a.kycStatus === 'Verified') verified += 1;
      if (String(a.status || 'ACTIVE').toUpperCase() === 'SUSPENDED') suspended += 1;
      else active += 1;
    }
    return { total: agents.length, google, mobile, verified, active, suspended };
  }, [agents]);

  const filteredCandidates = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return agents.filter((c) => {
      const meta = getAuthMethodMeta(c);
      const isSuspended = String(c.status || 'ACTIVE').toUpperCase() === 'SUSPENDED';

      if (authFilter === 'google' && meta.category !== 'google') return false;
      if (authFilter === 'mobile' && meta.category !== 'mobile' && !c.phoneVerified) return false;
      if (authFilter === 'email' && meta.category !== 'email') return false;

      if (statusFilter === 'active' && isSuspended) return false;
      if (statusFilter === 'suspended' && !isSuspended) return false;
      if (statusFilter === 'verified' && c.kycStatus !== 'Verified') return false;
      if (statusFilter === 'pending' && c.kycStatus === 'Verified') return false;

      if (!q) return true;
      return (
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.email || '').toLowerCase().includes(q) ||
        String(c.phone || '').toLowerCase().includes(q) ||
        String(c.candidateId || '').toLowerCase().includes(q) ||
        String(c.referralId || '').toLowerCase().includes(q)
      );
    });
  }, [agents, searchTerm, authFilter, statusFilter]);

  const handleCopy = (val: string, label: string) => {
    if (!val) return;
    navigator.clipboard.writeText(val);
    toast({ title: `${label} Copied`, description: val });
  };

  const handleKycStatus = async (docId: string, status: 'Verified' | 'Pending' | 'Rejected') => {
    if (!db || !docId) return;
    setBusyId(docId);
    try {
      await updateDoc(doc(db, 'candidates', docId), {
        kycStatus: status,
        updatedAt: new Date().toISOString(),
      });
      if (status === 'Verified') {
        await evaluateAndSyncReferralEligibility(db, docId, {
          profileVerified: true,
        }).catch(() => {});
      }
      toast({
        title: 'Agent Profile Updated',
        description: `KYC Verification status set to ${status}.`,
      });
    } catch (err) {
      console.error('Error updating agent KYC:', err);
      toast({ title: 'Update Failed', description: 'Could not update KYC status.', variant: 'destructive' });
    } finally {
      setBusyId(null);
    }
  };

  const handleAccountStatus = async (docId: string, nextStatus: 'ACTIVE' | 'SUSPENDED') => {
    if (!db || !docId) return;
    setBusyId(docId);
    try {
      await updateDoc(doc(db, 'candidates', docId), {
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      });
      toast({
        title: nextStatus === 'ACTIVE' ? 'Agent Activated' : 'Agent Suspended',
        description:
          nextStatus === 'ACTIVE'
            ? 'Agent account is now active.'
            : 'Agent account has been suspended.',
      });
    } catch (err) {
      console.error('Error toggling agent status:', err);
      toast({ title: 'Action Failed', description: 'Could not change account status.', variant: 'destructive' });
    } finally {
      setBusyId(null);
    }
  };

  const openPermissionsModal = (agent: any) => {
    setPermTarget(agent);
    setPermState({
      canRefer: agent.permissions?.canRefer !== false,
      canWithdraw: agent.permissions?.canWithdraw !== false,
      canAddVendors: agent.permissions?.canAddVendors !== false,
    });
  };

  const handleSavePermissions = async () => {
    if (!db || !permTarget) return;
    const docId = permTarget.id || permTarget.uid;
    if (!docId) return;
    setSavingPerms(true);
    try {
      await updateDoc(doc(db, 'candidates', docId), {
        permissions: permState,
        updatedAt: new Date().toISOString(),
      });
      toast({
        title: 'Permissions Updated',
        description: `Updated permissions for ${permTarget.name || permTarget.email || docId}.`,
      });
      setPermTarget(null);
    } catch (err) {
      console.error('Permission save error:', err);
      toast({ title: 'Save Failed', description: 'Could not save permissions.', variant: 'destructive' });
    } finally {
      setSavingPerms(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Agent Name',
      'Agent ID',
      'Refer ID',
      'Email',
      'Email Verified',
      'Mobile',
      'Mobile Verified',
      'Auth Method',
      'Account Status',
      'KYC Status',
      'Total Referrals',
      'Wallet Balance',
      'Registered At',
    ];
    const rows = filteredCandidates.map((c) => {
      const uid = c.id || c.uid || '';
      const refStats = referralSummaryByUid.get(uid);
      const authMeta = getAuthMethodMeta(c);
      return [
        c.name || '',
        c.candidateId || '',
        c.referralId || '',
        c.email || '',
        c.emailVerified ? 'Yes' : 'No',
        c.phone || '',
        c.phoneVerified ? 'Yes' : 'No',
        authMeta.label,
        c.status || 'ACTIVE',
        c.kycStatus || 'Not Started',
        String(refStats?.count || 0),
        String(c.walletBalance || 0),
        formatDate(c.createdAt),
      ].map((v) => `"${String(v).replace(/"/g, '""')}"`);
    });
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jobconnect-agents-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const modalAgentUid = referralModalAgent?.id || referralModalAgent?.uid || '';
  const modalAgentReferrals = modalAgentUid ? referralSummaryByUid.get(modalAgentUid)?.records || [] : [];

  return (
    <div className="space-y-6 pb-12">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black text-slate-900 tracking-tight uppercase">
            Agent Directory &amp; Control
          </h2>
          <p className="text-slate-600 font-semibold text-sm">
            View all Google &amp; Mobile OTP registered agents, permanent Agent IDs &amp; Refer IDs, verify profiles, activate/suspend accounts, and manage permissions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {removableAgentsCount > 0 && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setBulkConfirmText('');
                setBulkDeleteOpen(true);
              }}
              className="h-11 px-4 rounded-2xl font-black uppercase text-[11px] tracking-wider border-2 border-rose-200 text-rose-700 hover:bg-rose-50"
            >
              <Trash2 className="mr-2 h-4 w-4" /> Clear Old Records ({removableAgentsCount})
            </Button>
          )}
          <Button
            asChild
            variant="outline"
            className="h-11 px-4 rounded-2xl font-black uppercase text-[11px] tracking-wider border-2 border-indigo-200 text-indigo-800"
          >
            <Link href="/admin/commission-referrals">
              <Gift className="mr-2 h-4 w-4" /> Referral Commissions
            </Link>
          </Button>
          <Button
            type="button"
            onClick={handleExportCsv}
            className="h-11 px-5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 shadow-lg font-black uppercase text-[11px] tracking-wider text-white"
          >
            <Download className="mr-2 h-4 w-4" /> Export CSV
          </Button>
        </div>
      </header>

      {/* LIVE STATS STRIP */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Card className="rounded-2xl border-2 border-slate-200 bg-white p-4">
          <p className="text-[11px] font-bold text-slate-500">Total Agents</p>
          <p className="text-2xl font-black text-slate-900 mt-0.5 tabular-nums">{stats.total}</p>
        </Card>
        <Card className="rounded-2xl border-2 border-blue-200 bg-blue-50/50 p-4">
          <p className="text-[11px] font-bold text-blue-700">Google Signups</p>
          <p className="text-2xl font-black text-blue-900 mt-0.5 tabular-nums">{stats.google}</p>
        </Card>
        <Card className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/50 p-4">
          <p className="text-[11px] font-bold text-emerald-700">Mobile Verified</p>
          <p className="text-2xl font-black text-emerald-900 mt-0.5 tabular-nums">{stats.mobile}</p>
        </Card>
        <Card className="rounded-2xl border-2 border-indigo-200 bg-indigo-50/50 p-4">
          <p className="text-[11px] font-bold text-indigo-700">KYC Verified</p>
          <p className="text-2xl font-black text-indigo-900 mt-0.5 tabular-nums">{stats.verified}</p>
        </Card>
        <Card className="rounded-2xl border-2 border-teal-200 bg-teal-50/50 p-4">
          <p className="text-[11px] font-bold text-teal-700">Active</p>
          <p className="text-2xl font-black text-teal-900 mt-0.5 tabular-nums">{stats.active}</p>
        </Card>
        <Card className="rounded-2xl border-2 border-rose-200 bg-rose-50/50 p-4">
          <p className="text-[11px] font-bold text-rose-700">Suspended</p>
          <p className="text-2xl font-black text-rose-900 mt-0.5 tabular-nums">{stats.suspended}</p>
        </Card>
      </div>

      {/* SEARCH, FILTERS & AGENT DIRECTORY TABLE */}
      <Card className="border-2 border-slate-200 shadow-sm rounded-[32px] overflow-hidden bg-white">
        <CardHeader className="p-6 border-b border-slate-100 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="relative flex-1 max-w-lg">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search Name, Mobile, Email, Agent ID (DG-AGT-...), or Refer ID (DG-REF-...)..."
                className="h-12 pl-11 bg-slate-50 border-2 border-slate-200 rounded-2xl font-bold text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', label: 'All Auth' },
                  { id: 'google', label: 'Google' },
                  { id: 'mobile', label: 'Mobile OTP' },
                  { id: 'email', label: 'Email' },
                ] as const
              ).map((item) => (
                <button
                  key={`auth-filter-${item.id}`}
                  type="button"
                  onClick={() => setAuthFilter(item.id)}
                  className={cn(
                    'px-3 py-1.5 rounded-xl text-xs font-black border-2 transition-all cursor-pointer',
                    authFilter === item.id
                      ? 'bg-indigo-600 text-white border-indigo-700'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300'
                  )}
                >
                  {item.label}
                </button>
              ))}
              <span className="h-5 w-px bg-slate-200 mx-1 hidden sm:inline-block" />
              {(
                [
                  { id: 'all', label: 'All Status' },
                  { id: 'active', label: 'Active' },
                  { id: 'suspended', label: 'Suspended' },
                  { id: 'verified', label: 'KYC Verified' },
                ] as const
              ).map((item) => (
                <button
                  key={`status-filter-${item.id}`}
                  type="button"
                  onClick={() => setStatusFilter(item.id)}
                  className={cn(
                    'px-3 py-1.5 rounded-xl text-xs font-black border-2 transition-all cursor-pointer',
                    statusFilter === item.id
                      ? 'bg-emerald-600 text-white border-emerald-700'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-300'
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader className="bg-slate-50">
              <TableRow className="border-slate-200 hover:bg-transparent">
                <TableHead className="px-6 font-black uppercase text-[10px] tracking-widest py-4">
                  Agent &amp; Contact
                </TableHead>
                <TableHead className="font-black uppercase text-[10px] tracking-widest">
                  Auth Method
                </TableHead>
                <TableHead className="font-black uppercase text-[10px] tracking-widest">
                  Agent ID &amp; Refer ID
                </TableHead>
                <TableHead className="font-black uppercase text-[10px] tracking-widest">
                  Status &amp; KYC
                </TableHead>
                <TableHead className="font-black uppercase text-[10px] tracking-widest text-center">
                  Referrals &amp; Wallet
                </TableHead>
                <TableHead className="font-black uppercase text-[10px] tracking-widest text-right pr-6">
                  Admin Control
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-16 text-slate-500 font-black uppercase text-xs">
                    <Loader2 className="h-6 w-6 animate-spin inline mr-2 text-indigo-600" /> Loading Agents...
                  </TableCell>
                </TableRow>
              ) : filteredCandidates.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-16 text-slate-500 font-bold text-sm">
                    <Users className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                    No matching agents found.
                  </TableCell>
                </TableRow>
              ) : (
                filteredCandidates.map((candidate, idx) => {
                  const docId = candidate.id || candidate.uid || `agent-${idx}`;
                  const authMeta = getAuthMethodMeta(candidate);
                  const isSuspended = String(candidate.status || 'ACTIVE').toUpperCase() === 'SUSPENDED';
                  const refInfo = referralSummaryByUid.get(docId) || { count: 0, earned: 0, records: [] };

                  return (
                    <TableRow
                      key={`agent-row-${docId}-${idx}`}
                      className="hover:bg-slate-50/80 transition-colors border-slate-100"
                    >
                      <TableCell className="px-6 py-4">
                        <div className="flex items-start gap-3">
                          <Avatar className="h-11 w-11 border-2 border-sky-100 shrink-0">
                            {candidate.selfieUrl ? <AvatarImage src={candidate.selfieUrl} /> : null}
                            <AvatarFallback className="bg-indigo-100 text-indigo-800 font-black text-xs">
                              {getInitials(candidate.name, candidate.email)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0 space-y-0.5">
                            <p className="font-black text-slate-900 text-sm leading-tight truncate">
                              {candidate.name || 'Unnamed Agent'}
                            </p>
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                              <Mail className="h-3 w-3 text-slate-400 shrink-0" />
                              <span className="truncate max-w-[180px]">{candidate.email || '—'}</span>
                              {candidate.emailVerified && (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                              <Smartphone className="h-3 w-3 text-slate-400 shrink-0" />
                              <span className="tabular-nums">{candidate.phone || '—'}</span>
                              {candidate.phoneVerified && (
                                <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                                  OTP ✓
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] font-bold text-slate-400">
                              Joined: {formatDate(candidate.createdAt)}
                            </p>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell>
                        <span
                          className={cn(
                            'inline-flex items-center px-2.5 py-1 rounded-lg border text-[11px] font-black whitespace-nowrap',
                            authMeta.color
                          )}
                        >
                          {authMeta.label}
                        </span>
                      </TableCell>

                      <TableCell>
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-black text-slate-400 uppercase">AGT:</span>
                            <span className="font-mono font-black text-xs text-indigo-800">
                              {candidate.candidateId || '—'}
                            </span>
                            {candidate.candidateId && (
                              <button
                                type="button"
                                onClick={() => handleCopy(candidate.candidateId, 'Agent ID')}
                                className="text-slate-400 hover:text-indigo-700 cursor-pointer"
                                aria-label="Copy Agent ID"
                              >
                                <Copy className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-black text-slate-400 uppercase">REF:</span>
                            <span className="font-mono font-black text-xs text-emerald-700">
                              {candidate.referralId || '—'}
                            </span>
                            {candidate.referralId && (
                              <button
                                type="button"
                                onClick={() => handleCopy(candidate.referralId, 'Refer ID')}
                                className="text-slate-400 hover:text-emerald-700 cursor-pointer"
                                aria-label="Copy Refer ID"
                              >
                                <Copy className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className="flex flex-col gap-1.5 items-start">
                          <Badge
                            className={cn(
                              'border-none uppercase text-[10px] font-black px-2.5 py-0.5',
                              isSuspended
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-emerald-100 text-emerald-800'
                            )}
                          >
                            {isSuspended ? 'SUSPENDED' : 'ACTIVE'}
                          </Badge>
                          <Badge
                            className={cn(
                              'border-none uppercase text-[10px] font-black px-2.5 py-0.5',
                              candidate.kycStatus === 'Verified'
                                ? 'bg-sky-100 text-sky-800'
                                : candidate.kycStatus === 'Pending'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-600'
                            )}
                          >
                            KYC: {candidate.kycStatus || 'Not Started'}
                          </Badge>
                        </div>
                      </TableCell>

                      <TableCell className="text-center">
                        <div className="space-y-1">
                          <button
                            type="button"
                            onClick={() => setReferralModalAgent(candidate)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-black text-xs cursor-pointer"
                          >
                            <Gift className="h-3.5 w-3.5" /> {refInfo.count} Referrals
                          </button>
                          <div className="font-black text-slate-900 text-sm tabular-nums">
                            ₹{Number(candidate.walletBalance || 0).toLocaleString('en-IN')}
                          </div>
                          <div className="text-[10px] font-bold text-emerald-700 tabular-nums">
                            Ref Comm: ₹{refInfo.earned.toLocaleString('en-IN')}
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="text-right pr-6">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={busyId === docId}
                              className="h-9 px-3 rounded-xl border-2 border-slate-200 hover:border-indigo-300 font-black text-xs"
                            >
                              {busyId === docId ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <>
                                  Manage <MoreHorizontal className="ml-1.5 h-4 w-4" />
                                </>
                              )}
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-60 rounded-2xl p-2 shadow-2xl">
                            <DropdownMenuLabel className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-2">
                              Agent Profile &amp; Status
                            </DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => handleKycStatus(docId, 'Verified')}
                              className="font-bold text-xs cursor-pointer rounded-xl text-emerald-700"
                            >
                              <CheckCircle2 className="mr-2 h-4 w-4" /> Verify Agent Profile (KYC)
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleKycStatus(docId, 'Pending')}
                              className="font-bold text-xs cursor-pointer rounded-xl text-amber-700"
                            >
                              <Clock className="mr-2 h-4 w-4" /> Mark KYC Pending
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {isSuspended ? (
                              <DropdownMenuItem
                                onClick={() => handleAccountStatus(docId, 'ACTIVE')}
                                className="font-bold text-xs cursor-pointer rounded-xl text-emerald-700"
                              >
                                <UserCheck className="mr-2 h-4 w-4" /> Activate Agent Account
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem
                                onClick={() => handleAccountStatus(docId, 'SUSPENDED')}
                                className="font-bold text-xs cursor-pointer rounded-xl text-rose-700"
                              >
                                <Ban className="mr-2 h-4 w-4" /> Suspend Agent Account
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => openPermissionsModal(candidate)}
                              className="font-bold text-xs cursor-pointer rounded-xl text-indigo-700"
                            >
                              <Sliders className="mr-2 h-4 w-4" /> Manage Agent Permissions
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => setReferralModalAgent(candidate)}
                              className="font-bold text-xs cursor-pointer rounded-xl text-sky-700"
                            >
                              <Gift className="mr-2 h-4 w-4" /> View Referral Records
                            </DropdownMenuItem>
                            {!isProtectedAdminRecord(candidate) && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() => setDeleteTarget(candidate)}
                                  className="font-bold text-xs cursor-pointer rounded-xl text-rose-700 focus:text-rose-800 focus:bg-rose-50"
                                >
                                  <Trash2 className="mr-2 h-4 w-4" /> Delete Record / Remove Email
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* MANAGE AGENT PERMISSIONS MODAL */}
      <Dialog open={Boolean(permTarget)} onOpenChange={(open) => !open && setPermTarget(null)}>
        <DialogContent className="rounded-3xl max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl font-black text-slate-900">Manage Agent Permissions</DialogTitle>
            <DialogDescription className="text-xs font-semibold text-slate-600">
              {permTarget?.name || permTarget?.email} ({permTarget?.candidateId || 'No ID'})
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="flex items-center justify-between rounded-2xl border-2 border-slate-100 p-4">
              <div>
                <Label className="text-sm font-black text-slate-900">Referral Program Access</Label>
                <p className="text-xs font-medium text-slate-500">Allow agent to share Refer ID &amp; earn referral commissions</p>
              </div>
              <Switch
                checked={permState.canRefer}
                onCheckedChange={(checked) => setPermState((p) => ({ ...p, canRefer: checked }))}
              />
            </div>

            <div className="flex items-center justify-between rounded-2xl border-2 border-slate-100 p-4">
              <div>
                <Label className="text-sm font-black text-slate-900">Withdrawal Requests</Label>
                <p className="text-xs font-medium text-slate-500">Allow agent to submit wallet payout withdrawal requests</p>
              </div>
              <Switch
                checked={permState.canWithdraw}
                onCheckedChange={(checked) => setPermState((p) => ({ ...p, canWithdraw: checked }))}
              />
            </div>

            <div className="flex items-center justify-between rounded-2xl border-2 border-slate-100 p-4">
              <div>
                <Label className="text-sm font-black text-slate-900">Vendor Onboarding</Label>
                <p className="text-xs font-medium text-slate-500">Allow agent to onboard and manage local vendors</p>
              </div>
              <Switch
                checked={permState.canAddVendors}
                onCheckedChange={(checked) => setPermState((p) => ({ ...p, canAddVendors: checked }))}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setPermTarget(null)} className="rounded-xl font-bold">
                Cancel
              </Button>
              <Button
                type="button"
                disabled={savingPerms}
                onClick={handleSavePermissions}
                className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black"
              >
                {savingPerms ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ShieldCheck className="h-4 w-4 mr-2" />}
                Save Permissions
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* AGENT REFERRAL RECORDS MODAL */}
      <Dialog open={Boolean(referralModalAgent)} onOpenChange={(open) => !open && setReferralModalAgent(null)}>
        <DialogContent className="rounded-3xl max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-black text-slate-900">
              Referral Records — {referralModalAgent?.name || 'Agent'}
            </DialogTitle>
            <DialogDescription className="text-xs font-semibold text-slate-600">
              Agent ID: {referralModalAgent?.candidateId || '—'} · Refer ID: {referralModalAgent?.referralId || '—'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 max-h-[60vh] overflow-y-auto">
            {modalAgentReferrals.length === 0 ? (
              <div className="text-center py-10 rounded-2xl bg-slate-50 border border-slate-200">
                <Gift className="h-8 w-8 mx-auto text-slate-300 mb-2" />
                <p className="text-sm font-bold text-slate-600">No referred candidates recorded yet for this agent.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {modalAgentReferrals.map((rec, rIdx) => (
                  <div
                    key={`ref-rec-${rec.referredUid || rec.id || 'rec'}-${rIdx}`}
                    className="rounded-2xl border-2 border-slate-100 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white"
                  >
                    <div>
                      <p className="font-black text-slate-900 text-sm">
                        {rec.referredName || 'Referred Candidate'}
                      </p>
                      <p className="text-xs font-semibold text-slate-500">
                        {rec.referredEmail || rec.referredPhone || rec.referredUid} · Joined {formatDate(rec.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge className="bg-sky-100 text-sky-800 border-none font-black text-[10px]">
                        {rec.eligibilityStatus || 'Pending'}
                      </Badge>
                      <Badge className="bg-emerald-100 text-emerald-800 border-none font-black text-[10px]">
                        ₹{Number(rec.commissionAmount || 200)} · {rec.commissionStatus || 'Pending'}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-between items-center pt-2 border-t border-slate-100">
              <Button asChild variant="outline" size="sm" className="rounded-xl font-black text-xs text-indigo-700">
                <Link href="/admin/commission-referrals">
                  Open Full Commission Manager <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                </Link>
              </Button>
              <Button type="button" onClick={() => setReferralModalAgent(null)} className="rounded-xl font-black text-xs">
                Close
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* DELETE SINGLE ACCOUNT RECORD MODAL */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && !deletingOne && setDeleteTarget(null)}>
        <DialogContent className="rounded-3xl max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl font-black text-rose-700 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" /> Delete Account Record
            </DialogTitle>
            <DialogDescription className="text-xs font-semibold text-slate-600">
              क्या आप वाकई इस रिकॉर्ड को Admin Panel से हटाना चाहते हैं?
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 space-y-1 text-xs">
              <p className="font-black text-slate-900">{deleteTarget?.name || 'Unnamed Agent'}</p>
              <p className="font-bold text-slate-700">{deleteTarget?.email || 'No Email'}</p>
              <p className="font-mono text-[11px] text-slate-600">
                AGT: {deleteTarget?.candidateId || '—'} · REF: {deleteTarget?.referralId || '—'}
              </p>
            </div>
            <p className="text-xs font-semibold text-slate-600 leading-relaxed">
              इससे यह प्रोफ़ाइल, वर्कर रिकॉर्ड और रेफरल कोड डेटाबेस से हट जाएगा। यदि उसी ईमेल से बिल्कुल नया साइनअप करना है, तो उसे <strong>Firebase Console → Authentication → Users</strong> से भी हटाएं (या सीधे Login / Forgot Password उपयोग करें)।
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={deletingOne}
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl font-bold"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={deletingOne}
                onClick={handleConfirmDeleteOne}
                className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black"
              >
                {deletingOne ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Trash2 className="h-4 w-4 mr-2" />}
                Delete Record
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* BULK CLEAR OLD NON-ADMIN RECORDS MODAL */}
      <Dialog open={bulkDeleteOpen} onOpenChange={(open) => !open && !bulkDeleting && setBulkDeleteOpen(false)}>
        <DialogContent className="rounded-3xl max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl font-black text-rose-700 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" /> Clear All Old Records
            </DialogTitle>
            <DialogDescription className="text-xs font-semibold text-slate-600">
              Admin अकाउंट को छोड़कर बाकी सभी <strong>{removableAgentsCount}</strong> पुराने अकाउंट रिकॉर्ड हटाए जाएंगे।
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs font-semibold text-amber-900 leading-relaxed">
              नोट: यह सिर्फ Admin Panel (Firestore) के रिकॉर्ड हटाएगा। उसी ईमेल से नया अकाउंट दोबारा बनाने के लिए Firebase Console → Authentication → Users से भी वह ईमेल डिलीट करें।
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-black text-slate-700">पुष्टि के लिए नीचे DELETE लिखें:</Label>
              <Input
                value={bulkConfirmText}
                onChange={(e) => setBulkConfirmText(e.target.value)}
                placeholder="Type DELETE"
                className="h-11 rounded-xl border-2 border-rose-200 font-mono font-black uppercase"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={bulkDeleting}
                onClick={() => setBulkDeleteOpen(false)}
                className="rounded-xl font-bold"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={bulkDeleting || bulkConfirmText.trim().toUpperCase() !== 'DELETE'}
                onClick={handleConfirmBulkDelete}
                className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black"
              >
                {bulkDeleting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Trash2 className="h-4 w-4 mr-2" />}
                Clear {removableAgentsCount} Records
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}