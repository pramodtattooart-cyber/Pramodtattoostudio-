'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Users,
  Search,
  Download,
  IndianRupee,
  Loader2,
  MapPin,
  Store,
  Clock,
  CheckCircle2,
  X,
  Globe,
  Phone,
  Eye,
  Link2,
} from 'lucide-react';
import { useFirestore, useCollection, useUser } from '@/firebase';
import { collection, query, limit, doc, updateDoc, increment } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { resolveVendorSubscription } from '@/lib/vendor-subscription';
import { computeVendorStats } from '@/lib/vendor-stats';

function parseDateMs(val: any): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) ? parsed : 0;
}

function isVerifiedStatus(status?: string): boolean {
  const s = String(status || '').toUpperCase();
  return s === 'VERIFIED' || s === 'APPROVED' || s === 'ACTIVE';
}

export default function AdminReferralManagement() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const vendorsQuery = useMemo(
    () => (db && user ? query(collection(db, 'vendors'), limit(200)) : null),
    [db, user]
  );
  const candidatesQuery = useMemo(
    () => (db && user ? query(collection(db, 'candidates'), limit(200)) : null),
    [db, user]
  );

  const { data: rawVendors, loading: vendorsLoading } = useCollection<any>(vendorsQuery);
  const { data: candidates, loading: candLoading } = useCollection<any>(candidatesQuery);

  const [activeTab, setActiveTab] = useState<'vendors' | 'agents'>('vendors');
  const [subscriptionFilter, setSubscriptionFilter] = useState<'all' | 'subscribed' | 'without_subscription'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedVendor, setSelectedVendor] = useState<any | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const candidateMap = useMemo(() => {
    const map = new Map<string, any>();
    (candidates || []).forEach((c) => {
      if (c.uid) map.set(c.uid, c);
      if (c.id) map.set(c.id, c);
    });
    return map;
  }, [candidates]);

  const sortedVendors = useMemo(() => {
    const list = [...(rawVendors || [])].sort(
      (a, b) => parseDateMs(b.createdAt) - parseDateMs(a.createdAt)
    );
    const term = searchTerm.trim().toLowerCase();
    return list.filter((v) => {
      const subInfo = resolveVendorSubscription(v);
      if (subscriptionFilter === 'subscribed' && !subInfo.hasSubscription) return false;
      if (subscriptionFilter === 'without_subscription' && subInfo.hasSubscription) return false;
      if (!term) return true;
      return [
        v.shopName,
        v.name,
        v.ownerName,
        v.mobile,
        v.city,
        v.address,
        v.referredByCode,
        v.referredByName,
        v.sourceWebsite,
        v.externalVendorId,
        subInfo.label,
        subInfo.planName,
      ]
        .filter(Boolean)
        .some((f) => String(f).toLowerCase().includes(term));
    });
  }, [rawVendors, searchTerm, subscriptionFilter]);

  const agentSummary = useMemo(() => {
    const counts = new Map<string, { total: number; verified: number; external: number; commission: number }>();
    (rawVendors || []).forEach((v) => {
      const uid = v.candidateUid;
      if (!uid) return;
      const cur = counts.get(uid) || { total: 0, verified: 0, external: 0, commission: 0 };
      cur.total += 1;
      if (v.syncedFromExternal) cur.external += 1;
      if (isVerifiedStatus(v.status)) {
        cur.verified += 1;
        cur.commission += Number(v.commission || 0);
      }
      counts.set(uid, cur);
    });

    const term = searchTerm.trim().toLowerCase();
    return (candidates || [])
      .map((c) => {
        const refStats = counts.get(c.uid || c.id) || { total: 0, verified: 0, external: 0, commission: 0 };
        return { ...c, refStats };
      })
      .filter((c) => {
        if (!term) return true;
        return [c.name, c.referralId, c.candidateId, c.email, c.city]
          .filter(Boolean)
          .some((f) => String(f).toLowerCase().includes(term));
      })
      .sort((a, b) => b.refStats.total - a.refStats.total);
  }, [candidates, rawVendors, searchTerm]);

  const stats = useMemo(() => {
    const list = rawVendors || [];
    const base = computeVendorStats(list);
    const subscribedCount = list.filter((v) => resolveVendorSubscription(v).hasSubscription).length;
    const withoutSubCount = list.length - subscribedCount;
    const totalCommission = list.reduce(
      (s, v) => s + (isVerifiedStatus(v.status) ? Number(v.commission || 0) : 0),
      0
    );
    return {
      totalVendors: base.totalShops,
      pendingCount: base.pendingCount,
      externalCount: base.externalVendorsCount,
      externalWebsitesCount: base.externalWebsitesCount,
      externalWebsiteNames: base.externalWebsiteNames,
      verifiedCount: base.verifiedCount,
      subscribedCount,
      withoutSubCount,
      totalCommission,
    };
  }, [rawVendors]);

  const handleUpdateVendorStatus = async (vendor: any, newStatus: 'Verified' | 'Rejected') => {
    if (!db || !vendor?.id) return;
    setUpdatingId(vendor.id);
    try {
      const wasVerified = isVerifiedStatus(vendor.status);
      await updateDoc(doc(db, 'vendors', vendor.id), {
        status: newStatus,
        updatedAt: new Date().toISOString(),
      });

      // Credit agent wallet once when approving a previously unverified synced vendor
      if (newStatus === 'Verified' && !wasVerified && vendor.candidateUid && !vendor.commissionCredited) {
        const reward = Number(vendor.commission || 250);
        await updateDoc(doc(db, 'candidates', vendor.candidateUid), {
          walletBalance: increment(reward),
          totalEarnings: increment(reward),
        });
        await updateDoc(doc(db, 'vendors', vendor.id), {
          commissionCredited: true,
        });
      }

      toast({
        title: `Vendor ${newStatus}`,
        description:
          newStatus === 'Verified'
            ? 'Vendor verified and agent commission updated.'
            : 'Vendor referral marked as rejected.',
      });
      if (selectedVendor?.id === vendor.id) {
        setSelectedVendor({ ...selectedVendor, status: newStatus });
      }
    } catch (err) {
      console.error('Error updating vendor status:', err);
      toast({ title: 'Update Failed', variant: 'destructive' });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Shop Name',
      'Owner Name',
      'Mobile',
      'Email',
      'Address',
      'City',
      'Referral ID Used',
      'Referred By Agent',
      'Source Website',
      'Subscription Status',
      'Subscription Plan',
      'Subscription Amount',
      'Status',
      'Commission',
      'Date',
    ];
    const rows = sortedVendors.map((v) => {
      const agent = candidateMap.get(v.candidateUid);
      const subInfo = resolveVendorSubscription(v);
      return [
        `"${String(v.shopName || v.name || '').replace(/"/g, '""')}"`,
        `"${String(v.ownerName || '').replace(/"/g, '""')}"`,
        `"${String(v.mobile || '').replace(/"/g, '""')}"`,
        `"${String(v.email || '').replace(/"/g, '""')}"`,
        `"${String(v.fullFormattedAddress || v.address || '').replace(/"/g, '""')}"`,
        `"${String(v.city || '').replace(/"/g, '""')}"`,
        `"${String(v.referredByCode || v.referredByWorkerId || '').replace(/"/g, '""')}"`,
        `"${String(v.referredByName || agent?.name || '').replace(/"/g, '""')}"`,
        `"${String(v.sourceWebsite || 'Direct Portal').replace(/"/g, '""')}"`,
        `"${subInfo.label}"`,
        `"${String(subInfo.planName).replace(/"/g, '""')}"`,
        subInfo.amount,
        `"${String(v.status || 'Pending').replace(/"/g, '""')}"`,
        Number(v.commission || 0),
        v.createdAt ? new Date(parseDateMs(v.createdAt)).toLocaleDateString('en-IN') : '',
      ];
    });
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `admin-referral-vendors-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-10 pb-20 max-w-7xl mx-auto animate-in fade-in duration-700">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2">
          <Badge className="bg-pink-600 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-widest shadow-lg">
            Live Referral Tracker
          </Badge>
          <h2 className="text-4xl lg:text-5xl font-black text-slate-900 tracking-tight uppercase leading-none">
            REFERRAL VENDORS &amp; AGENTS
          </h2>
          <p className="text-slate-600 font-bold text-sm max-w-2xl">
            Track every vendor who enters a job-partner&apos;s Referral ID on your external website, with full vendor details.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button asChild className="h-12 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase text-xs tracking-widest">
            <Link href="/admin/commission-referrals">
              <IndianRupee className="mr-2 h-4 w-4" /> ₹200 Candidate Referral Hub
            </Link>
          </Button>
          <Button asChild className="h-12 px-6 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase text-xs tracking-widest">
            <Link href="/admin/multi-project">
              <Link2 className="mr-2 h-4 w-4" /> Website Bridge Setup
            </Link>
          </Button>
          <Button
            variant="outline"
            onClick={handleExportCsv}
            disabled={sortedVendors.length === 0}
            className="h-12 px-6 rounded-2xl border-2 font-black uppercase text-xs tracking-widest bg-white"
          >
            <Download className="mr-2 h-4 w-4 text-pink-600" /> Export CSV
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 sm:gap-5">
        <StatsCard
          label="Total Vendor Shops"
          val={stats.totalVendors}
          sub="कुल वेंडर शॉप बना"
          icon={Store}
          color="bg-indigo-50 text-indigo-600"
        />
        <StatsCard
          label="Pending Vendors"
          val={stats.pendingCount}
          sub="पेंडिंग वेंडर"
          icon={Clock}
          color="bg-amber-50 text-amber-600"
        />
        <StatsCard
          label="External Websites"
          val={stats.externalWebsitesCount}
          sub={`${stats.externalCount} Synced Vendors`}
          icon={Globe}
          color="bg-blue-50 text-blue-600"
        />
        <StatsCard
          label="Verified Vendors"
          val={stats.verifiedCount}
          sub="वेरीफाई वेंडर"
          icon={CheckCircle2}
          color="bg-emerald-50 text-emerald-600"
        />
        <StatsCard
          label="Total Commission"
          val={`₹ ${stats.totalCommission.toLocaleString('en-IN')}`}
          sub="Verified Total"
          icon={IndianRupee}
          color="bg-pink-50 text-pink-600"
        />
      </div>

      <Card className="border-none shadow-sm rounded-[40px] overflow-hidden bg-white">
        <CardHeader className="p-8 border-b border-slate-100 bg-slate-50/50 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Button
                variant={activeTab === 'vendors' ? 'default' : 'outline'}
                onClick={() => setActiveTab('vendors')}
                className="rounded-xl font-black uppercase text-xs h-10"
              >
                <Store className="mr-2 h-4 w-4" /> Referred Vendors ({sortedVendors.length})
              </Button>
              <Button
                variant={activeTab === 'agents' ? 'default' : 'outline'}
                onClick={() => setActiveTab('agents')}
                className="rounded-xl font-black uppercase text-xs h-10"
              >
                <Users className="mr-2 h-4 w-4" /> Agent Referral IDs ({agentSummary.length})
              </Button>
            </div>
            <div className="relative max-w-md w-full">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search vendor, shop, Referral ID, agent, or website..."
                className="h-11 pl-11 rounded-2xl border-2 border-slate-200 bg-white font-bold"
              />
            </div>
          </div>
          {activeTab === 'vendors' && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant={subscriptionFilter === 'all' ? 'default' : 'outline'}
                onClick={() => setSubscriptionFilter('all')}
                className="rounded-xl text-[10px] font-black uppercase h-8"
              >
                All ({stats.totalVendors})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={subscriptionFilter === 'subscribed' ? 'default' : 'outline'}
                onClick={() => setSubscriptionFilter('subscribed')}
                className={cn(
                  'rounded-xl text-[10px] font-black uppercase h-8',
                  subscriptionFilter === 'subscribed'
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'border-emerald-200 text-emerald-700 bg-emerald-50/50'
                )}
              >
                With Subscription ({stats.subscribedCount})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={subscriptionFilter === 'without_subscription' ? 'default' : 'outline'}
                onClick={() => setSubscriptionFilter('without_subscription')}
                className={cn(
                  'rounded-xl text-[10px] font-black uppercase h-8',
                  subscriptionFilter === 'without_subscription'
                    ? 'bg-orange-600 hover:bg-orange-700 text-white'
                    : 'border-orange-200 text-orange-700 bg-orange-50/50'
                )}
              >
                Without Subscription ({stats.withoutSubCount})
              </Button>
            </div>
          )}
        </CardHeader>

        <CardContent className="p-0">
          {activeTab === 'vendors' ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50/70">
                  <TableRow className="border-slate-100 hover:bg-transparent">
                    <TableHead className="px-6 py-4 font-black uppercase text-[10px] tracking-widest text-slate-500">
                      Vendor &amp; Shop
                    </TableHead>
                    <TableHead className="font-black uppercase text-[10px] tracking-widest text-slate-500">
                      Referral ID &amp; Agent
                    </TableHead>
                    <TableHead className="font-black uppercase text-[10px] tracking-widest text-slate-500">
                      Contact &amp; Address
                    </TableHead>
                    <TableHead className="font-black uppercase text-[10px] tracking-widest text-slate-500 text-center">
                      Status
                    </TableHead>
                    <TableHead className="text-right pr-6 font-black uppercase text-[10px] tracking-widest text-slate-500">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vendorsLoading ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-20">
                        <Loader2 className="animate-spin h-10 w-10 text-pink-600 mx-auto" />
                      </TableCell>
                    </TableRow>
                  ) : sortedVendors.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-20 font-black uppercase text-slate-400">
                        No referred vendors synced yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    sortedVendors.map((v) => {
                      const agent = candidateMap.get(v.candidateUid);
                      const verified = isVerifiedStatus(v.status);
                      const rejected = String(v.status || '').toUpperCase() === 'REJECTED';
                      const shop = v.shopName || v.name || 'Vendor';
                      const subInfo = resolveVendorSubscription(v);
                      return (
                        <TableRow key={v.id} className="hover:bg-slate-50/60 border-slate-100">
                          <TableCell className="px-6 py-5">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="text-sm font-black text-slate-900 uppercase">{shop}</p>
                                {v.syncedFromExternal && (
                                  <Badge className="bg-blue-100 text-blue-700 border-none text-[9px] font-black uppercase">
                                    <Globe className="h-2.5 w-2.5 mr-1" /> External
                                  </Badge>
                                )}
                                <Badge
                                  className={cn(
                                    'border-none text-[9px] font-black uppercase',
                                    subInfo.hasSubscription
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-orange-100 text-orange-800'
                                  )}
                                >
                                  {subInfo.label}
                                </Badge>
                              </div>
                              {v.ownerName && v.ownerName !== shop && (
                                <p className="text-xs font-bold text-slate-700">Owner: {v.ownerName}</p>
                              )}
                              <p className="text-[10px] font-bold text-slate-500 uppercase">
                                {v.sourceWebsite || 'Direct Portal'} • {v.category || 'Vendor'}
                                {subInfo.hasSubscription && subInfo.planName ? ` • ${subInfo.planName}` : ''}
                              </p>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge className="bg-indigo-100 text-indigo-700 border-none font-black text-[10px] uppercase">
                              {v.referredByCode || v.referredByWorkerId || 'N/A'}
                            </Badge>
                            <p className="text-xs font-black text-slate-800 mt-1">
                              {v.referredByName || agent?.name || 'Registered Agent'}
                            </p>
                          </TableCell>
                          <TableCell>
                            <p className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                              <Phone className="h-3 w-3 text-emerald-600" /> {v.mobile || 'N/A'}
                            </p>
                            <p className="text-xs font-bold text-slate-600 flex items-start gap-1.5 max-w-[220px] mt-0.5">
                              <MapPin className="h-3 w-3 text-indigo-500 mt-0.5 shrink-0" />
                              <span className="line-clamp-2">
                                {v.fullFormattedAddress ||
                                  [v.address, v.city, v.state, v.pincode].filter(Boolean).join(', ') ||
                                  'Not Provided'}
                              </span>
                            </p>
                          </TableCell>
                          <TableCell className="text-center">
                            <div className="flex flex-col items-center gap-1">
                              <Badge
                                className={cn(
                                  'rounded-full px-3 py-1 font-black text-[9px] uppercase border-none',
                                  verified
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : rejected
                                    ? 'bg-rose-100 text-rose-700'
                                    : 'bg-amber-100 text-amber-700'
                                )}
                              >
                                {v.status || 'Pending'}
                              </Badge>
                              <span
                                className={cn(
                                  'text-[10px] font-black uppercase',
                                  subInfo.hasSubscription ? 'text-emerald-700' : 'text-orange-700'
                                )}
                              >
                                {subInfo.hasSubscription
                                  ? subInfo.amount > 0
                                    ? `Subscribed (₹${subInfo.amount.toLocaleString('en-IN')})`
                                    : 'Subscribed'
                                  : 'No Subscription'}
                              </span>
                            </div>
                            <p className="text-xs font-black text-emerald-600 mt-1">
                              ₹{Number(v.commission || 0).toLocaleString('en-IN')}
                            </p>
                          </TableCell>
                          <TableCell className="text-right pr-6">
                            <div className="flex items-center justify-end gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setSelectedVendor(v)}
                                className="rounded-xl border-2 font-black text-[10px] uppercase"
                              >
                                <Eye className="h-3.5 w-3.5 mr-1" /> View
                              </Button>
                              {!verified && (
                                <Button
                                  size="sm"
                                  disabled={updatingId === v.id}
                                  onClick={() => handleUpdateVendorStatus(v, 'Verified')}
                                  className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[10px] uppercase"
                                >
                                  Approve
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50/70">
                  <TableRow className="border-slate-100 hover:bg-transparent">
                    <TableHead className="px-6 py-4 font-black uppercase text-[10px] tracking-widest text-slate-500">
                      Agent
                    </TableHead>
                    <TableHead className="font-black uppercase text-[10px] tracking-widest text-slate-500">
                      Referral ID
                    </TableHead>
                    <TableHead className="font-black uppercase text-[10px] tracking-widest text-slate-500 text-center">
                      Vendors Referred
                    </TableHead>
                    <TableHead className="font-black uppercase text-[10px] tracking-widest text-slate-500 text-center">
                      External Syncs
                    </TableHead>
                    <TableHead className="text-right pr-6 font-black uppercase text-[10px] tracking-widest text-slate-500">
                      Verified Commission
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {candLoading ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-20">
                        <Loader2 className="animate-spin h-10 w-10 text-pink-600 mx-auto" />
                      </TableCell>
                    </TableRow>
                  ) : agentSummary.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-20 font-black uppercase text-slate-400">
                        No registered agents found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    agentSummary.map((agent) => (
                      <TableRow key={agent.id || agent.uid} className="hover:bg-slate-50/60 border-slate-100">
                        <TableCell className="px-6 py-5">
                          <p className="text-sm font-black text-slate-900 uppercase">{agent.name || 'Partner'}</p>
                          <p className="text-xs font-bold text-slate-500">{agent.email}</p>
                        </TableCell>
                        <TableCell>
                          <Badge className="bg-indigo-100 text-indigo-700 border-none font-black text-xs uppercase">
                            {agent.referralId || agent.candidateId || 'Pending'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center font-black text-slate-900 text-base">
                          {agent.refStats.total}
                        </TableCell>
                        <TableCell className="text-center font-black text-blue-600 text-base">
                          {agent.refStats.external}
                        </TableCell>
                        <TableCell className="text-right pr-6 font-black text-emerald-600 text-base">
                          ₹ {agent.refStats.commission.toLocaleString('en-IN')}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Full Vendor Details Modal */}
      <Dialog open={Boolean(selectedVendor)} onOpenChange={(open) => !open && setSelectedVendor(null)}>
        <DialogContent className="max-w-2xl rounded-3xl p-6 sm:p-8 max-h-[90dvh] overflow-y-auto">
          {selectedVendor && (
            <div className="space-y-5">
              <DialogHeader>
                <DialogTitle className="text-2xl font-black text-slate-900 uppercase">
                  {selectedVendor.shopName || selectedVendor.name || 'Vendor Details'}
                </DialogTitle>
                <DialogDescription className="font-bold text-slate-600">
                  Full Vendor Profile received via Referral ID {selectedVendor.referredByCode || selectedVendor.referredByWorkerId}
                </DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {[
                  ['Vendor / Owner Name', selectedVendor.ownerName || selectedVendor.name],
                  ['Shop / Business Name', selectedVendor.shopName || selectedVendor.name],
                  ['Mobile', selectedVendor.mobile],
                  ['Email', selectedVendor.email],
                  ['Category', selectedVendor.category],
                  ['Referral ID Used', selectedVendor.referredByCode || selectedVendor.referredByWorkerId],
                  ['Referred By Agent', selectedVendor.referredByName || candidateMap.get(selectedVendor.candidateUid)?.name],
                  ['Source Website', selectedVendor.sourceWebsite || 'Direct Portal'],
                  ['External Vendor ID', selectedVendor.externalVendorId],
                  ['Subscription Status', resolveVendorSubscription(selectedVendor).label],
                  ['Subscription Plan', resolveVendorSubscription(selectedVendor).planName],
                  [
                    'Subscription Amount',
                    resolveVendorSubscription(selectedVendor).amount > 0
                      ? `₹ ${resolveVendorSubscription(selectedVendor).amount.toLocaleString('en-IN')}`
                      : '₹ 0 (Free)',
                  ],
                  ['City', selectedVendor.city],
                  ['District', selectedVendor.district],
                  ['State', selectedVendor.state],
                  ['Pincode', selectedVendor.pincode],
                  ['GPS', selectedVendor.gps],
                  ['Status', selectedVendor.status || 'Pending'],
                  ['Commission', `₹ ${Number(selectedVendor.commission || 0).toLocaleString('en-IN')}`],
                  ['Synced At', selectedVendor.createdAt ? new Date(parseDateMs(selectedVendor.createdAt)).toLocaleString('en-IN') : 'Recent'],
                ].map(([label, value]) => (
                  <div key={String(label)} className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                    <p className="text-[10px] font-black uppercase text-slate-500">{label}</p>
                    <p className="text-sm font-black text-slate-900 mt-0.5 break-words">{value || 'Not Provided'}</p>
                  </div>
                ))}
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-[10px] font-black uppercase text-slate-500">Full Address</p>
                <p className="text-sm font-black text-slate-900 mt-0.5">
                  {selectedVendor.fullFormattedAddress ||
                    [selectedVendor.address, selectedVendor.city, selectedVendor.district, selectedVendor.state, selectedVendor.pincode]
                      .filter(Boolean)
                      .join(', ') ||
                    'Not Provided'}
                </p>
              </div>
              {selectedVendor.notes && (
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-black uppercase text-slate-500">Notes</p>
                  <p className="text-sm font-black text-slate-900 mt-0.5">{selectedVendor.notes}</p>
                </div>
              )}
              <div className="flex items-center justify-end gap-3 pt-2">
                <Button
                  variant="outline"
                  disabled={updatingId === selectedVendor.id}
                  onClick={() => handleUpdateVendorStatus(selectedVendor, 'Rejected')}
                  className="rounded-xl border-2 border-rose-200 text-rose-700 font-black uppercase text-xs"
                >
                  <X className="h-4 w-4 mr-1" /> Reject
                </Button>
                <Button
                  disabled={updatingId === selectedVendor.id}
                  onClick={() => handleUpdateVendorStatus(selectedVendor, 'Verified')}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase text-xs"
                >
                  <CheckCircle2 className="h-4 w-4 mr-1" /> Approve &amp; Credit
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatsCard({ label, val, sub, icon: Icon, color }: any) {
  return (
    <Card className="border-none shadow-sm bg-white rounded-3xl p-6">
      <div className="flex items-center gap-4">
        <div className={cn('h-12 w-12 rounded-2xl flex items-center justify-center shadow-sm', color)}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="space-y-0.5 min-w-0">
          <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest truncate">{label}</p>
          <p className="text-2xl font-black text-slate-900 tracking-tight truncate">{val}</p>
        </div>
      </div>
      <div className="mt-4 pt-3 border-t border-slate-100">
        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
          <span className="h-1.5 w-1.5 bg-emerald-500 rounded-full" /> {sub}
        </p>
      </div>
    </Card>
  );
}
