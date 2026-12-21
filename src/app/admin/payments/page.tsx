'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  collection,
  doc,
  setDoc,
  query,
  limit,
} from 'firebase/firestore';
import { useFirestore, useUser, useStorage, useCollection, useDoc } from '@/firebase';
import { uploadMediaFile } from '@/lib/upload-media';
import { adminSettleWithdrawal } from '@/lib/referral-system';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  IndianRupee,
  Download,
  CheckCircle2,
  XCircle,
  Clock,
  CreditCard,
  Loader2,
  Percent,
  Save,
  QrCode,
  Upload,
  Zap,
  ArrowRight,
  Receipt,
  Wallet,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

export default function AdminPaymentsPage() {
  const db = useFirestore();
  const storage = useStorage();
  const { user } = useUser();
  const { toast } = useToast();

  const payoutsRef = useMemo(
    () => (db ? query(collection(db, 'payouts'), limit(200)) : null),
    [db]
  );
  const { data: rawPayouts, loading: payoutsLoading } = useCollection<any>(payoutsRef);

  const txnsRef = useMemo(
    () => (db ? query(collection(db, 'transactions'), limit(200)) : null),
    [db]
  );
  const { data: rawTransactions, loading: txnsLoading } = useCollection<any>(txnsRef);

  const gatewaysRef = useMemo(() => (db ? collection(db, 'payment_gateways') : null), [db]);
  const { data: liveGateways } = useCollection<any>(gatewaysRef);

  const paymentConfigRef = useMemo(() => (db ? doc(db, 'site_settings', 'payment_config') : null), [db]);
  const { data: livePaymentConfig } = useDoc<any>(paymentConfigRef);

  const [commissionPercent, setCommissionPercent] = useState('10');
  const [defaultTrainingFee, setDefaultTrainingFee] = useState('1000');
  const [firstWithdrawalMin, setFirstWithdrawalMin] = useState('20000');
  const [minWithdrawalAmount, setMinWithdrawalAmount] = useState('500');
  const [upiId, setUpiId] = useState('');
  const [upiMerchantName, setUpiMerchantName] = useState('JobConnect Pro AI');
  const [upiQrUrl, setUpiQrUrl] = useState('');
  const [paymentInstructions, setPaymentInstructions] = useState('');

  const [savingConfig, setSavingConfig] = useState(false);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [togglingGw, setTogglingGw] = useState<string | null>(null);

  useEffect(() => {
    if (livePaymentConfig) {
      if (livePaymentConfig.commissionPercent !== undefined)
        setCommissionPercent(String(livePaymentConfig.commissionPercent));
      if (livePaymentConfig.defaultTrainingFee !== undefined)
        setDefaultTrainingFee(String(livePaymentConfig.defaultTrainingFee));
      if (livePaymentConfig.firstWithdrawalMin !== undefined)
        setFirstWithdrawalMin(String(livePaymentConfig.firstWithdrawalMin));
      if (livePaymentConfig.minWithdrawalAmount !== undefined)
        setMinWithdrawalAmount(String(livePaymentConfig.minWithdrawalAmount));
      if (livePaymentConfig.upiId !== undefined) setUpiId(livePaymentConfig.upiId || '');
      if (livePaymentConfig.upiMerchantName !== undefined)
        setUpiMerchantName(livePaymentConfig.upiMerchantName || 'JobConnect Pro AI');
      if (livePaymentConfig.upiQrUrl !== undefined) setUpiQrUrl(livePaymentConfig.upiQrUrl || '');
      if (livePaymentConfig.paymentInstructions !== undefined)
        setPaymentInstructions(livePaymentConfig.paymentInstructions || '');
    }
  }, [livePaymentConfig]);

  const payouts = useMemo(() => {
    if (!rawPayouts) return [];
    return [...rawPayouts].sort(
      (a, b) => Date.parse(String(b.requestedAt || '')) - Date.parse(String(a.requestedAt || ''))
    );
  }, [rawPayouts]);

  const transactions = useMemo(() => {
    if (!rawTransactions) return [];
    return [...rawTransactions].sort(
      (a, b) => Date.parse(String(b.createdAt || '')) - Date.parse(String(a.createdAt || ''))
    );
  }, [rawTransactions]);

  const stats = useMemo(() => {
    const pendingList = payouts.filter((p) => ['Requested', 'Pending', 'Processing'].includes(p.status));
    const paidList = payouts.filter((p) => ['Paid', 'Completed', 'Approved'].includes(p.status));

    const totalPending = pendingList.reduce((acc, p) => acc + Number(p.amount || 0), 0);
    const totalPaidOut = paidList.reduce((acc, p) => acc + Number(p.amount || 0), 0);

    const totalRevenue = transactions
      .filter((t) => {
        const st = String(t.status || '').toLowerCase();
        const tp = String(t.type || '').toLowerCase();
        return ['success', 'paid', 'completed', 'verified'].includes(st) && tp !== 'payout';
      })
      .reduce((acc, t) => acc + Number(t.amount || 0), 0);

    const activeGatewaysCount = (liveGateways || []).filter((g: any) => Boolean(g.enabled)).length;

    return {
      totalPending,
      pendingCount: pendingList.length,
      totalPaidOut,
      paidCount: paidList.length,
      totalRevenue,
      txnCount: transactions.length,
      activeGatewaysCount,
    };
  }, [payouts, transactions, liveGateways]);

  const handleSavePaymentConfig = async () => {
    if (!db) return;
    const comm = Math.max(0, Math.min(100, Number(commissionPercent) || 0));
    const fee = Math.max(0, Number(defaultTrainingFee) || 0);
    const firstMin = Math.max(0, Number(firstWithdrawalMin) || 0);
    const regMin = Math.max(0, Number(minWithdrawalAmount) || 0);

    setSavingConfig(true);
    const nowIso = new Date().toISOString();
    try {
      await setDoc(
        doc(db, 'site_settings', 'payment_config'),
        {
          commissionPercent: comm,
          defaultTrainingFee: fee,
          firstWithdrawalMin: firstMin,
          minWithdrawalAmount: regMin,
          upiEnabled: Boolean(upiId.trim() || upiQrUrl.trim()),
          upiId: upiId.trim(),
          upiMerchantName: upiMerchantName.trim() || 'JobConnect Pro AI',
          upiQrUrl: upiQrUrl.trim(),
          paymentInstructions: paymentInstructions.trim(),
          updatedAt: nowIso,
          updatedBy: user?.email || 'Admin',
        },
        { merge: true }
      );

      if (upiId.trim() || upiQrUrl.trim()) {
        await setDoc(
          doc(db, 'payment_gateways', 'upi_direct'),
          {
            id: 'upi_direct',
            name: 'Direct UPI / QR',
            label: 'Direct UPI & QR Code',
            enabled: true,
            mode: 'live',
            upiId: upiId.trim(),
            merchantId: upiMerchantName.trim() || 'JobConnect Pro AI',
            qrUrl: upiQrUrl.trim(),
            instructions: paymentInstructions.trim(),
            updatedAt: nowIso,
            updatedBy: user?.email || 'Admin',
          },
          { merge: true }
        );
      }

      toast({
        title: 'ग्लोबल पेमेंट सेटिंग लाइव हो गई!',
        description: `Training Fee ₹${fee.toLocaleString()}, Commission ${comm}%, और Withdrawal Limits तुरंत पूरे प्लेटफॉर्म पर लागू हो गए हैं।`,
      });
    } catch (err) {
      console.error('Error saving payment config:', err);
      toast({ title: 'Save Failed', description: 'Firestore write failed.', variant: 'destructive' });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleToggleGatewayLive = async (gw: any, nextEnabled: boolean) => {
    if (!db) return;
    setTogglingGw(gw.id);
    try {
      await setDoc(
        doc(db, 'payment_gateways', gw.id),
        {
          enabled: nextEnabled,
          updatedAt: new Date().toISOString(),
          updatedBy: user?.email || 'Admin',
        },
        { merge: true }
      );
      toast({
        title: `${gw.name || gw.id} ${nextEnabled ? 'LIVE ON' : 'OFF'}`,
        description: 'चेकआउट और एप्लिकेशन फॉर्म पर तुरंत अपडेट हो गया।',
      });
    } catch (err) {
      console.error('Gateway toggle error:', err);
      toast({ title: 'Toggle Failed', variant: 'destructive' });
    } finally {
      setTogglingGw(null);
    }
  };

  const handleUploadQr = async (file: File) => {
    setUploadingQr(true);
    try {
      const url = await uploadMediaFile(storage, `payment-qr/global-upi/${Date.now()}_${file.name}`, file);
      setUpiQrUrl(url);
      toast({ title: 'UPI QR Uploaded!', description: 'अब Save Global Payment Settings पर क्लिक करें।' });
    } catch (err) {
      console.error('QR upload error:', err);
      toast({ title: 'QR Upload Failed', variant: 'destructive' });
    } finally {
      setUploadingQr(false);
    }
  };

  const handleProcessPayout = async (payout: any, action: 'Paid' | 'Rejected') => {
    if (!db || !user) return;
    setProcessingId(payout.id);
    const res = await adminSettleWithdrawal(db, {
      payoutId: payout.id,
      action,
      adminUid: user.uid,
      adminEmail: user.email || 'Admin',
      paymentTransactionId: action === 'Paid' ? `PAY_${Date.now().toString(36).toUpperCase()}` : undefined,
    });
    setProcessingId(null);
    if (res.ok) {
      toast({
        title: action === 'Paid' ? 'Payout Marked Paid!' : 'Payout Rejected',
        description: `₹${Number(payout.amount || 0).toLocaleString()} updated live for ${payout.candidateName || 'Agent'}.`,
      });
    } else {
      toast({ title: 'Payout Action Failed', description: res.error, variant: 'destructive' });
    }
  };

  const handleExportLedgerCsv = () => {
    const rows = [
      ['Record Type', 'ID', 'User', 'Method/Gateway', 'Amount (INR)', 'Status', 'Date'],
      ...transactions.map((t: any) => [
        t.type || 'Payment',
        t.transactionId || t.id,
        `"${String(t.userName || t.userId || '').replace(/"/g, '""')}"`,
        t.gateway || t.paymentMethod || 'UPI',
        Number(t.amount || 0),
        t.status || 'Success',
        t.createdAt ? format(new Date(t.createdAt), 'dd MMM yyyy hh:mm a') : '',
      ]),
      ...payouts.map((p: any) => [
        'Payout Request',
        p.id,
        `"${String(p.candidateName || p.candidateUid || '').replace(/"/g, '""')}"`,
        p.method || 'Bank Transfer',
        Number(p.amount || 0),
        p.status || 'Requested',
        p.requestedAt ? format(new Date(p.requestedAt), 'dd MMM yyyy hh:mm a') : '',
      ]),
    ];

    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `jobconnect-live-ledger-${format(new Date(), 'yyyy-MM-dd')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast({ title: 'CSV Ledger Downloaded!', description: 'लाइव फाइनेंस रिपोर्ट डाउनलोड हो गई है।' });
  };

  return (
    <div className="space-y-8 pb-20 max-w-7xl mx-auto animate-in fade-in duration-500">
      <div className="box-3d-emerald rounded-[36px] p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <Badge className="bg-emerald-600 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-widest">
            LIVE GLOBAL FINANCE ENGINE
          </Badge>
          <h1 className="text-3xl sm:text-5xl font-black text-slate-950 uppercase tracking-tight leading-none">
            Payments &amp; Payouts
          </h1>
          <p className="text-slate-700 font-bold text-sm sm:text-base max-w-2xl">
            यहां जो भी पेमेंट फीस, UPI QR, कमीशन %, या विड्रॉल लिमिट सेट करेंगे वह तुरंत Agent Wallet, Checkout और Job Form पर लाइव हो जाएगा।
          </p>
        </div>

        <div className="flex flex-wrap gap-3 shrink-0">
          <Button
            onClick={handleExportLedgerCsv}
            variant="outline"
            className="h-12 px-5 rounded-2xl border-2 border-emerald-300 bg-white hover:bg-emerald-50 font-black uppercase text-xs text-emerald-900"
          >
            <Download className="h-4 w-4 mr-2" /> Export Live CSV
          </Button>
          <Button asChild className="btn-3d-primary h-12 px-6 rounded-2xl text-white font-black uppercase text-xs">
            <Link href="/admin/gateways">
              Configure Gateways <ArrowRight className="h-4 w-4 ml-2" />
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <Card className="box-3d-sky rounded-3xl p-6 bg-white">
          <p className="text-[11px] font-black uppercase text-sky-700">Live Revenue Collected</p>
          <p className="text-3xl font-black text-slate-950 mt-1">₹ {stats.totalRevenue.toLocaleString()}</p>
          <p className="text-xs font-bold text-slate-500 mt-1">{stats.txnCount} live transactions</p>
        </Card>
        <Card className="box-3d-orange rounded-3xl p-6 bg-white">
          <p className="text-[11px] font-black uppercase text-orange-700">Pending Payouts</p>
          <p className="text-3xl font-black text-orange-950 mt-1">₹ {stats.totalPending.toLocaleString()}</p>
          <p className="text-xs font-bold text-slate-500 mt-1">{stats.pendingCount} requests waiting</p>
        </Card>
        <Card className="box-3d-emerald rounded-3xl p-6 bg-white">
          <p className="text-[11px] font-black uppercase text-emerald-700">Total Paid to Agents</p>
          <p className="text-3xl font-black text-emerald-950 mt-1">₹ {stats.totalPaidOut.toLocaleString()}</p>
          <p className="text-xs font-bold text-slate-500 mt-1">{stats.paidCount} completed payouts</p>
        </Card>
        <Card className="box-3d-lavender rounded-3xl p-6 bg-white">
          <p className="text-[11px] font-black uppercase text-indigo-700">Active Live Gateways</p>
          <p className="text-3xl font-black text-indigo-950 mt-1">{stats.activeGatewaysCount}</p>
          <p className="text-xs font-bold text-slate-500 mt-1">Synced to Checkout &amp; Apply Form</p>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8">
          <Tabs defaultValue="payouts" className="space-y-5">
            <TabsList className="bg-white border-2 border-sky-200 p-1.5 rounded-2xl h-auto grid grid-cols-2 gap-2">
              <TabsTrigger
                value="payouts"
                className="rounded-xl py-3 font-black uppercase text-xs data-[state=active]:bg-sky-600 data-[state=active]:text-white"
              >
                <Wallet className="h-4 w-4 mr-2" /> Agent Payout Requests ({payouts.length})
              </TabsTrigger>
              <TabsTrigger
                value="transactions"
                className="rounded-xl py-3 font-black uppercase text-xs data-[state=active]:bg-emerald-600 data-[state=active]:text-white"
              >
                <Receipt className="h-4 w-4 mr-2" /> Live Payment Ledger ({transactions.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="payouts">
              <Card className="box-3d-sky rounded-[32px] border-2 bg-white overflow-hidden">
                <CardHeader className="bg-sky-50/70 p-6 border-b-2 border-white">
                  <CardTitle className="text-xl font-black text-slate-950 uppercase">
                    Agent Withdrawal Queue
                  </CardTitle>
                  <CardDescription className="text-xs font-bold text-slate-600">
                    Approve करते ही Agent का Wallet Balance और Withdrawal History लाइव अपडेट हो जाएगा
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-0 overflow-x-auto">
                  {payoutsLoading ? (
                    <div className="p-16 text-center">
                      <Loader2 className="h-10 w-10 animate-spin text-sky-600 mx-auto" />
                    </div>
                  ) : payouts.length === 0 ? (
                    <div className="p-16 text-center space-y-2">
                      <Clock className="h-10 w-10 text-slate-400 mx-auto" />
                      <p className="font-black text-slate-700 uppercase text-sm">कोई विड्रॉल रिक्वेस्ट नहीं है</p>
                    </div>
                  ) : (
                    <Table>
                      <TableHeader className="bg-slate-50">
                        <TableRow>
                          <TableHead className="font-black uppercase text-[10px]">Agent &amp; Account</TableHead>
                          <TableHead className="font-black uppercase text-[10px]">Amount</TableHead>
                          <TableHead className="font-black uppercase text-[10px]">Status</TableHead>
                          <TableHead className="text-right font-black uppercase text-[10px]">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {payouts.map((p: any) => {
                          const isPending = ['Requested', 'Pending', 'Processing'].includes(p.status);
                          return (
                            <TableRow key={p.id}>
                              <TableCell>
                                <p className="font-black text-slate-950 text-sm">{p.candidateName || 'Agent'}</p>
                                <p className="text-xs font-bold text-slate-600">{p.accountDetails || p.upiId || 'Bank'}</p>
                                <p className="text-[10px] font-bold text-slate-400">
                                  {p.requestedAt ? format(new Date(p.requestedAt), 'dd MMM yyyy • hh:mm a') : ''}
                                </p>
                              </TableCell>
                              <TableCell className="font-black text-lg text-slate-950 whitespace-nowrap">
                                ₹ {Number(p.amount || 0).toLocaleString()}
                              </TableCell>
                              <TableCell>
                                <Badge
                                  className={cn(
                                    'rounded-full px-3 py-1 font-black text-[10px] uppercase border-none',
                                    p.status === 'Paid'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : p.status === 'Rejected'
                                      ? 'bg-rose-100 text-rose-800'
                                      : 'bg-amber-100 text-amber-800'
                                  )}
                                >
                                  {p.status}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right whitespace-nowrap">
                                {isPending ? (
                                  <div className="inline-flex items-center gap-2">
                                    <Button
                                      size="sm"
                                      disabled={processingId === p.id}
                                      onClick={() => handleProcessPayout(p, 'Paid')}
                                      className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-[11px] uppercase"
                                    >
                                      {processingId === p.id ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                      ) : (
                                        <>
                                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Mark Paid
                                        </>
                                      )}
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      disabled={processingId === p.id}
                                      onClick={() => handleProcessPayout(p, 'Rejected')}
                                      className="border-rose-200 text-rose-700 hover:bg-rose-50 rounded-xl font-black text-[11px] uppercase"
                                    >
                                      <XCircle className="h-3.5 w-3.5 mr-1" /> Reject
                                    </Button>
                                  </div>
                                ) : (
                                  <span className="text-[11px] font-black uppercase text-slate-400">
                                    {p.status === 'Paid' ? 'Settled' : 'Closed'}
                                  </span>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="transactions">
              <Card className="box-3d-emerald rounded-[32px] border-2 bg-white overflow-hidden">
                <CardHeader className="bg-emerald-50/70 p-6 border-b-2 border-white">
                  <CardTitle className="text-xl font-black text-slate-950 uppercase">
                    Real-Time Payment Transactions
                  </CardTitle>
                  <CardDescription className="text-xs font-bold text-slate-600">
                    Training Fee, Subscription Checkout और Payouts का पूरा लाइव लेजर
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-0 overflow-x-auto">
                  {txnsLoading ? (
                    <div className="p-16 text-center">
                      <Loader2 className="h-10 w-10 animate-spin text-emerald-600 mx-auto" />
                    </div>
                  ) : transactions.length === 0 ? (
                    <div className="p-16 text-center space-y-2">
                      <CreditCard className="h-10 w-10 text-slate-400 mx-auto" />
                      <p className="font-black text-slate-700 uppercase text-sm">अभी कोई ट्रांजैक्शन रिकॉर्ड नहीं है</p>
                    </div>
                  ) : (
                    <Table>
                      <TableHeader className="bg-slate-50">
                        <TableRow>
                          <TableHead className="font-black uppercase text-[10px]">User &amp; Description</TableHead>
                          <TableHead className="font-black uppercase text-[10px]">Gateway / UTR</TableHead>
                          <TableHead className="font-black uppercase text-[10px]">Amount</TableHead>
                          <TableHead className="text-right font-black uppercase text-[10px]">Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {transactions.map((t: any) => (
                          <TableRow key={t.id}>
                            <TableCell>
                              <p className="font-black text-slate-950 text-sm">
                                {t.userName || t.planName || 'Platform Payment'}
                              </p>
                              <p className="text-xs font-bold text-slate-600">
                                {t.title || t.planName || t.type || 'Transaction'}
                              </p>
                              <p className="text-[10px] font-bold text-slate-400">
                                {t.createdAt ? format(new Date(t.createdAt), 'dd MMM yyyy • hh:mm a') : ''}
                              </p>
                            </TableCell>
                            <TableCell>
                              <Badge className="bg-sky-100 text-sky-900 border-none font-black text-[10px] uppercase">
                                {t.gateway || t.paymentMethod || 'UPI'}
                              </Badge>
                              {(t.utrNumber || t.transactionId) && (
                                <p className="text-[11px] font-mono font-bold text-slate-600 mt-1">
                                  Ref: {t.utrNumber || t.transactionId}
                                </p>
                              )}
                            </TableCell>
                            <TableCell className="font-black text-base text-slate-950 whitespace-nowrap">
                              ₹ {Number(t.amount || 0).toLocaleString()}
                            </TableCell>
                            <TableCell className="text-right">
                              <Badge className="bg-emerald-100 text-emerald-800 border-none font-black text-[10px] uppercase">
                                {t.status || 'Success'}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        <div className="lg:col-span-4 space-y-6">
          <Card className="box-3d-lavender rounded-[32px] border-2 bg-white overflow-hidden">
            <CardHeader className="bg-indigo-50/80 p-6 border-b-2 border-white">
              <CardTitle className="text-lg font-black text-slate-950 uppercase flex items-center gap-2">
                <IndianRupee className="h-5 w-5 text-indigo-600" /> Global Payment Settings
              </CardTitle>
              <CardDescription className="text-xs font-bold text-slate-600">
                पूरे प्लेटफॉर्म पर लाइव फीस, कमीशन और विड्रॉल नियम
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-black uppercase text-slate-700 flex items-center gap-1">
                    <Percent className="h-3.5 w-3.5 text-indigo-600" /> Commission %
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={commissionPercent}
                    onChange={(e) => setCommissionPercent(e.target.value)}
                    className="h-11 rounded-xl border-2 border-indigo-200 font-black"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-black uppercase text-slate-700">Training Fee (₹)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={defaultTrainingFee}
                    onChange={(e) => setDefaultTrainingFee(e.target.value)}
                    className="h-11 rounded-xl border-2 border-sky-200 font-black"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-black uppercase text-slate-700">1st Withdraw Min (₹)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={firstWithdrawalMin}
                    onChange={(e) => setFirstWithdrawalMin(e.target.value)}
                    className="h-11 rounded-xl border-2 border-amber-200 font-black"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-black uppercase text-slate-700">Next Withdraw Min (₹)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={minWithdrawalAmount}
                    onChange={(e) => setMinWithdrawalAmount(e.target.value)}
                    className="h-11 rounded-xl border-2 border-emerald-200 font-black"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[11px] font-black uppercase text-slate-700">Live Official UPI ID</Label>
                <Input
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="business@okaxis"
                  className="h-11 rounded-xl border-2 border-emerald-200 font-bold"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[11px] font-black uppercase text-slate-700">Merchant Name</Label>
                <Input
                  value={upiMerchantName}
                  onChange={(e) => setUpiMerchantName(e.target.value)}
                  placeholder="JobConnect Pro AI"
                  className="h-11 rounded-xl border-2 border-slate-200 font-bold"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-[11px] font-black uppercase text-slate-700">Live UPI QR Image</Label>
                <div className="flex items-center gap-3 p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200">
                  {upiQrUrl ? (
                    <img
                      src={upiQrUrl}
                      alt="Global UPI QR"
                      referrerPolicy="no-referrer"
                      className="h-14 w-14 rounded-lg object-contain bg-white border border-emerald-200"
                    />
                  ) : (
                    <div className="h-14 w-14 rounded-lg bg-white border border-emerald-200 flex items-center justify-center text-emerald-500">
                      <QrCode className="h-6 w-6" />
                    </div>
                  )}
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black uppercase cursor-pointer">
                    {uploadingQr ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                    <span>{uploadingQr ? 'Uploading...' : 'Upload QR'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadQr(f);
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[11px] font-black uppercase text-slate-700">Payment Instructions</Label>
                <Input
                  value={paymentInstructions}
                  onChange={(e) => setPaymentInstructions(e.target.value)}
                  placeholder="पेमेंट के बाद UTR नंबर जरूर सबमिट करें"
                  className="h-11 rounded-xl border-2 border-slate-200 font-semibold text-xs"
                />
              </div>

              <Button
                onClick={handleSavePaymentConfig}
                disabled={savingConfig}
                className="btn-3d-primary w-full h-12 rounded-xl text-white font-black uppercase text-xs tracking-wider"
              >
                {savingConfig ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                Save Global Payment Settings
              </Button>
            </CardContent>
          </Card>

          <Card className="box-3d-sky rounded-[32px] border-2 bg-white overflow-hidden">
            <CardHeader className="bg-sky-50/80 p-6 border-b-2 border-white">
              <CardTitle className="text-lg font-black text-slate-950 uppercase flex items-center gap-2">
                <Zap className="h-5 w-5 text-sky-600" /> Live Payment Gateways
              </CardTitle>
              <CardDescription className="text-xs font-bold text-slate-600">
                ऑन/ऑफ करते ही Checkout पर तुरंत लाइव बदलेगा
              </CardDescription>
            </CardHeader>
            <CardContent className="p-5 space-y-3">
              {(!liveGateways || liveGateways.length === 0) ? (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-center space-y-2">
                  <p className="text-xs font-black text-amber-900">अभी कोई पेमेंट गेटवे कॉन्फ़िगर नहीं है</p>
                  <Button asChild size="sm" className="bg-sky-600 text-white rounded-xl font-black text-[11px] uppercase">
                    <Link href="/admin/gateways">Setup Gateways Now</Link>
                  </Button>
                </div>
              ) : (
                liveGateways.map((gw: any) => (
                  <div
                    key={gw.id}
                    className="flex items-center justify-between p-3.5 rounded-2xl bg-sky-50/60 border border-sky-200"
                  >
                    <div>
                      <p className="font-black text-sm text-slate-950">{gw.name || gw.id}</p>
                      <p className="text-[10px] font-bold text-slate-500 uppercase">
                        {gw.mode === 'test' ? 'Test Mode' : 'Live Mode'}
                      </p>
                    </div>
                    <Switch
                      checked={Boolean(gw.enabled)}
                      disabled={togglingGw === gw.id}
                      onCheckedChange={(v) => handleToggleGatewayLive(gw, v)}
                    />
                  </div>
                ))
              )}

              <Button
                asChild
                variant="outline"
                className="w-full h-11 rounded-xl border-2 border-sky-200 text-sky-900 font-black uppercase text-xs"
              >
                <Link href="/admin/gateways">Manage Keys, QR &amp; Links →</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
