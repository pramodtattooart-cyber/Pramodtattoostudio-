'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Briefcase,
  Search,
  ExternalLink,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Loader2,
  Inbox,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { useUser, useFirestore, useCollection } from '@/firebase';
import { collection, query, where, limit } from 'firebase/firestore';

function parseDateMs(value: any): number {
  if (!value) return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (typeof value?.seconds === 'number') return value.seconds * 1000;
  return 0;
}

export default function MyApplicationsPage() {
  const { user } = useUser();
  const db = useFirestore();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Pending' | 'Approved' | 'Rejected'>('All');

  const appsQuery = useMemo(
    () =>
      db && user
        ? query(collection(db, 'applications'), where('candidateUid', '==', user.uid), limit(100))
        : null,
    [db, user]
  );

  const { data: rawApps, loading } = useCollection<any>(appsQuery);

  const applications = useMemo(() => {
    const sorted = [...(rawApps || [])].sort(
      (a, b) => parseDateMs(b.submittedAt || b.createdAt) - parseDateMs(a.submittedAt || a.createdAt)
    );
    return sorted.filter((app) => {
      const status = app.status || 'Pending';
      if (statusFilter !== 'All') {
        if (statusFilter === 'Approved' && status !== 'Approved' && status !== 'Verified') return false;
        if (statusFilter === 'Pending' && status !== 'Pending' && status !== 'In Review') return false;
        if (statusFilter === 'Rejected' && status !== 'Rejected') return false;
      }
      if (!searchTerm.trim()) return true;
      const q = searchTerm.toLowerCase();
      return (
        String(app.jobTitle || '').toLowerCase().includes(q) ||
        String(app.candidateName || app.name || '').toLowerCase().includes(q) ||
        String(app.candidateId || app.id || '').toLowerCase().includes(q) ||
        String(app.city || app.addressDetails?.city || '').toLowerCase().includes(q)
      );
    });
  }, [rawApps, searchTerm, statusFilter]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Approved':
      case 'Verified':
        return 'bg-emerald-100 text-emerald-700';
      case 'Pending':
        return 'bg-amber-100 text-amber-700';
      case 'In Review':
        return 'bg-blue-100 text-blue-700';
      case 'Rejected':
        return 'bg-rose-100 text-rose-700';
      default:
        return 'bg-slate-100 text-slate-700';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'Approved':
      case 'Verified':
        return <CheckCircle2 className="h-3 w-3 mr-1" />;
      case 'Pending':
        return <Clock className="h-3 w-3 mr-1" />;
      case 'Rejected':
        return <XCircle className="h-3 w-3 mr-1" />;
      default:
        return <AlertCircle className="h-3 w-3 mr-1" />;
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black text-slate-900 tracking-tight uppercase">My Applications</h2>
          <p className="text-slate-600 font-bold text-sm">
            Live status of every job application submitted from your account.
          </p>
        </div>
        <Link href="/jobs">
          <Button className="bg-blue-600 hover:bg-blue-700 font-black uppercase text-[10px] tracking-widest rounded-xl h-10 px-6">
            <Briefcase className="mr-2 h-4 w-4" /> Browse More Jobs
          </Button>
        </Link>
      </header>

      <div className="grid grid-cols-1 gap-6">
        <Card className="border-none shadow-sm rounded-[32px] overflow-hidden">
          <CardHeader className="bg-white border-b border-slate-50 p-8">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search by job role, ID, or city..."
                  className="pl-10 h-10 bg-slate-50 border-none rounded-xl font-bold"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(['All', 'Pending', 'Approved', 'Rejected'] as const).map((tab) => (
                  <Button
                    key={tab}
                    variant={statusFilter === tab ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setStatusFilter(tab)}
                    className="rounded-xl font-black text-[10px] uppercase h-9"
                  >
                    {tab}
                  </Button>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {loading ? (
              <div className="py-16 flex items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
              </div>
            ) : applications.length === 0 ? (
              <div className="py-16 text-center space-y-3 px-6">
                <Inbox className="h-10 w-10 text-slate-300 mx-auto" />
                <p className="text-sm font-black text-slate-700 uppercase">No Applications Found</p>
                <p className="text-xs font-bold text-slate-500">
                  Apply for an open job role to see your real-time approval and onboarding status here.
                </p>
                <div className="pt-2">
                  <Link href="/jobs">
                    <Button className="bg-blue-600 hover:bg-blue-700 rounded-xl font-black text-xs uppercase">
                      Explore Open Jobs
                    </Button>
                  </Link>
                </div>
              </div>
            ) : (
              <Table>
                <TableHeader className="bg-slate-50/50">
                  <TableRow className="hover:bg-transparent border-slate-100">
                    <TableHead className="px-8 py-5 text-[10px] font-black uppercase text-slate-500 tracking-widest">
                      Job Role
                    </TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-slate-500 tracking-widest">
                      Application ID
                    </TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-slate-500 tracking-widest">
                      Date Applied
                    </TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-slate-500 tracking-widest text-center">
                      Status
                    </TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-slate-500 tracking-widest text-right">
                      Training Fee
                    </TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-slate-500 tracking-widest text-right pr-8">
                      Continue
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {applications.map((app) => {
                    const status = app.status || 'Pending';
                    const ms = parseDateMs(app.submittedAt || app.createdAt);
                    const dateStr = ms
                      ? new Date(ms).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })
                      : 'Recent';
                    return (
                      <TableRow key={app.id} className="hover:bg-slate-50/50 transition-colors border-slate-100">
                        <TableCell className="px-8 py-6">
                          <div className="flex flex-col">
                            <span className="text-sm font-black text-slate-900">
                              {app.jobTitle || 'Field Partner Position'}
                            </span>
                            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-tight mt-0.5">
                              {app.city || app.addressDetails?.city || app.hometown || 'Field Role'}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="text-xs font-black text-slate-700">{app.candidateId || app.id}</span>
                        </TableCell>
                        <TableCell>
                          <span className="text-xs font-bold text-slate-600">{dateStr}</span>
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            className={`rounded-full px-3 py-1 font-black text-[9px] uppercase tracking-widest border-none ${getStatusColor(
                              status
                            )}`}
                          >
                            <span className="flex items-center">
                              {getStatusIcon(status)}
                              {status}
                            </span>
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <span className="text-sm font-black text-emerald-600">
                            ₹ {Number(app.trainingFeeAmount || 1000).toLocaleString('en-IN')}
                          </span>
                        </TableCell>
                        <TableCell className="text-right pr-8">
                          <Link href={`/apply/form?jobId=${encodeURIComponent(app.jobId || 'general')}`}>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </Button>
                          </Link>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-8 bg-blue-600 rounded-[32px] text-white shadow-xl shadow-blue-600/20">
          <div className="flex items-center gap-4">
            <div className="bg-white/20 p-3 rounded-2xl">
              <AlertCircle className="h-6 w-6" />
            </div>
            <div>
              <h4 className="font-black text-sm uppercase tracking-tight">Need help with an application?</h4>
              <p className="text-[11px] font-bold opacity-90 mt-1">
                Contact our support desk if you have questions about approval or onboarding.
              </p>
            </div>
          </div>
          <Link href="/candidate/support">
            <Button className="bg-white text-blue-600 hover:bg-blue-50 font-black uppercase text-[10px] tracking-widest rounded-xl h-10">
              Contact Support
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
