'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Store,
  Search,
  Download,
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  Loader2,
  Plus,
  ShieldCheck,
  Zap,
  Globe,
  Eye,
  ChevronRight,
} from 'lucide-react';
import { useUser, useFirestore, useCollection } from '@/firebase';
import { collection, query, where, limit } from 'firebase/firestore';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { resolveVendorSubscription } from '@/lib/vendor-subscription';
import { computeVendorStats, isVendorVerifiedStatus, mergeAgentVendors } from '@/lib/vendor-stats';

function getTimestampMs(val: any): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  const parsed = new Date(val).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

function isVerifiedStatus(status?: string): boolean {
  const s = String(status || '').toUpperCase();
  return s === 'VERIFIED' || s === 'APPROVED' || s === 'ACTIVE';
}

export default function MyVendorsPage() {
  const { user } = useUser();
  const db = useFirestore();

  const vendorsQuery = useMemo(
    () =>
      db && user
        ? query(collection(db, 'vendors'), where('candidateUid', '==', user.uid), limit(200))
        : null,
    [db, user]
  );
  const referredVendorsQuery = useMemo(
    () =>
      db && user
        ? query(collection(db, 'workers', user.uid, 'referred_vendors'), limit(200))
        : null,
    [db, user]
  );
  const { data: rawVendors, loading } = useCollection<any>(vendorsQuery);
  const { data: rawReferredRows } = useCollection<any>(referredVendorsQuery);

  const [searchTerm, setSearchTerm] = useState('');
  const [subscriptionFilter, setSubscriptionFilter] = useState<'all' | 'subscribed' | 'without_subscription'>('all');
  const [selectedVendor, setSelectedVendor] = useState<any | null>(null);

  const vendors = useMemo(() => {
    const merged = mergeAgentVendors(rawVendors || [], rawReferredRows || []);
    return [...merged].sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt));
  }, [rawVendors, rawReferredRows]);

  const filtered = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return vendors.filter((v) => {
      const subInfo = resolveVendorSubscription(v);
      if (subscriptionFilter === 'subscribed' && !subInfo.hasSubscription) return false;
      if (subscriptionFilter === 'without_subscription' && subInfo.hasSubscription) return false;
      if (!term) return true;
      return [
        v.shopName,
        v.name,
        v.ownerName,
        v.mobile,
        v.category,
        v.city,
        v.address,
        v.referredByCode,
        v.sourceWebsite,
        subInfo.label,
        subInfo.planName,
      ]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(term));
    });
  }, [vendors, searchTerm, subscriptionFilter]);

  const summary = useMemo(() => {
    const base = computeVendorStats(vendors);
    const subscribedCount = vendors.filter((v) => resolveVendorSubscription(v).hasSubscription).length;
    const withoutSubCount = vendors.length - subscribedCount;
    const totalYield = vendors.reduce(
      (sum, v) => sum + (isVendorVerifiedStatus(v.status) ? Number(v.commission || 0) : 0),
      0
    );
    return {
      ...base,
      verified: base.verifiedCount,
      pending: base.pendingCount,
      externalCount: base.externalVendorsCount,
      subscribedCount,
      withoutSubCount,
      totalYield,
    };
  }, [vendors]);

  const handleExportCsv = () => {
    const headers = ['Shop Name', 'Owner Name', 'Mobile', 'Category', 'City', 'Referral Code', 'Source Website', 'Subscription Status', 'Subscription Plan', 'Status', 'Commission', 'Date'];
    const rows = filtered.map((v) => {
      const subInfo = resolveVendorSubscription(v);
      return [
        `"${String(v.shopName || v.name || '').replace(/"/g, '""')}"`,
        `"${String(v.ownerName || '').replace(/"/g, '""')}"`,
        `"${String(v.mobile || '').replace(/"/g, '""')}"`,
        `"${String(v.category || '').replace(/"/g, '""')}"`,
        `"${String(v.city || v.address || '').replace(/"/g, '""')}"`,
        `"${String(v.referredByCode || v.referredByWorkerId || '').replace(/"/g, '""')}"`,
        `"${String(v.sourceWebsite || 'Direct').replace(/"/g, '""')}"`,
        `"${subInfo.label}"`,
        `"${String(subInfo.planName).replace(/"/g, '""')}"`,
        `"${String(v.status || 'Pending').replace(/"/g, '""')}"`,
        Number(v.commission || 0),
        v.createdAt ? new Date(getTimestampMs(v.createdAt)).toLocaleDateString('en-IN') : '',
      ];
    });
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `my-vendors-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="animate-spin h-10 w-10 text-blue-600" />
      </div>
    );
  }

  return (
    <div className="space-y-10 pb-20 max-w-7xl mx-auto animate-in fade-in duration-700">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2">
          <Badge className="bg-amber-600 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-widest shadow-lg">
            Live Vendor Network
          </Badge>
          <h1 className="text-4xl lg:text-5xl font-black text-slate-900 tracking-tighter uppercase leading-[0.95]">
            MY VENDOR <br /> NETWORK.
          </h1>
          <p className="text-slate-600 font-bold text-sm mt-2">
            Direct onboarded shops + external website vendors registered with your Referral ID.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button
            asChild
            variant="outline"
            className="h-14 px-6 rounded-2xl border-2 font-black uppercase text-xs tracking-widest"
          >
            <Link href="/candidate/referral">
              <Globe className="mr-2 h-4 w-4 text-blue-600" /> My Referral ID
            </Link>
          </Button>
          <Button
            asChild
            className="h-14 px-8 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-black uppercase text-xs tracking-widest shadow-xl"
          >
            <Link href="/candidate/dashboard">
              <Plus className="mr-2 h-4 w-4" /> Onboard Vendor
            </Link>
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 sm:gap-5">
        <MetricBox
          label="Total Vendor Shops"
          val={summary.totalShops}
          sub="कुल वेंडर शॉप बना"
          icon={Store}
          color="text-indigo-600 bg-indigo-50"
        />
        <MetricBox
          label="Pending Vendors"
          val={summary.pendingCount}
          sub="पेंडिंग वेंडर"
          icon={Clock}
          color="text-amber-600 bg-amber-50"
        />
        <MetricBox
          label="External Websites"
          val={summary.externalWebsitesCount}
          sub={`${summary.externalVendorsCount} Synced Vendors`}
          icon={Globe}
          color="text-blue-600 bg-blue-50"
        />
        <MetricBox
          label="Verified Vendors"
          val={summary.verifiedCount}
          sub="वेरीफाई वेंडर"
          icon={ShieldCheck}
          color="text-emerald-600 bg-emerald-50"
        />
        <MetricBox
          label="Verified Yield"
          val={`₹ ${summary.totalYield.toLocaleString('en-IN')}`}
          sub="Live Commission"
          icon={Zap}
          color="text-purple-600 bg-purple-50"
        />
      </div>

      <Card className="border-none shadow-sm rounded-[40px] overflow-hidden bg-white">
        <CardHeader className="p-8 border-b border-slate-100 bg-slate-50/50 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="relative max-w-lg w-full">
              <Search className="absolute left-5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by Shop Name, Owner, Mobile, City, or Website..."
                className="h-12 pl-12 rounded-2xl border-2 border-slate-200 bg-white font-bold"
              />
            </div>
            <Button
              variant="outline"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
              className="h-12 px-6 rounded-2xl border-2 font-black uppercase text-[10px] tracking-widest bg-white"
            >
              <Download className="mr-2 h-4 w-4" /> Export CSV
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={subscriptionFilter === 'all' ? 'default' : 'outline'}
              onClick={() => setSubscriptionFilter('all')}
              className="rounded-xl text-[10px] font-black uppercase h-8"
            >
              All ({vendors.length})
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
                  : 'border-emerald-200 text-emerald-700 bg-emerald-50/60'
              )}
            >
              With Subscription ({summary.subscribedCount})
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
                  : 'border-orange-200 text-orange-700 bg-orange-50/60'
              )}
            >
              Without Subscription ({summary.withoutSubCount})
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50/80">
                <TableRow className="border-slate-100 hover:bg-transparent">
                  <TableHead className="px-8 py-5 font-black uppercase text-[10px] tracking-widest text-slate-500">
                    Vendor &amp; Shop Identity
                  </TableHead>
                  <TableHead className="font-black uppercase text-[10px] tracking-widest text-slate-500">
                    Location &amp; Source
                  </TableHead>
                  <TableHead className="font-black uppercase text-[10px] tracking-widest text-slate-500 text-center">
                    Status
                  </TableHead>
                  <TableHead className="font-black uppercase text-[10px] tracking-widest text-slate-500 text-right">
                    Commission
                  </TableHead>
                  <TableHead className="text-right pr-8 font-black uppercase text-[10px] tracking-widest text-slate-500">
                    Details
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-24 font-black uppercase text-slate-400">
                      No vendors found yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((v: any) => {
                    const verified = isVerifiedStatus(v.status);
                    const shop = v.shopName || v.name || 'Vendor';
                    const loc = v.fullFormattedAddress || [v.city, v.state].filter(Boolean).join(', ') || 'Not Provided';
                    const subInfo = resolveVendorSubscription(v);
                    return (
                      <TableRow key={v.id} className="hover:bg-slate-50/60 transition-colors border-slate-100">
                        <TableCell className="px-8 py-5">
                          <div className="flex items-center gap-4">
                            <div className="h-12 w-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                              <Store className="h-6 w-6" />
                            </div>
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="text-sm font-black text-slate-900 uppercase">{shop}</p>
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
                              <p className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5 mt-0.5">
                                <Phone className="h-3 w-3 text-emerald-600" /> {v.mobile || 'N/A'} • {v.category || 'General'}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5 max-w-[220px] truncate">
                            <MapPin className="h-3.5 w-3.5 text-indigo-500 shrink-0" /> {loc}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            {v.syncedFromExternal ? (
                              <Badge className="bg-blue-100 text-blue-700 border-none text-[9px] font-black uppercase">
                                <Globe className="h-2.5 w-2.5 mr-1" /> {v.sourceWebsite || 'External Website'}
                              </Badge>
                            ) : (
                              <Badge className="bg-slate-100 text-slate-600 border-none text-[9px] font-black uppercase">
                                Direct Portal
                              </Badge>
                            )}
                            {subInfo.hasSubscription && subInfo.planName && (
                              <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-black uppercase">
                                {subInfo.planName}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            className={cn(
                              'rounded-full px-3.5 py-1 font-black text-[9px] uppercase tracking-widest border-none',
                              verified ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                            )}
                          >
                            <span className="flex items-center gap-1.5">
                              {verified ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                              {v.status || 'Pending'}
                            </span>
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <span className="text-base font-black text-emerald-600">
                            + ₹ {Number(v.commission || 0).toLocaleString('en-IN')}
                          </span>
                        </TableCell>
                        <TableCell className="text-right pr-8">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedVendor(v)}
                            className="rounded-xl border-2 font-black text-[10px] uppercase"
                          >
                            <Eye className="h-3.5 w-3.5 mr-1" /> View
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={Boolean(selectedVendor)} onOpenChange={(open) => !open && setSelectedVendor(null)}>
        <DialogContent className="max-w-2xl rounded-3xl p-6 sm:p-8 max-h-[90dvh] overflow-y-auto">
          {selectedVendor && (
            <div className="space-y-5">
              <DialogHeader>
                <DialogTitle className="text-2xl font-black text-slate-900 uppercase">
                  {selectedVendor.shopName || selectedVendor.name || 'Vendor Details'}
                </DialogTitle>
                <DialogDescription className="font-bold text-slate-600">
                  Full Vendor Profile &amp; Referral Sync Information
                </DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {[
                  ['Vendor / Owner Name', selectedVendor.ownerName || selectedVendor.name],
                  ['Shop Name', selectedVendor.shopName || selectedVendor.name],
                  ['Mobile', selectedVendor.mobile],
                  ['Email', selectedVendor.email],
                  ['Category', selectedVendor.category],
                  ['Referral ID Used', selectedVendor.referredByCode || selectedVendor.referredByWorkerId],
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
                  ['State', selectedVendor.state],
                  ['Pincode', selectedVendor.pincode],
                  ['Status', selectedVendor.status || 'Pending'],
                  ['Commission', `₹ ${Number(selectedVendor.commission || 0).toLocaleString('en-IN')}`],
                  ['Date', selectedVendor.createdAt ? new Date(getTimestampMs(selectedVendor.createdAt)).toLocaleString('en-IN') : 'Recent'],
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
                    [selectedVendor.address, selectedVendor.city, selectedVendor.state, selectedVendor.pincode]
                      .filter(Boolean)
                      .join(', ') ||
                    'Not Provided'}
                </p>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MetricBox({ label, val, sub, icon: Icon, color }: any) {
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
      <div className="mt-4 pt-3 border-t border-slate-100 flex justify-between items-center">
        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{sub}</span>
        <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
      </div>
    </Card>
  );
}
