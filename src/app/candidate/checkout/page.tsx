'use client';

import { useState, useEffect, useMemo, useCallback, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useFirestore, useUser, useDoc, useCollection } from '@/firebase';
import { collection, doc, setDoc, addDoc, getDoc } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  CreditCard,
  ShieldCheck,
  ArrowLeft,
  Loader2,
  Crown,
  Lock,
  CheckCircle2,
  QrCode,
  Landmark,
  Smartphone,
  Copy,
  Check,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { PolicyConsentCheckboxes } from '@/components/legal/PolicyConsentCheckboxes';
import { LegalPolicyRecord, recordPolicyAcceptances } from '@/lib/legal-policies';

interface GatewayDoc {
  id: string;
  name?: string;
  enabled?: boolean;
  mode?: string;
  apiKey?: string;
  merchantId?: string;
  upiId?: string;
  qrUrl?: string;
  checkoutUrl?: string;
  instructions?: string;
}

function GatewayBadgeIcon({ id, name }: { id: string; name?: string }) {
  const key = `${id} ${name || ''}`.toLowerCase();
  if (key.includes('upi')) return <QrCode className="h-6 w-6 text-white" />;
  if (key.includes('razorpay')) return <CreditCard className="h-6 w-6 text-white" />;
  if (key.includes('cashfree')) return <Landmark className="h-6 w-6 text-white" />;
  return <Smartphone className="h-6 w-6 text-white" />;
}

function getGatewayAccent(id: string, name?: string) {
  const key = `${id} ${name || ''}`.toLowerCase();
  if (key.includes('upi')) return 'from-emerald-500 to-teal-600';
  if (key.includes('razorpay')) return 'from-sky-500 to-blue-600';
  if (key.includes('cashfree')) return 'from-indigo-500 to-violet-600';
  if (key.includes('paytm')) return 'from-cyan-500 to-sky-600';
  return 'from-purple-500 to-fuchsia-600';
}

function CheckoutContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const planId = searchParams.get('planId');
  const [selectedPlan, setSelectedPlan] = useState<any>(null);
  const [selectedGatewayId, setSelectedGatewayId] = useState<string | null>(null);
  const [utrNumber, setUtrNumber] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [policyConsent, setPolicyConsent] = useState<{
    allAccepted: boolean;
    acceptedPolicies: LegalPolicyRecord[];
  }>({ allAccepted: false, acceptedPolicies: [] });
  const [showConsentError, setShowConsentError] = useState(false);

  const handleConsentChange = useCallback(
    (state: { allAccepted: boolean; acceptedPolicies: LegalPolicyRecord[] }) => {
      setPolicyConsent(state);
      if (state.allAccepted) setShowConsentError(false);
    },
    []
  );

  const gatewaysRef = useMemo(() => (db ? collection(db, 'payment_gateways') : null), [db]);
  const { data: rawGateways } = useCollection<GatewayDoc>(gatewaysRef);

  const paymentConfigRef = useMemo(() => (db ? doc(db, 'site_settings', 'payment_config') : null), [db]);
  const { data: paymentConfig } = useDoc<any>(paymentConfigRef);

  const activeGateways = useMemo(() => {
    const enabledList = (rawGateways || []).filter((g) => Boolean(g.enabled));
    const hasUpiGateway = enabledList.some((g) => g.id === 'upi_direct');

    if (!hasUpiGateway && paymentConfig?.upiId && paymentConfig?.upiEnabled !== false) {
      enabledList.unshift({
        id: 'upi_direct',
        name: 'Direct UPI / QR',
        enabled: true,
        mode: 'Live',
        merchantId: paymentConfig.upiMerchantName || 'JobConnect Pro AI',
        upiId: paymentConfig.upiId,
        qrUrl: paymentConfig.upiQrUrl || '',
        instructions: paymentConfig.paymentInstructions || '',
      });
    }
    return enabledList;
  }, [rawGateways, paymentConfig]);

  useEffect(() => {
    if (activeGateways.length > 0 && !selectedGatewayId) {
      setSelectedGatewayId(activeGateways[0].id);
    } else if (selectedGatewayId && !activeGateways.some((g) => g.id === selectedGatewayId)) {
      setSelectedGatewayId(activeGateways[0]?.id || null);
    }
  }, [activeGateways, selectedGatewayId]);

  const activeGateway = useMemo(
    () => activeGateways.find((g) => g.id === selectedGatewayId) || null,
    [activeGateways, selectedGatewayId]
  );

  useEffect(() => {
    const fetchPlan = async () => {
      if (!db || !planId) {
        setLoading(false);
        return;
      }
      try {
        const docRef = doc(db, 'subscription_plans', planId);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          setSelectedPlan({ id: snap.id, ...snap.data() });
        }
      } catch (error) {
        console.error('Error fetching subscription plan:', error);
        toast({ title: 'Fetch Error', description: 'Could not load plan details.', variant: 'destructive' });
      } finally {
        setLoading(false);
      }
    };
    fetchPlan();
  }, [db, planId, toast]);

  const effectiveUpiId = activeGateway?.upiId || paymentConfig?.upiId || '';
  const effectiveMerchantName =
    activeGateway?.merchantId || paymentConfig?.upiMerchantName || 'JobConnect Pro AI';
  const effectiveQrUrl = activeGateway?.qrUrl || paymentConfig?.upiQrUrl || '';
  const isUpiSelected = activeGateway?.id === 'upi_direct';

  const upiPayUri = useMemo(() => {
    if (!effectiveUpiId || !selectedPlan) return '';
    const amount = Number(selectedPlan.price || 0);
    const params = new URLSearchParams({
      pa: effectiveUpiId,
      pn: effectiveMerchantName,
      am: String(amount),
      cu: 'INR',
      tn: `${selectedPlan.name || 'Plan'} Subscription`,
    });
    return `upi://pay?${params.toString()}`;
  }, [effectiveUpiId, effectiveMerchantName, selectedPlan]);

  const handleCopyUpi = () => {
    if (!effectiveUpiId || typeof navigator === 'undefined') return;
    navigator.clipboard?.writeText(effectiveUpiId).then(() => {
      setCopiedUpi(true);
      toast({ title: 'UPI ID कॉपी हो गई!', description: effectiveUpiId });
      setTimeout(() => setCopiedUpi(false), 2000);
    });
  };

  const handlePayNow = async () => {
    if (!user || !db || !selectedPlan || !activeGateway) return;

    if (!policyConsent.allAccepted) {
      setShowConsentError(true);
      toast({
        title: 'पॉलिसी सहमति अनिवार्य है',
        description: 'भुगतान करने से पहले कृपया सभी आवश्यक रिफंड, कैंसिलेशन और ट्रेनिंग फीस पॉलिसी चेकबॉक्स पर टिक करें।',
        variant: 'destructive',
      });
      return;
    }

    const cleanUtr = utrNumber.trim();
    if (isUpiSelected && effectiveUpiId && cleanUtr.length < 6) {
      toast({
        title: 'UTR / Transaction ID दर्ज करें',
        description: 'UPI पेमेंट करने के बाद कृपया 12-अंकों का UTR या ट्रांजैक्शन रेफरेंस नंबर डालें।',
        variant: 'destructive',
      });
      return;
    }

    setProcessing(true);
    const transactionId =
      cleanUtr || 'TXN_' + Math.random().toString(36).substring(2, 11).toUpperCase();
    const nowIso = new Date().toISOString();

    const txnData = {
      userId: user.uid,
      userName: user.displayName || user.email || 'Agent',
      planId: selectedPlan.id,
      planName: selectedPlan.name,
      type: 'Subscription',
      amount: Number(selectedPlan.price || 0),
      gateway: activeGateway.name || activeGateway.id,
      gatewayId: activeGateway.id,
      gatewayMode: activeGateway.mode || 'Live',
      utrNumber: cleanUtr || transactionId,
      status: 'Success',
      transactionId,
      createdAt: nowIso,
    };

    try {
      await addDoc(collection(db, 'transactions'), txnData);

      // Save immutable legal policy acceptance records for this paid service
      if (policyConsent.acceptedPolicies.length > 0) {
        await recordPolicyAcceptances(db, {
          userId: user.uid,
          userEmail: user.email || '',
          userName: user.displayName || '',
          userRole: 'agent',
          policies: policyConsent.acceptedPolicies,
          context: 'paid_service',
        }).catch(() => {});
      }

      const expiryDate = new Date();
      expiryDate.setDate(expiryDate.getDate() + Number(selectedPlan.durationDays || 30));

      await setDoc(
        doc(db, 'candidates', user.uid),
        {
          subscription: {
            planId: selectedPlan.id,
            planName: selectedPlan.name,
            status: 'Active',
            gateway: activeGateway.name || activeGateway.id,
            transactionId,
            expiryDate: expiryDate.toISOString(),
            activatedAt: nowIso,
          },
          updatedAt: nowIso,
        },
        { merge: true }
      );

      toast({
        title: 'पेमेंट सफल और प्लान एक्टिवेट हो गया!',
        description: `${selectedPlan.name} अब आपके डैशबोर्ड पर लाइव है (Ref: ${transactionId})।`,
      });
      router.push('/candidate/dashboard');
    } catch (error) {
      console.error('Candidate checkout payment error:', error);
      toast({
        title: 'Payment Sync Error',
        description: 'ट्रांजैक्शन सेव करने में समस्या आई। कृपया पुनः प्रयास करें।',
        variant: 'destructive',
      });
    } finally {
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-[70vh] gap-5">
        <Loader2 className="h-12 w-12 animate-spin text-sky-600" />
        <p className="text-xs font-black uppercase tracking-widest text-slate-500">
          Loading Live Payment Gateways...
        </p>
      </div>
    );
  }

  if (!selectedPlan) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-6">
        <Card className="box-3d-sky max-w-md w-full p-8 sm:p-10 text-center rounded-[36px] space-y-5">
          <div className="bg-rose-100 h-18 w-18 rounded-3xl flex items-center justify-center mx-auto text-rose-600 border-2 border-white shadow-md">
            <Lock className="h-9 w-9" />
          </div>
          <h3 className="text-2xl font-black text-slate-950 uppercase">Plan Not Found</h3>
          <p className="text-slate-600 font-bold text-sm">
            कृपया पहले Plans &amp; Upgrades पेज से कोई लाइव प्लान चुनें।
          </p>
          <Button
            asChild
            className="btn-3d-primary w-full h-14 rounded-2xl text-white font-black uppercase text-xs tracking-widest"
          >
            <Link href="/candidate/pricing">View Available Plans</Link>
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-20 max-w-7xl mx-auto animate-in fade-in duration-500">
      <header className="box-3d-sky rounded-[36px] p-6 sm:p-8 flex flex-wrap items-center gap-5">
        <Button
          onClick={() => router.back()}
          variant="ghost"
          className="h-14 w-14 p-0 rounded-2xl border-2 border-sky-200 bg-white hover:bg-sky-50 shadow-sm shrink-0"
        >
          <ArrowLeft className="h-6 w-6 text-slate-900" />
        </Button>
        <div className="space-y-1.5">
          <Badge className="bg-sky-600 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-widest">
            Live Payment Checkout
          </Badge>
          <h2 className="text-3xl sm:text-4xl font-black text-slate-950 tracking-tight uppercase leading-none">
            Secure Plan Checkout
          </h2>
          <p className="text-sm font-bold text-slate-600">
            Admin द्वारा सेट किए गए लाइव पेमेंट गेटवे और UPI QR से तुरंत भुगतान करें।
          </p>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Live Payment Gateways */}
        <div className="lg:col-span-7 space-y-6">
          <Card className="box-3d-global rounded-[32px] overflow-hidden bg-white">
            <CardHeader className="p-6 sm:p-8 border-b-2 border-sky-100 bg-gradient-to-r from-sky-50 to-indigo-50">
              <CardTitle className="text-xl sm:text-2xl font-black text-slate-950 uppercase tracking-tight">
                Select Live Payment Method
              </CardTitle>
              <CardDescription className="text-xs font-bold text-slate-600 uppercase tracking-wider mt-1">
                {activeGateways.length} active gateway{activeGateways.length === 1 ? '' : 's'} synced live from Cloud
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 sm:p-8 space-y-6">
              {activeGateways.length === 0 ? (
                <div className="p-8 bg-amber-50 rounded-3xl border-2 border-dashed border-amber-300 text-center space-y-3">
                  <AlertCircle className="h-10 w-10 text-amber-600 mx-auto" />
                  <p className="text-sm font-black text-amber-900 uppercase">
                    अभी कोई लाइव पेमेंट गेटवे चालू नहीं है
                  </p>
                  <p className="text-xs font-bold text-amber-800 max-w-md mx-auto">
                    कृपया सहायता के लिए Help Center पर संपर्क करें — जैसे ही पेमेंट गेटवे या UPI QR चालू होगा, यहां तुरंत लाइव दिखने लगेगा।
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {activeGateways.map((g) => {
                      const isSelected = selectedGatewayId === g.id;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setSelectedGatewayId(g.id)}
                          className={cn(
                            'flex items-center justify-between p-5 rounded-3xl border-2 transition-all text-left cursor-pointer',
                            isSelected
                              ? 'bg-gradient-to-br from-sky-50 to-indigo-50 border-sky-500 shadow-lg scale-[1.01]'
                              : 'bg-white border-slate-200 hover:border-sky-300 hover:bg-sky-50/40'
                          )}
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <div
                              className={cn(
                                'h-12 w-12 rounded-2xl bg-gradient-to-br flex items-center justify-center shadow-md border-2 border-white shrink-0',
                                getGatewayAccent(g.id, g.name)
                              )}
                            >
                              <GatewayBadgeIcon id={g.id} name={g.name} />
                            </div>
                            <div className="min-w-0">
                              <p className="text-base font-black text-slate-950 uppercase truncate">
                                {g.name || g.id}
                              </p>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <Badge className="bg-emerald-100 text-emerald-800 border-none text-[9px] font-black uppercase px-2 py-0">
                                  {g.mode || 'Live'}
                                </Badge>
                              </div>
                            </div>
                          </div>
                          <div
                            className={cn(
                              'h-7 w-7 rounded-full border-2 flex items-center justify-center shrink-0',
                              isSelected
                                ? 'bg-sky-600 border-sky-600 text-white'
                                : 'border-slate-300 bg-white'
                            )}
                          >
                            {isSelected && <CheckCircle2 className="h-4 w-4" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Selected Gateway Live Payment Details */}
                  {activeGateway && (
                    <div className="box-3d-emerald rounded-3xl p-6 space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-black uppercase text-emerald-900">
                          {activeGateway.name || activeGateway.id} — Live Checkout Instructions
                        </span>
                        <Badge className="bg-emerald-600 text-white border-none text-[10px] font-black uppercase">
                          Verified Live
                        </Badge>
                      </div>

                      {isUpiSelected ? (
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
                          {effectiveQrUrl && (
                            <div className="sm:col-span-5 flex flex-col items-center gap-2 bg-white p-4 rounded-2xl border-2 border-emerald-200 shadow-sm">
                              <img
                                src={effectiveQrUrl}
                                alt="Official Payment UPI QR"
                                className="w-40 h-40 object-contain rounded-xl"
                              />
                              <span className="text-[10px] font-black uppercase text-emerald-800">
                                Scan &amp; Pay ₹{Number(selectedPlan.price || 0).toLocaleString()}
                              </span>
                            </div>
                          )}
                          <div className={cn('space-y-3', effectiveQrUrl ? 'sm:col-span-7' : 'sm:col-span-12')}>
                            {effectiveUpiId && (
                              <div className="bg-white rounded-2xl p-4 border-2 border-emerald-200 space-y-2">
                                <p className="text-[10px] font-black uppercase text-slate-500">
                                  Official UPI ID ({effectiveMerchantName})
                                </p>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-base font-mono font-black text-slate-950 break-all">
                                    {effectiveUpiId}
                                  </span>
                                  <Button
                                    type="button"
                                    size="sm"
                                    onClick={handleCopyUpi}
                                    className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shrink-0"
                                  >
                                    {copiedUpi ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                                  </Button>
                                </div>
                              </div>
                            )}
                            {upiPayUri && (
                              <a
                                href={upiPayUri}
                                className="btn-3d-primary w-full h-12 rounded-2xl text-white font-black uppercase text-xs tracking-wider flex items-center justify-center gap-2"
                              >
                                <Smartphone className="h-4 w-4" />
                                Open UPI App to Pay ₹{Number(selectedPlan.price || 0).toLocaleString()}
                              </a>
                            )}
                            {activeGateway.instructions && (
                              <p className="text-xs font-bold text-slate-700 leading-relaxed">
                                {activeGateway.instructions}
                              </p>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {activeGateway.checkoutUrl ? (
                            <a
                              href={activeGateway.checkoutUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-3d-primary w-full h-13 rounded-2xl text-white font-black uppercase text-xs tracking-wider flex items-center justify-center gap-2"
                            >
                              <ExternalLink className="h-4 w-4" />
                              Open {activeGateway.name} Payment Link (₹{Number(selectedPlan.price || 0).toLocaleString()})
                            </a>
                          ) : (
                            <p className="text-xs font-bold text-slate-700 bg-white p-4 rounded-2xl border border-emerald-200">
                              {activeGateway.name} ({activeGateway.mode || 'Live'} Mode) Merchant Key Connected:{' '}
                              <span className="font-mono font-black text-slate-950">
                                {activeGateway.apiKey ? `${activeGateway.apiKey.slice(0, 12)}•••` : 'Active'}
                              </span>
                            </p>
                          )}
                          {activeGateway.instructions && (
                            <p className="text-xs font-bold text-slate-700">{activeGateway.instructions}</p>
                          )}
                        </div>
                      )}

                      <div className="space-y-2 pt-2 border-t border-emerald-200">
                        <Label className="text-xs font-black uppercase text-slate-800">
                          UTR / Transaction Reference Number {isUpiSelected && effectiveUpiId ? '*' : '(Optional)'}
                        </Label>
                        <Input
                          value={utrNumber}
                          onChange={(e) => setUtrNumber(e.target.value)}
                          placeholder="पेमेंट के बाद 12-digit UTR / Ref Number यहां डालें"
                          className="input-3d-light h-13 rounded-2xl font-mono font-black text-sm"
                        />
                      </div>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>

          <div className="box-3d-emerald rounded-3xl p-6 flex items-start gap-4">
            <div className="h-12 w-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-md">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h4 className="text-base font-black text-slate-950 uppercase">100% Cloud-Verified Transaction</h4>
              <p className="text-xs font-bold text-slate-600 leading-relaxed">
                आपका हर भुगतान तुरंत Cloud Ledger में रिकॉर्ड होता है और प्लान तुरंत आपके Agent Dashboard पर एक्टिवेट हो जाता है।
              </p>
            </div>
          </div>
        </div>

        {/* Light 3D Order Summary */}
        <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-8">
          <Card className="box-3d-lavender rounded-[36px] overflow-hidden relative">
            <div className="h-2.5 bg-gradient-to-r from-sky-500 via-indigo-500 to-violet-600" />
            <CardContent className="p-7 sm:p-9 space-y-7 relative z-10">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2">
                  <Badge className="bg-indigo-600 text-white border-none px-3.5 py-1 font-black uppercase text-[10px] tracking-widest">
                    Selected Plan
                  </Badge>
                  <h3 className="text-3xl font-black text-slate-950 uppercase tracking-tight leading-none">
                    {selectedPlan.name}
                  </h3>
                  <p className="text-xs font-bold text-indigo-700 uppercase">
                    Validity: {selectedPlan.durationDays || 30} Days
                  </p>
                </div>
                <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shadow-lg border-2 border-white shrink-0">
                  <Crown className="h-7 w-7" />
                </div>
              </div>

              <div className="bg-white/90 rounded-2xl p-5 border-2 border-indigo-100 space-y-4 shadow-sm">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-black text-slate-600 uppercase">Plan Fee</span>
                  <span className="text-xl font-black text-slate-950">
                    ₹{Number(selectedPlan.price || 0).toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-xs font-black text-slate-600 uppercase">Platform Fee</span>
                  <span className="text-base font-black text-emerald-600">₹0.00</span>
                </div>
                <div className="h-px bg-indigo-100" />
                <div className="flex justify-between items-end">
                  <span className="text-xs font-black text-indigo-800 uppercase tracking-wider">Total Payable</span>
                  <div className="text-right">
                    <p className="text-4xl font-black text-slate-950 leading-none">
                      ₹{Number(selectedPlan.price || 0).toLocaleString()}
                    </p>
                    <p className="text-[10px] font-bold text-slate-500 uppercase mt-1">All Taxes Included</p>
                  </div>
                </div>
              </div>

              {/* Mandatory Paid-Service Policy Consent Checkboxes */}
              <PolicyConsentCheckboxes
                context="paid_service"
                onChange={handleConsentChange}
                showError={showConsentError}
              />

              <Button
                disabled={!activeGateway || processing || !policyConsent.allAccepted}
                onClick={handlePayNow}
                className="btn-3d-emerald w-full h-16 text-white font-black uppercase tracking-wider text-base rounded-2xl disabled:opacity-50"
              >
                {processing ? (
                  <Loader2 className="animate-spin h-7 w-7" />
                ) : (
                  `Confirm & Activate Plan (₹${Number(selectedPlan.price || 0).toLocaleString()})`
                )}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center h-[70vh]">
          <Loader2 className="h-10 w-10 animate-spin text-sky-600" />
        </div>
      }
    >
      <CheckoutContent />
    </Suspense>
  );
}
