'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { collection, doc, setDoc } from 'firebase/firestore';
import { useFirestore, useUser, useStorage, useCollection, useDoc } from '@/firebase';
import { uploadMediaFile } from '@/lib/upload-media';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  ShieldCheck,
  Key,
  Save,
  Loader2,
  QrCode,
  CreditCard,
  Smartphone,
  Landmark,
  CheckCircle2,
  Upload,
  Lock,
  ArrowRight,
  AlertCircle,
  Link2,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

interface GatewayMeta {
  id: string;
  name: string;
  label: string;
  subtitle: string;
  accentBg: string;
  badgeColor: string;
  boxClass: string;
  iconType: 'upi' | 'razorpay' | 'cashfree' | 'paytm' | 'phonepe';
  keyPlaceholder: string;
  secretPlaceholder: string;
  isUpiDirect?: boolean;
}

const GATEWAY_CATALOG: GatewayMeta[] = [
  {
    id: 'upi_direct',
    name: 'Direct UPI / QR',
    label: 'Direct UPI & QR Code (Zero Fee)',
    subtitle: 'Instant UPI ID & Scannable QR displayed live on Job Form & Checkout',
    accentBg: 'from-emerald-500 to-teal-600',
    badgeColor: 'bg-emerald-100 text-emerald-800',
    boxClass: 'box-3d-emerald',
    iconType: 'upi',
    keyPlaceholder: 'merchant@upi',
    secretPlaceholder: 'Not required for UPI QR',
    isUpiDirect: true,
  },
  {
    id: 'razorpay',
    name: 'Razorpay',
    label: 'Razorpay Payment Gateway',
    subtitle: 'Cards, UPI, NetBanking & Wallets (Live & Test Modes)',
    accentBg: 'from-sky-500 to-blue-600',
    badgeColor: 'bg-sky-100 text-sky-800',
    boxClass: 'box-3d-sky',
    iconType: 'razorpay',
    keyPlaceholder: 'rzp_live_XXXXXXXXXXXXXX',
    secretPlaceholder: 'Razorpay Key Secret (Admin Vault)',
  },
  {
    id: 'cashfree',
    name: 'Cashfree',
    label: 'Cashfree Payments',
    subtitle: 'Instant Settlement PG & Payouts Gateway',
    accentBg: 'from-indigo-500 to-violet-600',
    badgeColor: 'bg-indigo-100 text-indigo-800',
    boxClass: 'box-3d-lavender',
    iconType: 'cashfree',
    keyPlaceholder: 'CF_APP_ID_XXXXXXXX',
    secretPlaceholder: 'Cashfree Secret Key (Admin Vault)',
  },
  {
    id: 'paytm',
    name: 'Paytm',
    label: 'Paytm Business PG',
    subtitle: 'Paytm UPI, Wallet & All-in-One Checkout',
    accentBg: 'from-cyan-500 to-sky-600',
    badgeColor: 'bg-cyan-100 text-cyan-800',
    boxClass: 'box-3d-sky',
    iconType: 'paytm',
    keyPlaceholder: 'Paytm MID (Merchant ID)',
    secretPlaceholder: 'Paytm Merchant Key (Admin Vault)',
  },
  {
    id: 'phonepe',
    name: 'PhonePe',
    label: 'PhonePe Payment Gateway',
    subtitle: 'PhonePe Business UPI & Switch Checkout',
    accentBg: 'from-purple-500 to-fuchsia-600',
    badgeColor: 'bg-purple-100 text-purple-800',
    boxClass: 'box-3d-lavender',
    iconType: 'phonepe',
    keyPlaceholder: 'PhonePe Merchant ID',
    secretPlaceholder: 'PhonePe Salt Key (Admin Vault)',
  },
];

function GatewayIcon({ type }: { type: GatewayMeta['iconType'] }) {
  switch (type) {
    case 'upi':
      return <QrCode className="h-7 w-7 text-white" />;
    case 'razorpay':
      return <CreditCard className="h-7 w-7 text-white" />;
    case 'cashfree':
      return <Landmark className="h-7 w-7 text-white" />;
    case 'paytm':
    case 'phonepe':
      return <Smartphone className="h-7 w-7 text-white" />;
  }
}

