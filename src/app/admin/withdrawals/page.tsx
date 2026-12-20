'use client';

import { useState, useMemo } from 'react';
import { useFirestore, useCollection, useUser, useStorage } from '@/firebase';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardFooter } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import {
  IndianRupee,
  ExternalLink,
  Download,
  Search,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  XCircle,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { adminSettleWithdrawal } from '@/lib/referral-system';
import { uploadMediaFile } from '@/lib/upload-media';

export default function AdminWithdrawalsPage() {
  const { user } = useUser();
  const db = useFirestore();
  const storage = useStorage();
  const { toast } = useToast();

  const { data: payouts, loading } = useCollection<any>(
    db ? query(collection(db, 'payouts'), orderBy('requestedAt', 'desc'), limit(250)) : null
  );

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'paid' | 'rejected'>('all');

  const [settleModal, setSettleModal] = useState<any | null>(null);
  const [txnIdInput, setTxnIdInput] = useState('');
  const [proofUrlInput, setProofUrlInput] = useState('');
  const [adminNoteInput, setAdminNoteInput] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [settling, setSettling] = useState(false);

  const filteredPayouts = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return (payouts || []).filter((p: any) => {
      const st = String(p.status || '');
      if (statusFilter === 'pending' && !['Requested', 'Pending', 'Processing'].includes(st)) return false;
      if (statusFilter === 'paid' && !['Paid', 'Completed', 'Approved'].includes(st)) return false;
      if (statusFilter === 'rejected' && st !== 'Rejected') return false;
      if (!term) return true;
      return [p.candidateName, p.id, p.paymentTransactionId, p.upiId, p.referralId, p.accountDetails]
        .filter(Boolean)
        .some((f) => String(f).toLowerCase().includes(term));
    });
  }, [payouts, searchTerm, statusFilter]);

  const stats = useMemo(() => {
    const list = payouts || [];
    const settled = list
      .filter((p: any) => ['Paid', 'Completed', 'Approved'].includes(String(p.status || '')))
      .reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
    const pendingList = list.filter((p: any) =>
      ['Requested', 'Pending', 'Processing'].includes(String(p.status || ''))
    );
    const inProcess = pendingList.reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
    return {
      settled,
      inProcess,
      activeCount: pendingList.length,
    };
  }, [payouts]);

  const handleUploadProof = async (file: File) => {
    setUploadingProof(true);
    try {
      const url = await uploadMediaFile(storage, `payout-proofs/${Date.now()}_${file.name}`, file);
      setProofUrlInput(url);
      toast({ title: 'Payment Proof Uploaded!' });
    } catch {
      toast({ title: 'Upload Failed', variant: 'destructive' });
    } finally {
      setUploadingProof(false);
    }
  };

  const handleSettle = async (action: 'Paid' | 'Rejected') => {
    if (!db || !user || !settleModal) return;
    if (action === 'Paid' && !txnIdInput.trim()) {
      toast({
        title: 'Transaction ID Required',
        description: 'कृपया Payment Transaction ID दर्ज करें।',
        variant: 'destructive',
      });
      return;
    }

    setSettling(true);
    const res = await adminSettleWithdrawal(db, {
      payoutId: settleModal.id,
      action,
      adminUid: user.uid,
      adminEmail: user.email || 'Admin',
      paymentTransactionId: txnIdInput,
      paymentProofUrl: proofUrlInput,
      adminNote: adminNoteInput,
    });
    setSettling(false);

    if (res.ok) {
      toast({
        title: action === 'Paid' ? 'Withdrawal Paid!' : 'Withdrawal Rejected',
        description:
          action === 'Paid'
            ? `₹${Number(settleModal.amount || 0).toLocaleString('en-IN')} settled cleanly.`
            : 'Withdrawal request rejected.',
      });
      setSettleModal(null);
      setTxnIdInput('');
      setProofUrlInput('');
      setAdminNoteInput('');
    } else {
      toast({ title: 'Settlement Failed', description: res.error, variant: 'destructive' });
    }
  };

  const handleExportCsv = () => {
    if (filteredPayouts.length === 0) return;
    const headers = ['Date', 'Partner', 'Method', 'Account/UPI', 'Amount', 'Status', 'Transaction ID', 'Proof URL'];
    const rows = filteredPayouts.map((p: any) => [
      p.requestedAt ? format(new Date(p.requestedAt), 'dd MMM yyyy HH:mm') : '',
      `"${String(p.candidateName || '').replace(/"/g, '""')}"`,
      `"${String(p.method || '').replace(/"/g, '""')}"`,
      `"${String(p.accountDetails || p.upiId || '').replace(/"/g, '""')}"`,
      Number(p.amount || 0),
      String(p.status || ''),
      `"${String(p.paymentTransactionId || '').replace(/"/g, '""')}"`,
      `"${String(p.paymentProofUrl || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `withdrawals-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-10 pb-12 max-w-7xl mx-auto">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2">
          <Badge className="bg-emerald-500 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-[0.2em] shadow-lg shadow-emerald-500/20">
            Live Financial Ledger
          </Badge>
          <h2 className="text-4xl font-black text-slate-900 tracking-tight uppercase leading-none">
            Withdrawal <br /> Operations
          </h2>
          <p className="text-slate-500 font-medium text-sm">
            Approve, settle with Transaction ID &amp; Proof, or reject partner withdrawal requests securely.
          </p>
        </div>
        <div className="flex gap-3">
          <Button
            variant="outline"
            onClick={handleExportCsv}
            disabled={filteredPayouts.length === 0}
            className="h-14 px-8 rounded-2xl font-black uppercase text-[10px] tracking-widest border-2 bg-white hover:bg-slate-50 shadow-sm transition-all active:scale-95"
          >
            <Download className="mr-3 h-4 w-4 text-blue-600" /> Export Statement
          </Button>
        </div>
      </header>

      {/* Summary Mini Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <SummaryCard
          label="Total Settled"
          val={`₹ ${stats.settled.toLocaleString('en-IN')}`}
          color="text-emerald-600"
          sub="All time payouts"
        />
        <SummaryCard
          label="In Process"
          val={`₹ ${stats.inProcess.toLocaleString('en-IN')}`}
          color="text-amber-600"
          sub="Awaiting settlement"
        />
        <SummaryCard
          label="Active Requests"
          val={stats.activeCount}
          color="text-blue-600"
          sub="New withdrawal tasks"
        />
      </div>

      <Card className="border-none shadow-2xl rounded-[48px] overflow-hidden bg-white">
        <CardHeader className="p-8 sm:p-10 border-b border-slate-50 bg-slate-50/50">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="relative max-w-lg flex-1">
              <Search className="absolute left-5 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
              <Input
                placeholder="Search by Partner Name, Referral ID, or Transaction ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-14 pl-14 rounded-[24px] border-2 border-slate-200 bg-white font-bold text-slate-700"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {(['all', 'pending', 'paid', 'rejected'] as const).map((tab) => (
                <Button
                  key={tab}
                  type="button"
                  variant={statusFilter === tab ? 'default' : 'outline'}
                  onClick={() => setStatusFilter(tab)}
                  className="h-11 px-5 rounded-2xl font-black uppercase text-[10px] tracking-widest"
                >
                  {tab}
                </Button>
              ))}
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="py-32 text-center space-y-4">
              <Loader2 className="animate-spin h-10 w-10 text-blue-600 mx-auto" />
              <p className="text-slate-300 font-black uppercase text-xs tracking-[0.5em]">Synchronizing Ledger...</p>
            </div>
          ) : filteredPayouts.length === 0 ? (
            <div className="text-center py-32 space-y-6">
              <div className="bg-slate-50 h-24 w-24 rounded-[32px] flex items-center justify-center mx-auto text-slate-200 shadow-inner">
                <IndianRupee className="h-12 w-12" />
              </div>
              <div className="space-y-1">
                <p className="text-slate-400 font-black uppercase text-xs tracking-widest">No financial records detected</p>
                <p className="text-slate-300 text-[10px] font-medium uppercase">Try a different search term or check back later</p>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50/80">
                  <TableRow className="border-slate-100 hover:bg-transparent">
                    <TableHead className="px-8 py-5 font-black uppercase text-[10px] tracking-[0.2em] text-slate-400">
                      Transaction Details
                    </TableHead>
                    <TableHead className="font-black uppercase text-[10px] tracking-[0.2em] text-slate-400">
                      Business Partner
                    </TableHead>
                    <TableHead className="font-black uppercase text-[10px] tracking-[0.2em] text-slate-400">
                      Net Amount
                    </TableHead>
                    <TableHead className="font-black uppercase text-[10px] tracking-[0.2em] text-slate-400 text-center">
                      Current Status
                    </TableHead>
                    <TableHead className="text-right pr-8 font-black uppercase text-[10px] tracking-[0.2em] text-slate-400">
                      Settlement / Proof
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPayouts.map((payout: any) => {
                    const isPending = ['Requested', 'Pending', 'Processing'].includes(String(payout.status || ''));
                    const isPaid = ['Paid', 'Completed', 'Approved'].includes(String(payout.status || ''));
                    const isRejected = payout.status === 'Rejected';

                    return (
                      <TableRow key={payout.id} className="hover:bg-slate-50/50 transition-colors border-slate-100 group">
                        <TableCell className="px-8 py-6">
                          <div className="flex flex-col">
                            <span className="text-[11px] font-black text-blue-600 uppercase tracking-widest mb-1 flex items-center gap-1.5">
                              <span className="h-1.5 w-1.5 bg-blue-600 rounded-full animate-pulse" />
                              ID: {String(payout.id).slice(0, 10).toUpperCase()}
                            </span>
                            <span className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-2">
                              <Clock className="h-3 w-3" />
                              {payout.requestedAt ? format(new Date(payout.requestedAt), 'dd MMM yyyy, HH:mm') : 'Recent'}
                            </span>
                            {payout.paymentTransactionId && (
                              <span className="text-[11px] font-mono font-bold text-indigo-700 mt-1">
                                Txn: {payout.paymentTransactionId}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="font-black text-slate-900 text-sm">{payout.candidateName}</div>
                          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-tight mt-1 bg-slate-100 w-fit px-2 py-0.5 rounded-lg border border-slate-200">
                            {payout.method} • {payout.accountDetails || payout.upiId}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="text-xl font-black text-slate-900 flex items-baseline gap-1">
                            <span className="text-sm font-bold text-slate-400">₹</span>
                            {Number(payout.amount || 0).toLocaleString('en-IN')}
                          </div>
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            className={cn(
                              'rounded-full px-4 py-1.5 font-black text-[9px] uppercase tracking-widest border-none shadow-sm',
                              isPaid
                                ? 'bg-emerald-100 text-emerald-700'
                                : isRejected
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-amber-100 text-amber-700'
                            )}
                          >
                            <span className="flex items-center gap-1.5">
                              {isPaid ? (
                                <CheckCircle2 className="h-3 w-3" />
                              ) : isRejected ? (
                                <XCircle className="h-3 w-3" />
                              ) : (
                                <Clock className="h-3 w-3" />
                              )}
                              {payout.status}
                            </span>
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right pr-8">
                          <div className="flex items-center justify-end gap-2">
                            {payout.paymentProofUrl && (
                              <a
                                href={payout.paymentProofUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 font-black text-[10px] uppercase hover:bg-indigo-100"
                              >
                                Proof <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                            {isPending && (
                              <Button
                                size="sm"
                                onClick={() => {
                                  setSettleModal(payout);
                                  setTxnIdInput(payout.paymentTransactionId || '');
                                  setProofUrlInput(payout.paymentProofUrl || '');
                                  setAdminNoteInput(payout.adminNote || '');
                                }}
                                className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[10px] uppercase"
                              >
                                Process / Pay
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
        <CardFooter className="bg-slate-50 p-10 flex justify-between border-t border-slate-100">
          <div className="flex items-center gap-3 text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">
            <AlertCircle className="h-4 w-4" />
            Atomic Double-Deduction Protected Ledger
          </div>
          <p className="text-[10px] font-black text-slate-300 uppercase tracking-[0.5em]">
            JobConnect Pro Financial Operations
          </p>
        </CardFooter>
      </Card>

      {/* Settlement Dialog */}
      <Dialog open={Boolean(settleModal)} onOpenChange={(open) => !open && setSettleModal(null)}>
        <DialogContent className="max-w-lg rounded-3xl p-6 sm:p-8">
          {settleModal && (
            <div className="space-y-5">
              <DialogHeader>
                <DialogTitle className="text-xl font-black text-slate-900 uppercase">
                  Settle Withdrawal — ₹{Number(settleModal.amount || 0).toLocaleString('en-IN')}
                </DialogTitle>
                <DialogDescription className="font-bold text-slate-600">
                  Partner: {settleModal.candidateName} ({settleModal.accountDetails || settleModal.upiId})
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase text-slate-700">
                    Payment Transaction / UTR ID *
                  </Label>
                  <Input
                    value={txnIdInput}
                    onChange={(e) => setTxnIdInput(e.target.value)}
                    placeholder="e.g. UTR50981234567"
                    className="h-11 rounded-xl font-mono font-bold"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase text-slate-700">
                    Payment Proof Screenshot (Upload or URL)
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      value={proofUrlInput}
                      onChange={(e) => setProofUrlInput(e.target.value)}
                      placeholder="https://... or upload screenshot"
                      className="h-11 rounded-xl font-bold"
                    />
                    <label className="inline-flex items-center justify-center px-4 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 font-black text-xs cursor-pointer shrink-0">
                      {uploadingProof ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4 mr-1.5" />}
                      Upload
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUploadProof(f);
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase text-slate-700">Admin Note (Optional)</Label>
                  <Input
                    value={adminNoteInput}
                    onChange={(e) => setAdminNoteInput(e.target.value)}
                    placeholder="Paid via IMPS / UPI"
                    className="h-11 rounded-xl font-bold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={settling}
                    onClick={() => handleSettle('Rejected')}
                    className="h-12 rounded-xl border-2 border-rose-200 text-rose-700 font-black uppercase text-xs"
                  >
                    Reject Request
                  </Button>
                  <Button
                    type="button"
                    disabled={settling}
                    onClick={() => handleSettle('Paid')}
                    className="h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase text-xs"
                  >
                    {settling ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Mark Paid & Complete'}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SummaryCard({ label, val, color, sub }: any) {
  return (
    <Card className="border-none shadow-sm rounded-[32px] bg-white p-8 group hover:shadow-xl transition-all duration-500">
      <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em] mb-3">{label}</p>
      <h4 className={cn('text-3xl font-black tracking-tighter', color)}>{val}</h4>
      <p className="text-[9px] font-bold text-slate-300 uppercase mt-4 tracking-widest">{sub}</p>
    </Card>
  );
}
