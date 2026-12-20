'use client';

import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  CreditCard,
  Landmark,
  QrCode,
  Smartphone,
  ShieldCheck,
  Lock,
  CheckCircle2,
  ExternalLink,
  Copy,
  Check,
  Loader2,
  AlertCircle,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface LivePaymentGateway {
  id: string;
  name?: string;
  label?: string;
  enabled?: boolean;
  mode?: string;
  apiKey?: string;
  merchantId?: string;
  upiId?: string;
  qrUrl?: string;
  checkoutUrl?: string;
  instructions?: string;
  hasSecretConfigured?: boolean;
}

interface ProfessionalGatewayCheckoutProps {
  amount: number;
  title: string;
  gateways: LivePaymentGateway[];
  selectedGatewayId: string;
  onSelectGateway: (id: string) => void;
  fallbackUpiId?: string;
  fallbackQrUrl?: string;
  fallbackMerchantName?: string;
  fallbackInstructions?: string;
  utrValue: string;
  onUtrChange: (value: string) => void;
  onConfirmPayment: (overrideRef?: string, gatewayLabel?: string) => Promise<void> | void;
  isSubmitting: boolean;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  getAuthToken?: () => Promise<string | null>;
  onToast?: (opts: { title: string; description?: string; variant?: 'default' | 'destructive' }) => void;
}

function sanitizeSafeExternalUrl(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProto);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return '';
  } catch {
    return '';
  }
}