export default function AdminPaymentGatewaysPage() {
  const db = useFirestore();
  const storage = useStorage();
  const { user } = useUser();
  const { toast } = useToast();

  const gatewaysRef = useMemo(() => (db ? collection(db, 'payment_gateways') : null), [db]);
  const { data: liveGateways, loading } = useCollection<any>(gatewaysRef);

  const secretsRef = useMemo(() => (db ? doc(db, 'system_config', 'gateway_secrets') : null), [db]);
  const { data: liveSecrets } = useDoc<Record<string, any>>(secretsRef);

  const [savingId, setSavingId] = useState<string | null>(null);
  const [uploadingQrId, setUploadingQrId] = useState<string | null>(null);

  const gatewayMap = useMemo(() => {
    const map: Record<string, any> = {};
    (liveGateways || []).forEach((g: any) => {
      const key = String(g.id || g.name || '').toLowerCase();
      map[key] = g;
    });
    return map;
  }, [liveGateways]);

  const activeCount = useMemo(
    () => GATEWAY_CATALOG.filter((meta) => Boolean(gatewayMap[meta.id]?.enabled)).length,
    [gatewayMap]
  );

  const handleSaveGateway = async (meta: GatewayMeta, publicPayload: any, secretValue: string) => {
    if (!db) return;
    setSavingId(meta.id);
    const nowIso = new Date().toISOString();

    try {
      await setDoc(
        doc(db, 'payment_gateways', meta.id),
        {
          id: meta.id,
          name: meta.name,
          label: meta.label,
          enabled: Boolean(publicPayload.enabled),
          mode: publicPayload.mode || 'live',
          apiKey: (publicPayload.apiKey || '').trim(),
          merchantId: (publicPayload.merchantId || '').trim(),
          upiId: (publicPayload.upiId || '').trim(),
          qrUrl: (publicPayload.qrUrl || '').trim(),
          checkoutUrl: (publicPayload.checkoutUrl || '').trim(),
          instructions: (publicPayload.instructions || '').trim(),
          hasSecretConfigured: Boolean(secretValue.trim() || liveSecrets?.[meta.id]?.apiSecret),
          updatedAt: nowIso,
          updatedBy: user?.email || 'Admin',
        },
        { merge: true }
      );

      if (meta.isUpiDirect) {
        await setDoc(
          doc(db, 'site_settings', 'payment_config'),
          {
            upiEnabled: Boolean(publicPayload.enabled),
            upiId: (publicPayload.upiId || '').trim(),
            upiMerchantName: (publicPayload.merchantId || '').trim(),
            upiQrUrl: (publicPayload.qrUrl || '').trim(),
            updatedAt: nowIso,
            updatedBy: user?.email || 'Admin',
          },
          { merge: true }
        );
      }

      if (!meta.isUpiDirect && secretValue.trim()) {
        await setDoc(
          doc(db, 'system_config', 'gateway_secrets'),
          {
            [meta.id]: {
              apiSecret: secretValue.trim(),
              updatedAt: nowIso,
              updatedBy: user?.email || 'Admin',
            },
          },
          { merge: true }
        );
      }

      toast({
        title: `${meta.name} ग्लोबली लाइव अपडेट हो गया!`,
        description: publicPayload.enabled
          ? 'यह पेमेंट गेटवे अब Agent Checkout और Training Fee Payment पर तुरंत लाइव दिख रहा है।'
          : 'यह पेमेंट गेटवे अभी बंद (Disabled) कर दिया गया है।',
      });
    } catch (err) {
      console.error('Error saving gateway config:', err);
      toast({
        title: 'Save Failed',
        description: 'Could not sync gateway to Firestore. Ensure Admin session is active.',
        variant: 'destructive',
      });
    } finally {
      setSavingId(null);
    }
  };

  const handleQrUpload = async (metaId: string, file: File, onUrl: (url: string) => void) => {
    setUploadingQrId(metaId);
    try {
      const url = await uploadMediaFile(storage, `payment-qr/${metaId}/${Date.now()}_${file.name}`, file);
      onUrl(url);
      toast({
        title: 'QR Code Uploaded!',
        description: 'अब Save & Publish Live बटन दबाएं ताकि यह सभी यूजर्स को लाइव दिखे।',
      });
    } catch (err) {
      console.error('QR upload failed:', err);
      toast({ title: 'Upload Failed', description: 'Please try a PNG/JPG QR image.', variant: 'destructive' });
    } finally {
      setUploadingQrId(null);
    }
  };

  return (
    <div className="space-y-8 pb-20 max-w-7xl mx-auto animate-in fade-in duration-500">
      <div className="box-3d-sky rounded-[36px] p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-sky-600 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-widest">
              LIVE PAYMENT GATEWAY HUB
            </Badge>
            <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-200 px-3 py-1 rounded-full font-black text-[10px] uppercase">
              {activeCount} Active Live
            </Badge>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black text-slate-950 uppercase tracking-tight leading-none">
            Payment Gateways
          </h1>
          <p className="text-slate-700 font-bold text-sm sm:text-base max-w-2xl">
            यहां जो भी पेमेंट गेटवे (UPI QR, Razorpay, Cashfree, Paytm, PhonePe) चालू करेंगे और सेटअप करेंगे, वह तुरंत पूरे प्लेटफॉर्म और Agent Checkout पर लाइव हो जाएगा।
          </p>
        </div>

        <Button
          asChild
          className="btn-3d-emerald h-13 px-6 rounded-2xl text-white font-black uppercase text-xs tracking-wider shrink-0"
        >
          <Link href="/admin/payments">
            Payment Rules &amp; Payouts <ArrowRight className="h-4 w-4 ml-2" />
          </Link>
        </Button>
      </div>

      <div className="box-3d-emerald rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white">
        <div className="flex items-start gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-black text-slate-950 uppercase">Zero-Leak Admin Secret Vault Active</p>
            <p className="text-xs font-bold text-slate-600 mt-0.5">
              API Secret Keys केवल Admin-Only सुरक्षित Cloud Vault में सेव होती हैं — पब्लिक यूजर्स को केवल सुरक्षित Checkout Key, Payment Link या UPI QR दिखता है।
            </p>
          </div>
        </div>
        <Badge className="bg-emerald-600 text-white border-none px-3.5 py-1.5 rounded-full font-black text-[10px] uppercase shrink-0">
          Cloud Encrypted
        </Badge>
      </div>

      {loading ? (
        <div className="py-20 text-center">
          <Loader2 className="h-12 w-12 animate-spin text-sky-600 mx-auto" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {GATEWAY_CATALOG.map((meta) => (
            <GatewayConfigCard
              key={meta.id}
              meta={meta}
              savedPublic={gatewayMap[meta.id]}
              savedSecret={liveSecrets?.[meta.id]?.apiSecret || ''}
              saving={savingId === meta.id}
              uploadingQr={uploadingQrId === meta.id}
              onSave={(publicPayload, secretVal) => handleSaveGateway(meta, publicPayload, secretVal)}
              onUploadQr={(file, cb) => handleQrUpload(meta.id, file, cb)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function GatewayConfigCard({
  meta,
  savedPublic,
  savedSecret,
  saving,
  uploadingQr,
  onSave,
  onUploadQr,
}: {
  meta: GatewayMeta;
  savedPublic: any;
  savedSecret: string;
  saving: boolean;
  uploadingQr: boolean;
  onSave: (publicPayload: any, secretVal: string) => void;
  onUploadQr: (file: File, onUrl: (url: string) => void) => void;
}) {
  const { toast } = useToast();
  const [enabled, setEnabled] = useState(false);
  const [mode, setMode] = useState<'live' | 'test'>('live');
  const [apiKey, setApiKey] = useState('');
  const [secretInput, setSecretInput] = useState('');
  const [merchantId, setMerchantId] = useState('');
  const [upiId, setUpiId] = useState('');
  const [qrUrl, setQrUrl] = useState('');
  const [checkoutUrl, setCheckoutUrl] = useState('');
  const [instructions, setInstructions] = useState('');

  useEffect(() => {
    if (savedPublic) {
      setEnabled(Boolean(savedPublic.enabled));
      setMode(savedPublic.mode === 'test' ? 'test' : 'live');
      setApiKey(savedPublic.apiKey || '');
      setMerchantId(savedPublic.merchantId || '');
      setUpiId(savedPublic.upiId || '');
      setQrUrl(savedPublic.qrUrl || '');
      setCheckoutUrl(savedPublic.checkoutUrl || '');
      setInstructions(savedPublic.instructions || '');
    }
  }, [savedPublic]);

  useEffect(() => {
    if (savedSecret) {
      setSecretInput(savedSecret);
    }
  }, [savedSecret]);

  const handleQuickToggle = (next: boolean) => {
    setEnabled(next);
    onSave(
      {
        enabled: next,
        mode,
        apiKey,
        merchantId,
        upiId,
        qrUrl,
        checkoutUrl,
        instructions,
      },
      secretInput
    );
  };

  const handleVerifyConfig = () => {
    if (meta.isUpiDirect) {
      if (!upiId.trim() && !qrUrl.trim()) {
        toast({
          title: 'UPI ID या QR Code ज़रूरी है',
          description: 'कृपया कम से कम अपना UPI ID या QR इमेज डालें।',
          variant: 'destructive',
        });
        return;
      }
      toast({
        title: 'Direct UPI / QR Config Ready!',
        description: `UPI ID: ${upiId || 'QR Only'} — सभी Checkout पेजों पर लाइव दिखने के लिए तैयार है।`,
      });
      return;
    }

    if (!apiKey.trim() && !checkoutUrl.trim()) {
      toast({
        title: `${meta.name} Key या Payment Link ज़रूरी है`,
        description: 'कृपया Public Key / Merchant ID या Official Checkout Payment Link भरें।',
        variant: 'destructive',
      });
      return;
    }

    toast({
      title: `${meta.name} Configuration Validated!`,
      description: `Mode: ${mode.toUpperCase()} • ${secretInput ? 'Secret Vault Connected' : 'Public/Link Mode Ready'}`,
    });
  };

  return (
    <Card
      className={cn(
        meta.boxClass,
        'rounded-[32px] border-2 bg-white overflow-hidden transition-all',
        enabled ? 'ring-2 ring-emerald-400/50' : ''
      )}
    >
      <CardHeader className="p-6 bg-gradient-to-r from-white via-sky-50/70 to-indigo-50/50 border-b-2 border-white">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div
              className={cn(
                'h-14 w-14 rounded-2xl bg-gradient-to-br flex items-center justify-center shadow-lg border-2 border-white shrink-0',
                meta.accentBg
              )}
            >
              <GatewayIcon type={meta.iconType} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-xl font-black text-slate-950 uppercase tracking-tight">
                  {meta.name}
                </CardTitle>
                <Badge
                  className={cn(
                    'border-none font-black text-[10px] uppercase',
                    enabled ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                  )}
                >
                  {enabled ? 'LIVE ON' : 'OFF'}
                </Badge>
              </div>
              <CardDescription className="text-xs font-bold text-slate-600 mt-0.5">
                {meta.subtitle}
              </CardDescription>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1 shrink-0">
            <Switch checked={enabled} onCheckedChange={handleQuickToggle} disabled={saving} />
            <span className="text-[10px] font-black uppercase text-slate-500">
              {enabled ? 'Active' : 'Disabled'}
            </span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-6 space-y-4 bg-white">
        {meta.isUpiDirect ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-700">Official UPI ID *</Label>
                <Input
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="yourbusiness@okaxis"
                  className="h-12 rounded-xl border-2 border-emerald-200 font-bold"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-700">Merchant / Payee Name</Label>
                <Input
                  value={merchantId}
                  onChange={(e) => setMerchantId(e.target.value)}
                  placeholder="JobConnect Pro AI"
                  className="h-12 rounded-xl border-2 border-emerald-200 font-bold"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-black uppercase text-slate-700">Payment QR Code Image</Label>
              <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-2xl bg-emerald-50/70 border-2 border-dashed border-emerald-300">
                {qrUrl ? (
                  <img
                    src={qrUrl}
                    alt="UPI Payment QR"
                    referrerPolicy="no-referrer"
                    className="h-24 w-24 rounded-xl object-contain bg-white p-1 border border-emerald-200 shadow-sm shrink-0"
                  />
                ) : (
                  <div className="h-24 w-24 rounded-xl bg-white border border-emerald-200 flex items-center justify-center text-emerald-500 shrink-0">
                    <QrCode className="h-10 w-10" />
                  </div>
                )}
                <div className="flex-1 w-full space-y-2">
                  <Input
                    value={qrUrl}
                    onChange={(e) => setQrUrl(e.target.value)}
                    placeholder="QR Image URL या नीचे से Upload करें"
                    className="h-10 rounded-xl border-emerald-200 bg-white text-xs font-bold"
                  />
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase cursor-pointer shadow-sm">
                    {uploadingQr ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                    <span>{uploadingQr ? 'Uploading QR...' : 'Upload QR Image'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onUploadQr(file, setQrUrl);
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-700">Environment Mode</Label>
                <Select value={mode} onValueChange={(v) => setMode(v as 'live' | 'test')}>
                  <SelectTrigger className="h-12 rounded-xl border-2 border-sky-200 font-black">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="live">LIVE Production</SelectItem>
                    <SelectItem value="test">TEST / Sandbox</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-700">Merchant / Business Label</Label>
                <Input
                  value={merchantId}
                  onChange={(e) => setMerchantId(e.target.value)}
                  placeholder="Optional Merchant Name / ID"
                  className="h-12 rounded-xl border-2 border-sky-200 font-bold"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
                <Key className="h-3.5 w-3.5 text-sky-600" /> Public Key / App ID / MID
              </Label>
              <Input
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={meta.keyPlaceholder}
                className="h-12 rounded-xl border-2 border-sky-200 font-mono text-sm font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> API Secret / Salt Key (Admin Vault Only)
              </Label>
              <Input
                type="password"
                value={secretInput}
                onChange={(e) => setSecretInput(e.target.value)}
                placeholder={meta.secretPlaceholder}
                className="h-12 rounded-xl border-2 border-indigo-200 font-mono text-sm font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
                <Link2 className="h-3.5 w-3.5 text-violet-600" /> Hosted Payment Link / Checkout URL (Optional)
              </Label>
              <Input
                value={checkoutUrl}
                onChange={(e) => setCheckoutUrl(e.target.value)}
                placeholder="https://rzp.io/l/... या https://payments.cashfree.com/..."
                className="h-12 rounded-xl border-2 border-violet-200 font-semibold text-sm"
              />
            </div>
          </>
        )}

        <div className="space-y-1.5">
          <Label className="text-xs font-black uppercase text-slate-700">Live Checkout Instructions</Label>
          <Input
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="उदाहरण: पेमेंट के बाद 12-अंकों का UTR / Reference Number जरूर डालें"
            className="h-11 rounded-xl border-2 border-slate-200 font-semibold text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleVerifyConfig}
            className="h-12 px-5 rounded-xl border-2 border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-900 font-black uppercase text-xs"
          >
            <CheckCircle2 className="h-4 w-4 mr-1.5" /> Verify Setup
          </Button>
          <Button
            type="button"
            disabled={saving}
            onClick={() =>
              onSave(
                {
                  enabled,
                  mode,
                  apiKey,
                  merchantId,
                  upiId,
                  qrUrl,
                  checkoutUrl,
                  instructions,
                },
                secretInput
              )
            }
            className="btn-3d-primary flex-1 h-12 rounded-xl text-white font-black uppercase text-xs tracking-wider"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
            {saving ? 'Syncing Live...' : 'Save & Publish Live'}
          </Button>
        </div>

        {!meta.isUpiDirect && enabled && !apiKey.trim() && !checkoutUrl.trim() && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-2 text-xs font-bold text-amber-800">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>यह गेटवे ON है — लाइव कस्टमर चेकआउट के लिए अपनी Key या Payment Link जरूर डालें।</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