function loadExternalScript(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(false);
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
    if (existing) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function getGatewayProfile(gw: LivePaymentGateway) {
  const key = `${gw.id || ''} ${gw.name || ''}`.toLowerCase();
  if (key.includes('razorpay')) {
    return {
      type: 'razorpay' as const,
      displayName: gw.name || 'Razorpay',
      tagline: 'UPI · Cards · NetBanking · Wallets',
      badge: 'Instant PG',
      iconBg: 'from-blue-600 to-sky-500',
      shadowColor: '#1e3a8a',
      panelBorder: 'border-blue-300',
      panelBg: 'from-blue-50 via-white to-sky-50',
      accentText: 'text-blue-900',
      methods: ['UPI / QR', 'Visa / RuPay / Mastercard', 'NetBanking', 'Wallets'],
    };
  }
  if (key.includes('cashfree')) {
    return {
      type: 'cashfree' as const,
      displayName: gw.name || 'Cashfree Payments',
      tagline: 'Cashfree PG · UPI · Cards · EMI',
      badge: 'Fast Checkout',
      iconBg: 'from-indigo-600 to-violet-600',
      shadowColor: '#312e81',
      panelBorder: 'border-indigo-300',
      panelBg: 'from-indigo-50 via-white to-violet-50',
      accentText: 'text-indigo-900',
      methods: ['UPI Intent', 'Debit & Credit Cards', 'NetBanking', 'Pay Later / Wallets'],
    };
  }
  if (key.includes('upi')) {
    return {
      type: 'upi' as const,
      displayName: gw.name || 'Direct UPI / QR',
      tagline: 'GPay · PhonePe · Paytm · BHIM',
      badge: 'Zero Fee',
      iconBg: 'from-emerald-600 to-teal-500',
      shadowColor: '#065f46',
      panelBorder: 'border-emerald-300',
      panelBg: 'from-emerald-50 via-white to-teal-50',
      accentText: 'text-emerald-900',
      methods: ['Scan Official QR', 'GPay / PhonePe / Paytm', '12-Digit UTR Verify'],
    };
  }
  if (key.includes('paytm')) {
    return {
      type: 'paytm' as const,
      displayName: gw.name || 'Paytm PG',
      tagline: 'Paytm UPI · Wallet · Cards',
      badge: 'Verified PG',
      iconBg: 'from-cyan-600 to-sky-500',
      shadowColor: '#155e75',
      panelBorder: 'border-cyan-300',
      panelBg: 'from-cyan-50 via-white to-sky-50',
      accentText: 'text-cyan-900',
      methods: ['Paytm UPI', 'Paytm Wallet', 'Cards', 'NetBanking'],
    };
  }
  return {
    type: 'phonepe' as const,
    displayName: gw.name || 'PhonePe PG',
    tagline: 'PhonePe UPI · Switch Checkout',
    badge: 'Verified PG',
    iconBg: 'from-purple-600 to-fuchsia-600',
    shadowColor: '#581c87',
    panelBorder: 'border-purple-300',
    panelBg: 'from-purple-50 via-white to-fuchsia-50',
    accentText: 'text-purple-900',
    methods: ['PhonePe UPI', 'Cards', 'NetBanking'],
  };
}

function GatewayIcon({ type }: { type: ReturnType<typeof getGatewayProfile>['type'] }) {
  switch (type) {
    case 'razorpay':
      return <CreditCard className="h-6 w-6 text-white stroke-[2.5]" />;
    case 'cashfree':
      return <Landmark className="h-6 w-6 text-white stroke-[2.5]" />;
    case 'upi':
      return <QrCode className="h-6 w-6 text-white stroke-[2.5]" />;
    default:
      return <Smartphone className="h-6 w-6 text-white stroke-[2.5]" />;
  }
}

export function ProfessionalGatewayCheckout({
  amount,
  title,
  gateways,
  selectedGatewayId,
  onSelectGateway,
  fallbackUpiId = '',
  fallbackQrUrl = '',
  fallbackMerchantName = 'JobConnect Pro AI',
  fallbackInstructions = '',
  utrValue,
  onUtrChange,
  onConfirmPayment,
  isSubmitting,
  customerName = '',
  customerEmail = '',
  customerPhone = '',
  getAuthToken,
  onToast,
}: ProfessionalGatewayCheckoutProps) {
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [launchingSdk, setLaunchingSdk] = useState(false);

  const selectedGateway =
    gateways.find((g) => (g.id || g.name) === selectedGatewayId) || gateways[0] || null;
  const profile = selectedGateway ? getGatewayProfile(selectedGateway) : null;

  const isUpiGateway = profile?.type === 'upi';
  const isRazorpayGateway = profile?.type === 'razorpay';
  const isCashfreeGateway = profile?.type === 'cashfree';

  const safeCheckoutUrl = sanitizeSafeExternalUrl(selectedGateway?.checkoutUrl);
  const liveUpi = isUpiGateway ? selectedGateway?.upiId || fallbackUpiId : '';
  const liveQr = isUpiGateway ? selectedGateway?.qrUrl || fallbackQrUrl : '';
  const liveMerchant = selectedGateway?.merchantId || fallbackMerchantName;
  const liveInstructions = selectedGateway?.instructions || (isUpiGateway ? fallbackInstructions : '');
  const hasRazorpayKey = Boolean(isRazorpayGateway && selectedGateway?.apiKey?.trim().startsWith('rzp_'));

  const handleLaunchRazorpayPopup = async () => {
    if (!selectedGateway?.apiKey?.trim()) return;
    setLaunchingSdk(true);
    try {
      const loaded = await loadExternalScript('https://checkout.razorpay.com/v1/checkout.js');
      const RazorpayCtor = typeof window !== 'undefined' ? (window as any).Razorpay : null;
      if (!loaded || !RazorpayCtor) {
        onToast?.({
          title: 'Razorpay Checkout Load Failed',
          description: 'कृपया इंटरनेट कनेक्शन जांचें या नीचे दिया गया Razorpay लिंक उपयोग करें।',
          variant: 'destructive',
        });
        setLaunchingSdk(false);
        return;
      }

      const rzp = new RazorpayCtor({
        key: selectedGateway.apiKey.trim(),
        amount: Math.round(amount * 100),
        currency: 'INR',
        name: liveMerchant,
        description: title,
        prefill: {
          name: customerName || undefined,
          email: customerEmail || undefined,
          contact: customerPhone ? customerPhone.replace(/[^\d]/g, '').slice(-10) : undefined,
        },
        theme: {
          color: '#2563eb',
        },
        handler: async (response: { razorpay_payment_id?: string }) => {
          const paymentId = response?.razorpay_payment_id || '';
          if (paymentId) {
            onUtrChange(paymentId);
            await onConfirmPayment(paymentId, selectedGateway.name || 'Razorpay');
          }
        },
        modal: {
          ondismiss: () => {
            setLaunchingSdk(false);
          },
        },
      });

      rzp.on('payment.failed', (resp: any) => {
        onToast?.({
          title: 'Razorpay Payment Failed',
          description: resp?.error?.description || 'पेमेंट पूरा नहीं हो सका। कृपया दोबारा प्रयास करें।',
          variant: 'destructive',
        });
        setLaunchingSdk(false);
      });

      rzp.open();
      setLaunchingSdk(false);
    } catch {
      onToast?.({
        title: 'Razorpay Launch Error',
        description: 'Razorpay पॉपअप खोलने में समस्या आई। कृपया पुनः प्रयास करें।',
        variant: 'destructive',
      });
      setLaunchingSdk(false);
    }
  };

  const handleLaunchCashfreeSdk = async () => {
    if (!selectedGateway) return;
    setLaunchingSdk(true);
    try {
      const idToken = getAuthToken ? await getAuthToken() : null;
      if (!idToken) {
        onToast?.({
          title: 'Sign In Required',
          description: 'Cashfree ऑनलाइन चेकआउट के लिए लॉगिन सत्र आवश्यक है।',
          variant: 'destructive',
        });
        setLaunchingSdk(false);
        return;
      }

      const res = await fetch('/api/payments/cashfree-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          amount,
          customerName: customerName || 'Applicant',
          customerEmail: customerEmail || 'applicant@dukaango.com',
          customerPhone: customerPhone || '9999999999',
          orderNote: title,
          mode: String(selectedGateway.mode || 'live').toLowerCase() === 'test' ? 'test' : 'live',
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data?.paymentSessionId) {
        onToast?.({
          title: 'Cashfree Checkout Notice',
          description:
            data?.error ||
            'Admin द्वारा सेट किए गए Cashfree Payment Link से भुगतान करें और नीचे Order/UTR ID डालें।',
          variant: 'destructive',
        });
        setLaunchingSdk(false);
        return;
      }

      const loaded = await loadExternalScript('https://sdk.cashfree.com/js/v3/cashfree.js');
      const CashfreeFactory = typeof window !== 'undefined' ? (window as any).Cashfree : null;
      if (!loaded || !CashfreeFactory) {
        onToast?.({
          title: 'Cashfree SDK Load Failed',
          description: 'कृपया इंटरनेट कनेक्शन जांचें या Cashfree Payment Link उपयोग करें।',
          variant: 'destructive',
        });
        setLaunchingSdk(false);
        return;
      }

      const cf = CashfreeFactory({ mode: data.environment === 'sandbox' ? 'sandbox' : 'production' });
      const result = await cf.checkout({
        paymentSessionId: data.paymentSessionId,
        redirectTarget: '_modal',
      });

      if (result?.error) {
        onToast?.({
          title: 'Cashfree Payment Incomplete',
          description: result.error.message || 'पेमेंट पूरा नहीं हुआ। कृपया पुनः प्रयास करें।',
          variant: 'destructive',
        });
      } else if (result?.paymentDetails || data.orderId) {
        const refId = String(result?.paymentDetails?.paymentId || data.orderId);
        onUtrChange(refId);
        await onConfirmPayment(refId, selectedGateway.name || 'Cashfree');
      }
    } catch {
      onToast?.({
        title: 'Cashfree Error',
        description: 'Cashfree गेटवे से कनेक्ट करने में समस्या आई।',
        variant: 'destructive',
      });
    } finally {
      setLaunchingSdk(false);
    }
  };

  const handleCopyUpi = async () => {
    if (!liveUpi) return;
    try {
      await navigator.clipboard.writeText(liveUpi);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
      onToast?.({ title: 'UPI ID कॉपी हो गई!', description: liveUpi });
    } catch {
      onToast?.({ title: 'UPI ID', description: liveUpi });
    }
  };

  if (gateways.length === 0) {
    return (
      <div className="box-3d-amber rounded-[28px] p-7 text-center space-y-3">
        <div className="h-14 w-14 rounded-2xl bg-amber-500 text-white flex items-center justify-center mx-auto shadow-[0_5px_0_0_#92400e] border-2 border-white">
          <AlertCircle className="h-7 w-7 stroke-[2.5]" />
        </div>
        <h4 className="text-lg font-black uppercase text-amber-950">
          Admin द्वारा Payment Gateway चालू होना बाकी है
        </h4>
        <p className="text-xs sm:text-sm font-extrabold text-amber-900 max-w-lg mx-auto leading-relaxed">
          जैसे ही Admin Panel (<strong>Admin → Payment Gateways</strong>) से <strong>Cashfree</strong>,{' '}
          <strong>Razorpay</strong> या <strong>UPI QR</strong> चालू किया जाएगा, वह तुरंत यहां लाइव पेमेंट के लिए दिखने लगेगा।
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 1. Professional Payment Gateway Selector Grid */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div>
            <p className="text-xs font-black uppercase tracking-widest text-indigo-700">
              Official Admin-Configured Gateways
            </p>
            <h4 className="text-base sm:text-lg font-black uppercase text-slate-950">
              अपना पेमेंट गेटवे चुनें (Select Payment Gateway)
            </h4>
          </div>
          <Badge className="bg-emerald-100 text-emerald-900 border-2 border-emerald-300 font-black text-[11px] uppercase px-3 py-1 rounded-xl">
            <ShieldCheck className="h-3.5 w-3.5 mr-1.5" /> {gateways.length} Active Live
          </Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {gateways.map((gw) => {
            const gwId = gw.id || gw.name || '';
            const meta = getGatewayProfile(gw);
            const isSelected = selectedGateway && (selectedGateway.id || selectedGateway.name) === gwId;
            return (
              <button
                key={gwId}
                type="button"
                onClick={() => onSelectGateway(gwId)}
                className={cn(
                  'relative flex items-center justify-between gap-3 p-4 sm:p-5 rounded-[24px] border-2 text-left transition-all cursor-pointer',
                  isSelected
                    ? 'bg-gradient-to-br from-sky-50 via-white to-indigo-50 border-indigo-600 shadow-[0_7px_0_0_#312e81,0_16px_28px_-8px_rgba(79,70,229,0.35)] -translate-y-0.5'
                    : 'bg-white border-slate-200 hover:border-indigo-300 hover:bg-slate-50/70 shadow-[0_4px_0_0_#cbd5e1]'
                )}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={cn(
                      'h-12 w-12 rounded-2xl bg-gradient-to-br flex items-center justify-center border-2 border-white shadow-md shrink-0',
                      meta.iconBg
                    )}
                  >
                    <GatewayIcon type={meta.type} />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm sm:text-base font-black text-slate-950 uppercase truncate">
                        {meta.displayName}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 font-black text-[9px] uppercase tracking-wider">
                        {(gw.mode || 'LIVE').toUpperCase()}
                      </span>
                    </div>
                    <p className="text-[11px] font-extrabold text-slate-600 truncate">{meta.tagline}</p>
                  </div>
                </div>
                <div
                  className={cn(
                    'h-7 w-7 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors',
                    isSelected
                      ? 'bg-indigo-600 border-indigo-700 text-white'
                      : 'bg-white border-slate-300 text-transparent'
                  )}
                >
                  <CheckCircle2 className="h-4 w-4 stroke-[2.75]" />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Selected Gateway Dedicated Professional Checkout Box */}
      {selectedGateway && profile && (
        <div
          className={cn(
            'rounded-[28px] border-2 bg-gradient-to-br p-5 sm:p-7 space-y-5 shadow-[0_8px_0_0_rgba(30,41,59,0.14),0_20px_34px_-12px_rgba(15,23,42,0.18)]',
            profile.panelBorder,
            profile.panelBg
          )}
        >
          {/* Gateway Checkout Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-slate-200/80 pb-4">
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  'h-11 w-11 rounded-2xl bg-gradient-to-br flex items-center justify-center border-2 border-white shadow-md shrink-0',
                  profile.iconBg
                )}
              >
                <GatewayIcon type={profile.type} />
              </div>
              <div>
                <p className={cn('text-sm sm:text-base font-black uppercase leading-tight', profile.accentText)}>
                  {profile.displayName} Secure Checkout
                </p>
                <p className="text-xs font-extrabold text-slate-700">
                  Merchant: <span className="text-slate-950">{liveMerchant}</span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge className="bg-slate-900 text-white font-black text-[10px] uppercase px-3 py-1 rounded-xl">
                ₹{amount.toLocaleString()} INR
              </Badge>
              <Badge className="bg-emerald-600 text-white font-black text-[10px] uppercase px-3 py-1 rounded-xl">
                {profile.badge}
              </Badge>
            </div>
          </div>

          {/* Accepted Payment Methods Strip */}
          <div className="flex flex-wrap gap-2">
            {profile.methods.map((method) => (
              <span
                key={method}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/95 border border-slate-200 text-[11px] font-black text-slate-800 shadow-xs"
              >
                <Zap className="h-3 w-3 text-amber-500" /> {method}
              </span>
            ))}
          </div>

          {/* A. RAZORPAY DEDICATED CHECKOUT */}
          {isRazorpayGateway && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {hasRazorpayKey && (
                  <button
                    type="button"
                    onClick={handleLaunchRazorpayPopup}
                    disabled={launchingSdk || isSubmitting}
                    className="sm:col-span-2 w-full h-14 px-6 rounded-2xl bg-gradient-to-r from-blue-600 via-sky-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-black uppercase text-sm tracking-wider border-b-4 border-blue-950 active:translate-y-0.5 shadow-lg flex items-center justify-center gap-2.5 cursor-pointer transition-all"
                  >
                    {launchingSdk ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <>
                        <CreditCard className="h-5 w-5 stroke-[2.5]" />
                        <span>Pay ₹{amount.toLocaleString()} Instantly via Razorpay</span>
                      </>
                    )}
                  </button>
                )}

                {safeCheckoutUrl && (
                  <a
                    href={safeCheckoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      'w-full h-13 px-6 rounded-2xl font-black uppercase text-xs sm:text-sm tracking-wider border-b-4 active:translate-y-0.5 shadow-md flex items-center justify-center gap-2 transition-all',
                      hasRazorpayKey
                        ? 'sm:col-span-2 bg-white hover:bg-blue-50 text-blue-900 border-2 border-blue-400 border-b-blue-700'
                        : 'sm:col-span-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white border-blue-950'
                    )}
                  >
                    <ExternalLink className="h-4 w-4 stroke-[2.5]" />
                    <span>Open Razorpay Official Payment Page (₹{amount.toLocaleString()})</span>
                  </a>
                )}
              </div>

              {!hasRazorpayKey && !safeCheckoutUrl && (
                <div className="rounded-2xl bg-white border-2 border-blue-200 p-4 text-xs font-extrabold text-blue-950">
                  Razorpay गेटवे Admin द्वारा चालू है — कृपया <strong>Admin → Payment Gateways</strong> में Razorpay{' '}
                  <strong>Key ID (rzp_live_...)</strong> या <strong>Payment Link</strong> सेव करें ताकि तुरंत पेमेंट पॉपअप खुले।
                </div>
              )}
            </div>
          )}

          {/* B. CASHFREE DEDICATED CHECKOUT */}
          {isCashfreeGateway && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3">
                {safeCheckoutUrl ? (
                  <a
                    href={safeCheckoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full h-14 px-6 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-black uppercase text-sm tracking-wider border-b-4 border-indigo-950 active:translate-y-0.5 shadow-lg flex items-center justify-center gap-2.5 transition-all"
                  >
                    <Landmark className="h-5 w-5 stroke-[2.5]" />
                    <span>Pay ₹{amount.toLocaleString()} Securely via Cashfree</span>
                    <ExternalLink className="h-4 w-4 stroke-[2.5]" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={handleLaunchCashfreeSdk}
                    disabled={launchingSdk || isSubmitting}
                    className="w-full h-14 px-6 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-black uppercase text-sm tracking-wider border-b-4 border-indigo-950 active:translate-y-0.5 shadow-lg flex items-center justify-center gap-2.5 cursor-pointer transition-all"
                  >
                    {launchingSdk ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <>
                        <Landmark className="h-5 w-5 stroke-[2.5]" />
                        <span>Launch Cashfree PG Checkout (₹{amount.toLocaleString()})</span>
                      </>
                    )}
                  </button>
                )}

                {safeCheckoutUrl && selectedGateway.apiKey && (
                  <button
                    type="button"
                    onClick={handleLaunchCashfreeSdk}
                    disabled={launchingSdk || isSubmitting}
                    className="w-full h-11 px-5 rounded-2xl bg-white hover:bg-indigo-50 text-indigo-900 border-2 border-indigo-300 font-black uppercase text-xs tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {launchingSdk ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <Zap className="h-4 w-4 text-indigo-600" /> Or Open Inline Cashfree PG Session
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* C. DIRECT UPI / QR DEDICATED CHECKOUT */}
          {isUpiGateway && (liveUpi || liveQr) && (
            <div className="flex flex-col sm:flex-row items-center gap-5 bg-white/90 p-5 rounded-2xl border-2 border-emerald-200 shadow-sm">
              {liveQr && (
                <div className="flex flex-col items-center gap-1.5 shrink-0">
                  <img
                    src={liveQr}
                    alt="Official Payment QR"
                    referrerPolicy="no-referrer"
                    className="h-40 w-40 rounded-2xl object-contain bg-white p-2 border-2 border-emerald-300 shadow-sm"
                  />
                  <span className="text-[10px] font-black uppercase text-emerald-900">
                    Scan &amp; Pay ₹{amount.toLocaleString()}
                  </span>
                </div>
              )}
              <div className="space-y-3 flex-1 w-full">
                <p className="text-xs font-black uppercase text-emerald-900">
                  Official Live UPI ID ({liveMerchant})
                </p>
                {liveUpi && (
                  <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-emerald-50/70 border-2 border-emerald-300">
                    <span className="font-mono font-black text-sm text-slate-950 break-all">{liveUpi}</span>
                    <button
                      type="button"
                      onClick={handleCopyUpi}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedUpi ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedUpi ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                )}
                {liveUpi && (
                  <a
                    href={`upi://pay?pa=${encodeURIComponent(liveUpi)}&pn=${encodeURIComponent(liveMerchant)}&am=${amount}&cu=INR&tn=${encodeURIComponent(title)}`}
                    className="btn-3d-primary inline-flex items-center justify-center w-full h-12 px-4 rounded-xl text-white font-black text-xs uppercase tracking-wider gap-2"
                  >
                    <Smartphone className="h-4 w-4" />
                    Pay ₹{amount.toLocaleString()} via UPI App
                  </a>
                )}
              </div>
            </div>
          )}

          {/* D. PAYTM / PHONEPE / OTHER HOSTED GATEWAYS */}
          {!isRazorpayGateway && !isCashfreeGateway && !isUpiGateway && (
            <div className="space-y-3">
              {safeCheckoutUrl ? (
                <a
                  href={safeCheckoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-3d-primary w-full h-14 px-6 rounded-2xl text-white font-black uppercase text-sm tracking-wider flex items-center justify-center gap-2"
                >
                  <ExternalLink className="h-5 w-5" />
                  <span>
                    Pay ₹{amount.toLocaleString()} via {profile.displayName}
                  </span>
                </a>
              ) : (
                <div className="rounded-2xl bg-white border-2 border-slate-200 p-4 text-xs font-extrabold text-slate-800">
                  {profile.displayName} ({(selectedGateway.mode || 'LIVE').toUpperCase()}) Connected — Merchant ID:{' '}
                  <span className="font-mono font-black text-slate-950">
                    {selectedGateway.merchantId || 'Configured'}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Admin Custom Instructions */}
          {liveInstructions && (
            <div className="rounded-2xl bg-white/95 border-2 border-slate-200 p-3.5 text-xs font-extrabold text-slate-800 leading-relaxed">
              {liveInstructions}
            </div>
          )}

          {/* Payment Reference / UTR Verification Input */}
          <div className="space-y-2 pt-3 border-t-2 border-slate-200/80">
            <Label className="text-xs font-black uppercase text-slate-900">
              Payment ID / UTR / Order Reference Number{' '}
              {(liveUpi || liveQr || safeCheckoutUrl) ? '*' : '(Auto-filled on Razorpay/Cashfree Popup)'}
            </Label>
            <Input
              value={utrValue}
              onChange={(e) => onUtrChange(e.target.value)}
              placeholder={
                isRazorpayGateway
                  ? 'Razorpay Payment ID (e.g. pay_XXXXXXXX) या UTR डालें'
                  : isCashfreeGateway
                  ? 'Cashfree Order / Payment Reference ID या UTR डालें'
                  : 'पेमेंट के बाद 12-अंकों का UTR / Ref Number लिखें'
              }
              className="h-13 rounded-2xl border-2 border-slate-300 bg-white font-mono font-black text-sm text-slate-950 shadow-inner"
            />
          </div>

          {/* Primary Confirm & Unlock Button */}
          <button
            type="button"
            onClick={() => onConfirmPayment()}
            disabled={isSubmitting || launchingSdk}
            className="btn-3d-emerald w-full h-15 px-6 rounded-2xl text-white text-sm sm:text-base font-black uppercase tracking-wider border-b-4 border-emerald-950 active:translate-y-0.5 shadow-xl cursor-pointer transition-all flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <Loader2 className="animate-spin h-5 w-5" />
            ) : (
              <>
                <ShieldCheck className="h-5 w-5 stroke-[2.5]" />
                <span>
                  पेमेंट कन्फर्म करें (₹{amount.toLocaleString()}) &amp; ट्रेनिंग खोलें
                </span>
              </>
            )}
          </button>

          {/* Trust & Security Bar */}
          <div className="flex flex-wrap items-center justify-center gap-4 pt-1 text-[11px] font-black uppercase tracking-wider text-slate-700">
            <span className="inline-flex items-center gap-1">
              <Lock className="h-3.5 w-3.5 text-emerald-700" /> 256-Bit SSL Encrypted
            </span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-blue-700" /> Admin Verified Gateway
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-indigo-700" /> Instant Cloud Receipt
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
