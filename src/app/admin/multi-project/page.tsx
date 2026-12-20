'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Globe,
  ShieldCheck,
  Lock,
  RefreshCw,
  Code,
  Send,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Save,
  ArrowRight,
  KeyRound,
  Link2,
  ExternalLink,
  CheckCircle2,
  Sparkles,
  BookOpen,
  UserCheck,
  Database,
  SearchCheck,
} from 'lucide-react';
import { useUser, useFirestore, useDoc, useCollection } from '@/firebase';
import { doc, setDoc, collection, query, limit } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

function generateSecureSecret(): string {
  const bytes = new Uint8Array(20);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `DKG_SYNC_${hex}`;
}

function normalizeWebsiteBase(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return withProto.replace(/\/+$/, '');
}

export default function ExternalWebsiteBridgeHub() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const bridgeDocRef = useMemo(
    () => (db && user ? doc(db, 'system_config', 'webhook_bridge') : null),
    [db, user]
  );
  const candidatesQuery = useMemo(
    () => (db && user ? query(collection(db, 'candidates'), limit(100)) : null),
    [db, user]
  );

  const { data: bridgeConfig, loading: configLoading } = useDoc<any>(bridgeDocRef);
  const { data: candidates } = useCollection<any>(candidatesQuery);

  const [originUrl, setOriginUrl] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [webhookSecret, setWebhookSecret] = useState('');
  const [externalWebsiteUrl, setExternalWebsiteUrl] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [saving, setSaving] = useState(false);
  const [codeTab, setCodeTab] = useState<'full_js' | 'track_js' | 'php' | 'curl'>('full_js');
  const [selectedPreviewRefId, setSelectedPreviewRefId] = useState('');

  // Live test sync form state (supports testing API 1, API 2, and API 3 live)
  const [testApiMode, setTestApiMode] = useState<'vendor_sync' | 'track_referral'>('vendor_sync');
  const [testTrackStatus, setTestTrackStatus] = useState<'joined' | 'verified'>('verified');
  const [testExternalVendorId, setTestExternalVendorId] = useState('');
  const [testReferralId, setTestReferralId] = useState('');
  const [testVendorName, setTestVendorName] = useState('');
  const [testShopName, setTestShopName] = useState('');
  const [testMobile, setTestMobile] = useState('');
  const [testCity, setTestCity] = useState('');
  const [testAddress, setTestAddress] = useState('');
  const [testWebsite, setTestWebsite] = useState('');
  const [testHasSubscription, setTestHasSubscription] = useState(true);
  const [testSubscriptionPlan, setTestSubscriptionPlan] = useState('Gold Plan');
  const [testSubscriptionAmount, setTestSubscriptionAmount] = useState('499');
  const [testing, setTesting] = useState(false);
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [verifyResult, setVerifyResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string; payload?: any } | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOriginUrl(window.location.origin);
    }
  }, []);

  useEffect(() => {
    if (bridgeConfig) {
      setEnabled(bridgeConfig.enabled !== false);
      setWebhookSecret(bridgeConfig.webhookSecret || '');
      const savedSite = bridgeConfig.externalWebsiteUrl || '';
      setExternalWebsiteUrl(savedSite);
      setTestWebsite((prev) => prev || savedSite);
    } else if (!configLoading) {
      setWebhookSecret((prev) => prev || generateSecureSecret());
    }
  }, [bridgeConfig, configLoading]);

  const portalBase = originUrl || 'https://your-portal-domain.com';
  const trackReferralEndpointUrl = `${portalBase}/api/track-referral`;
  const syncEndpointUrl = `${portalBase}/api/referrals/vendor-sync`;
  const verifyEndpointUrl = `${portalBase}/api/referrals/verify?code=REF-XXXXXX`;
  const normalizedSiteUrl = normalizeWebsiteBase(externalWebsiteUrl);

  const availableReferralIds = useMemo(() => {
    const seen = new Set<string>();
    const unique: Array<{ uid: string; code: string; candidateId: string; name: string }> = [];
    for (const c of candidates || []) {
      const uid = String(c.id || c.uid || '').trim();
      const code = String(c.referralId || c.candidateId || '').trim().toUpperCase();
      if (code.length < 3 || seen.has(code)) continue;
      seen.add(code);
      unique.push({
        uid: uid || code,
        code,
        candidateId: String(c.candidateId || code).trim().toUpperCase(),
        name: c.name || c.email || 'Agent',
      });
    }
    return unique;
  }, [candidates]);

  const previewRefCode = selectedPreviewRefId || availableReferralIds[0]?.code || 'DG-AGT-1001';
  const generatedExternalRefLink = normalizedSiteUrl
    ? `${normalizedSiteUrl}/?ref=${encodeURIComponent(previewRefCode)}`
    : `https://your-connected-website.com/?ref=${encodeURIComponent(previewRefCode)}`;

  const copyText = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast({ title: `${label} Copied!`, description: 'Ab aap ise seedha apni external website mein paste kar sakte hain.' });
  };

  const syncReferralRegistryForCode = async (targetCode?: string) => {
    if (!db || !user) return 0;
    const nowIso = new Date().toISOString();
    const list = targetCode
      ? availableReferralIds.filter(
          (item) => item.code === targetCode.trim().toUpperCase() || item.candidateId === targetCode.trim().toUpperCase()
        )
      : availableReferralIds;

    let synced = 0;
    await Promise.all(
      list.map(async (item) => {
        if (!item.uid || !item.code) return;
        const codesToRegister = Array.from(new Set([item.code, item.candidateId].filter((c) => c.length >= 3)));
        for (const code of codesToRegister) {
          await setDoc(
            doc(db, 'referral_codes', code),
            {
              code,
              candidateUid: item.uid,
              candidateName: item.name,
              candidateId: item.candidateId,
              referralId: item.code,
              active: true,
              updatedAt: nowIso,
            },
            { merge: true }
          );
          synced += 1;
        }
      })
    );
    return synced;
  };

  const handleSaveConfig = async () => {
    if (!db || !user) return;
    const cleanSecret = webhookSecret.trim();
    if (cleanSecret.length < 12) {
      toast({
        title: 'Secret Key Bahut Chhoti Hai',
        description: 'Webhook Secret kam se kam 12 characters ka hona chahiye.',
        variant: 'destructive',
      });
      return;
    }

    const cleanWebsite = normalizeWebsiteBase(externalWebsiteUrl);
    setSaving(true);
    try {
      await setDoc(
        doc(db, 'system_config', 'webhook_bridge'),
        {
          enabled,
          webhookSecret: cleanSecret,
          externalWebsiteUrl: cleanWebsite,
          updatedAt: new Date().toISOString(),
          updatedBy: user.email || user.uid,
        },
        { merge: true }
      );
      const syncedCodes = await syncReferralRegistryForCode();
      setExternalWebsiteUrl(cleanWebsite);
      if (cleanWebsite) {
        setTestWebsite(cleanWebsite);
      }
      toast({
        title: 'Website Bridge Connected & Active!',
        description: cleanWebsite
          ? `${cleanWebsite} live connected hai aur ${syncedCodes} Agent Refer IDs API ke liye sync ho gaye hain.`
          : `Webhook Bridge LIVE hai (${syncedCodes} Agent Refer IDs API ke liye synced).`,
      });
    } catch (err) {
      console.error('Failed to save webhook bridge config:', err);
      toast({ title: 'Save Failed', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyReferIdLive = async () => {
    const codeToCheck = (testReferralId || previewRefCode).trim().toUpperCase();
    if (!codeToCheck || codeToCheck.length < 3) {
      toast({ title: 'Refer ID Enter Karein', description: 'Verify karne ke liye Agent Refer ID dalein.', variant: 'destructive' });
      return;
    }
    setVerifyingCode(true);
    setVerifyResult(null);
    try {
      await syncReferralRegistryForCode(codeToCheck);
      const res = await fetch(`/api/referrals/verify?code=${encodeURIComponent(codeToCheck)}`);
      const json = await res.json();
      if (res.ok && json.valid) {
        setVerifyResult({
          ok: true,
          message: `API 3 LIVE OK: Refer ID "${json.referralId}" VERIFIED (Agent: ${json.agentName})`,
        });
      } else {
        setVerifyResult({
          ok: false,
          message: json.error || 'Refer ID not found in registry.',
        });
      }
    } catch (err: any) {
      setVerifyResult({ ok: false, message: err?.message || 'Network error while verifying Refer ID.' });
    } finally {
      setVerifyingCode(false);
    }
  };

  const handleRunLiveTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bridgeConfig?.webhookSecret) {
      toast({
        title: 'Pehle Bridge Config Save Karein',
        description: 'Live Test chalane se pehle upar "Save & Connect Website Bridge" button dabayein.',
        variant: 'destructive',
      });
      return;
    }
    if (bridgeConfig.enabled === false) {
      toast({
        title: 'Bridge Disabled Hai',
        description: 'Pehle "Enable External Website Sync" ko Enabled karke Save karein.',
        variant: 'destructive',
      });
      return;
    }
    const activeSecret = webhookSecret.trim();
    if (activeSecret !== String(bridgeConfig.webhookSecret).trim()) {
      toast({
        title: 'New Secret Key Save Karein',
        description: 'Aapne Secret Key badli hai — pehle upar "Save & Connect Website Bridge" click karein.',
        variant: 'destructive',
      });
      return;
    }
    if (!testReferralId.trim() || (!testVendorName.trim() && !testShopName.trim())) {
      toast({
        title: 'Details Incomplete',
        description: 'Valid Agent Referral ID aur Vendor / Shop Name zaroor bharein.',
        variant: 'destructive',
      });
      return;
    }

    setTesting(true);
    setTestResult(null);
    try {
      const cleanRef = testReferralId.trim().toUpperCase();
      // Ensure this candidate's Refer ID exists in `referral_codes` so live API resolves it cleanly
      await syncReferralRegistryForCode(cleanRef);

      if (testApiMode === 'track_referral') {
        const cleanVendorId =
          testExternalVendorId.trim().replace(/[^a-zA-Z0-9_-]/g, '') || `VND_${Date.now()}`;
        const res = await fetch('/api/track-referral', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': activeSecret,
          },
          body: JSON.stringify({
            referral_id: cleanRef,
            vendor_id: cleanVendorId,
            vendor_name: testVendorName.trim() || testShopName.trim(),
            business_name: testShopName.trim() || testVendorName.trim(),
            phone: testMobile.trim() || '9876543210',
            status: testTrackStatus,
            hasSubscription: testHasSubscription,
            subscriptionStatus: testHasSubscription ? 'subscribed' : 'without_subscription',
            subscriptionPlan: testHasSubscription ? (testSubscriptionPlan.trim() || 'Paid Subscription') : 'Free / No Subscription',
            subscriptionAmount: testHasSubscription ? Number(testSubscriptionAmount || 0) : 0,
            timestamp: new Date().toISOString(),
          }),
        });
        const json = await res.json();
        if (res.ok && json.success) {
          setTestExternalVendorId(cleanVendorId);
          setTestResult({
            ok: true,
            message: `API 1 LIVE SUCCESS! Vendor ID "${cleanVendorId}" (${testTrackStatus.toUpperCase()} • ${testHasSubscription ? 'With Subscription' : 'Without Subscription'}) Agent "${cleanRef}" ke Dashboard counters aur Referred Vendors List mein LIVE update ho gaya!`,
            payload: json,
          });
          toast({ title: 'API 1 (/api/track-referral) Worked!', description: `Status "${testTrackStatus}" synced for ${cleanRef}.` });
        } else {
          setTestResult({
            ok: false,
            message: json.error || 'Track referral API failed.',
            payload: json,
          });
        }
      } else {
        const res = await fetch('/api/referrals/vendor-sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-webhook-secret': activeSecret,
          },
          body: JSON.stringify({
            referralId: cleanRef,
            vendorName: testVendorName.trim(),
            shopName: testShopName.trim() || testVendorName.trim(),
            mobile: testMobile.trim(),
            city: testCity.trim(),
            address: testAddress.trim(),
            website: normalizeWebsiteBase(testWebsite) || normalizedSiteUrl || originUrl,
            externalVendorId: testExternalVendorId.trim().replace(/[^a-zA-Z0-9_-]/g, '') || undefined,
            category: 'External Website Vendor',
            hasSubscription: testHasSubscription,
            subscriptionStatus: testHasSubscription ? 'subscribed' : 'without_subscription',
            subscriptionPlan: testHasSubscription ? (testSubscriptionPlan.trim() || 'Paid Subscription') : 'Free / No Subscription',
            subscriptionAmount: testHasSubscription ? Number(testSubscriptionAmount || 0) : 0,
            status: 'Verified',
            commission: 250,
          }),
        });
        const json = await res.json();
        if (res.ok && json.success) {
          setTestResult({
            ok: true,
            message: `API 2 LIVE SUCCESS! Vendor "${json.shopName}" (${json.hasSubscription ? `With Subscription: ${json.subscriptionPlan}` : 'Without Subscription'}) ab Agent "${json.referredBy}" (${json.referralId}) ke Dashboard aur Admin Panel dono mein LIVE dikh raha hai!`,
            payload: json,
          });
          toast({ title: 'API 2 (/api/referrals/vendor-sync) Worked!', description: `Agent ${json.referredBy} ke dashboard mein sync ho gaya!` });
        } else {
          setTestResult({
            ok: false,
            message: json.error || 'Sync failed.',
            payload: json,
          });
        }
      }
    } catch (err: any) {
      setTestResult({ ok: false, message: err?.message || 'Network error during test sync.' });
    } finally {
      setTesting(false);
    }
  };

  const fullVendorJsSnippet = `// 1) Apni Connected Website (${normalizedSiteUrl || 'https://your-website.com'}) par URL se Agent Refer ID auto-capture karein:
const params = new URLSearchParams(window.location.search);
const autoReferId = params.get("ref") || ""; // e.g. "${previewRefCode}"

// 2) (Optional) Form mein Refer ID live verify karein:
async function verifyAgentReferId(referId) {
  const res = await fetch("${portalBase}/api/referrals/verify?code=" + encodeURIComponent(referId));
  return await res.json(); // { valid: true, agentName: "..." }
}

// 3) Vendor submit hote hi SAARI DETAILS is Portal + Agent Dashboard par LIVE bhejein:
async function syncVendorToAgentDashboard(vendorData) {
  const response = await fetch("${syncEndpointUrl}", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-webhook-secret": "PASTE_YOUR_WEBHOOK_SECRET_HERE"
    },
    body: JSON.stringify({
      referralId: vendorData.referralId || autoReferId, // Agent ka Refer ID
      vendorName: vendorData.ownerName,                 // Vendor Owner Name
      shopName: vendorData.shopName,                    // Shop / Business Name
      mobile: vendorData.mobile,                        // Vendor Mobile
      email: vendorData.email,                          // Vendor Email
      category: vendorData.category,                    // Business Category
      address: vendorData.address,                      // Full Shop Address
      city: vendorData.city,
      state: vendorData.state,
      pincode: vendorData.pincode,
      website: "${normalizedSiteUrl || 'https://your-website.com'}",
      externalVendorId: vendorData.id,                  // Unique Vendor ID (subscription update par same ID bhejein)
      hasSubscription: Boolean(vendorData.hasSubscription), // true = Subscription liya, false = Bagair Subscription
      subscriptionStatus: vendorData.hasSubscription ? "subscribed" : "without_subscription",
      subscriptionPlan: vendorData.planName || (vendorData.hasSubscription ? "Paid Plan" : "Free / No Subscription"),
      subscriptionAmount: Number(vendorData.subscriptionAmount || 0),
      status: "Verified",                               // "Pending" ya "Verified"
      commission: 250
    })
  });
  return await response.json();
}`;

  const trackReferralJsSnippet = `// Live Joined / Verified Status & Subscription Sync API (POST /api/track-referral)
// Duplicate counting automatically prevented per vendor_id!
async function trackDukaangoVendorStatus(vendor) {
  const response = await fetch("${trackReferralEndpointUrl}", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": "PASTE_YOUR_WEBHOOK_SECRET_HERE"
    },
    body: JSON.stringify({
      referral_id: vendor.referralId,   // Agent ka Refer ID (e.g. "${previewRefCode}")
      vendor_id: vendor.id,             // Unique Vendor ID
      vendor_name: vendor.ownerName,    // Vendor Owner Name
      business_name: vendor.shopName,   // Shop / Business Name
      phone: vendor.mobile,             // Vendor Phone Number
      status: "verified",               // "joined" ya "verified"
      hasSubscription: Boolean(vendor.hasSubscription),
      subscriptionStatus: vendor.hasSubscription ? "subscribed" : "without_subscription",
      subscriptionPlan: vendor.planName || "Free / No Subscription",
      subscriptionAmount: Number(vendor.subscriptionAmount || 0),
      timestamp: new Date().toISOString()
    })
  });
  return await response.json();
}`;

  const phpSnippet = `<?php
// Apni PHP Website (${normalizedSiteUrl || 'https://your-website.com'}) mein Vendor Submit hone par call karein:
$payload = [
  "referralId" => $referralId, // Agent ka Refer ID (e.g. "${previewRefCode}")
  "vendorName" => $vendorName,
  "shopName" => $shopName,
  "mobile" => $mobile,
  "email" => $email,
  "category" => $category,
  "address" => $address,
  "city" => $city,
  "state" => $state,
  "pincode" => $pincode,
  "website" => "${normalizedSiteUrl || 'https://your-vendor-website.com'}",
  "externalVendorId" => $vendorId,
  "hasSubscription" => (bool)$hasSubscription, // true = With Subscription, false = Without Subscription
  "subscriptionStatus" => $hasSubscription ? "subscribed" : "without_subscription",
  "subscriptionPlan" => $planName ?: "Free / No Subscription",
  "subscriptionAmount" => (float)$subscriptionAmount,
  "status" => "Verified",
  "commission" => 250
];

$ch = curl_init("${syncEndpointUrl}");
curl_setopt_array($ch, [
  CURLOPT_POST => true,
  CURLOPT_RETURNTRANSFER => true,
  CURLOPT_HTTPHEADER => [
    "Content-Type: application/json",
    "x-webhook-secret: PASTE_YOUR_WEBHOOK_SECRET_HERE"
  ],
  CURLOPT_POSTFIELDS => json_encode($payload)
]);
$result = curl_exec($ch);
curl_close($ch);`;

  const curlSnippet = `curl -X POST "${syncEndpointUrl}" \\
  -H "Content-Type: application/json" \\
  -H "x-webhook-secret: PASTE_YOUR_WEBHOOK_SECRET_HERE" \\
  -d '{
    "referralId": "${previewRefCode}",
    "vendorName": "Ramesh Sharma",
    "shopName": "Sharma Electronics",
    "mobile": "9876543210",
    "category": "Electronics",
    "address": "Main Market Road",
    "city": "Mumbai",
    "state": "Maharashtra",
    "pincode": "400001",
    "externalVendorId": "VND_101",
    "hasSubscription": true,
    "subscriptionStatus": "subscribed",
    "subscriptionPlan": "Gold Plan",
    "subscriptionAmount": 499,
    "website": "${normalizedSiteUrl || 'https://your-vendor-website.com'}",
    "status": "Verified",
    "commission": 250
  }'`;

  const activeSnippet =
    codeTab === 'full_js'
      ? fullVendorJsSnippet
      : codeTab === 'track_js'
      ? trackReferralJsSnippet
      : codeTab === 'php'
      ? phpSnippet
      : curlSnippet;

  return (
    <div className="space-y-8 pb-24 max-w-7xl mx-auto animate-in fade-in duration-700">
      {/* 3D HERO HEADER */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 box-3d-sky p-7 sm:p-10 rounded-[36px] text-slate-950 relative overflow-hidden">
        <div className="space-y-3 relative z-10">
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge className="bg-gradient-to-r from-sky-600 to-indigo-700 text-white border-none px-4 py-1.5 rounded-full font-black text-[11px] uppercase tracking-widest shadow-md">
              <Sparkles className="h-3.5 w-3.5 mr-1.5" /> External Website Referral Bridge
            </Badge>
            {normalizedSiteUrl && bridgeConfig?.enabled && (
              <Badge className="bg-emerald-600 text-white border-none px-4 py-1.5 rounded-full font-black text-[11px] uppercase tracking-wider shadow-md">
                <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" /> Connected: {normalizedSiteUrl.replace(/^https?:\/\//i, '')}
              </Badge>
            )}
          </div>
          <h1 className="text-3xl lg:text-5xl font-black tracking-tight uppercase leading-none text-slate-950">
            WEBSITE REFERRAL <span className="text-indigo-700">SYNC HUB</span>
          </h1>
          <p className="text-slate-900 font-extrabold text-sm sm:text-base max-w-3xl leading-relaxed">
            अपनी दूसरी वेबसाइट को इस पोर्टल से सीधे जोड़ें — जैसे ही आपकी वेबसाइट पर कोई वेंडर किसी एजेंट का <strong>Refer ID</strong> डालेगा, उस वेंडर का <strong>पूरा नाम, शॉप, मोबाइल, पता और स्टेटस</strong> अपने-आप उसी एजेंट के डैशबोर्ड और एडमिन पैनल में <strong>LIVE</strong> दिखने लगेगा।
          </p>
        </div>
        <Button
          asChild
          className="relative z-10 h-13 px-7 btn-3d-primary text-white rounded-2xl font-black uppercase text-xs tracking-widest border-b-4 border-indigo-900 active:translate-y-0.5 shrink-0"
        >
          <Link href="/admin/referrals">
            View Synced Vendors <ArrowRight className="ml-2 h-4 w-4" />
          </Link>
        </Button>
      </header>

      {/* 3D API EXPLAINER GUIDE: KAUN SI API KIS KAAM KI HAI */}
      <section className="box-3d-global rounded-[36px] p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-slate-200/80 pb-4">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-indigo-600 to-sky-600 text-white flex items-center justify-center shadow-[0_5px_0_0_#312e81] border-2 border-white shrink-0">
              <BookOpen className="h-6 w-6 stroke-[2.5]" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-slate-950">
                API Guide — कौन सी API किस काम की है?
              </h2>
              <p className="text-xs sm:text-sm font-extrabold text-slate-700">
                हर API का साफ़ उपयोग समझें और अपनी दूसरी वेबसाइट में सही API जोड़ें
              </p>
            </div>
          </div>
          <Badge className="w-fit bg-indigo-100 text-indigo-900 border-2 border-indigo-300 px-3.5 py-1.5 rounded-xl font-black text-[11px] uppercase">
            Auto-Sync To Agent Dashboard
          </Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* API 1 Card */}
          <div className="box-3d-emerald rounded-[28px] p-5 space-y-3 flex flex-col justify-between">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="h-10 w-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-[0_4px_0_0_#065f46] border border-white">
                  <UserCheck className="h-5 w-5 stroke-[2.5]" />
                </span>
                <Badge className="bg-emerald-700 text-white font-black text-[10px] uppercase px-2.5 py-1 rounded-lg">
                  POST · Header: x-api-key
                </Badge>
              </div>
              <h3 className="text-base font-black uppercase text-emerald-950 leading-snug">
                1. Referral Tracking Webhook
              </h3>
              <p className="font-mono text-xs font-black text-emerald-900 bg-white/90 border-2 border-emerald-300 rounded-xl px-3 py-1.5 break-all">
                /api/track-referral
              </p>
              <p className="text-xs font-extrabold text-slate-900 leading-relaxed">
                <strong>किस काम की है:</strong> जब आपकी वेबसाइट पर वेंडर <strong>Joined</strong> या <strong>Verified</strong> हो, तब एजेंट के डैशबोर्ड के लाइव कार्ड्स (<strong>Total Vendors Joined</strong> &amp; <strong>Total Vendors Verified</strong>) और <strong>Referred Vendors List</strong> को तुरंत अपडेट करती है (एक ही वेंडर दो बार काउंट नहीं होता)।
              </p>
            </div>
            <p className="text-[11px] font-black text-emerald-900 uppercase pt-2 border-t border-emerald-300/80">
              Best For: Live Status (Joined → Verified) &amp; Counters
            </p>
          </div>

          {/* API 2 Card */}
          <div className="box-3d-blue rounded-[28px] p-5 space-y-3 flex flex-col justify-between">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="h-10 w-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-[0_4px_0_0_#1e3a8a] border border-white">
                  <Database className="h-5 w-5 stroke-[2.5]" />
                </span>
                <Badge className="bg-blue-700 text-white font-black text-[10px] uppercase px-2.5 py-1 rounded-lg">
                  POST · x-webhook-secret
                </Badge>
              </div>
              <h3 className="text-base font-black uppercase text-blue-950 leading-snug">
                2. Full Vendor Details Sync API
              </h3>
              <p className="font-mono text-xs font-black text-blue-900 bg-white/90 border-2 border-blue-300 rounded-xl px-3 py-1.5 break-all">
                /api/referrals/vendor-sync
              </p>
              <p className="text-xs font-extrabold text-slate-900 leading-relaxed">
                <strong>किस काम की है:</strong> आपकी कनेक्टेड वेबसाइट से वेंडर का <strong>सारा डिटेल</strong> (Shop Name, Owner, Mobile, Email, Address, City, State, Pincode, GST, PAN, Website, Commission) सीधे इस प्रोजेक्ट में लाती है — और <strong>उसी एजेंट के डैशबोर्ड + एडमिन पैनल</strong> दोनों में लाइव दिखाती है!
              </p>
            </div>
            <p className="text-[11px] font-black text-blue-900 uppercase pt-2 border-t border-blue-300/80">
              Best For: Full Vendor Profile + Agent Dashboard Sync
            </p>
          </div>

          {/* API 3 Card */}
          <div className="box-3d-amber rounded-[28px] p-5 space-y-3 flex flex-col justify-between">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="h-10 w-10 rounded-xl bg-amber-600 text-white flex items-center justify-center shadow-[0_4px_0_0_#78350f] border border-white">
                  <SearchCheck className="h-5 w-5 stroke-[2.5]" />
                </span>
                <Badge className="bg-amber-700 text-white font-black text-[10px] uppercase px-2.5 py-1 rounded-lg">
                  GET · Public Verify
                </Badge>
              </div>
              <h3 className="text-base font-black uppercase text-amber-950 leading-snug">
                3. Live Refer ID Verify API
              </h3>
              <p className="font-mono text-xs font-black text-amber-950 bg-white/90 border-2 border-amber-300 rounded-xl px-3 py-1.5 break-all">
                /api/referrals/verify?code=ID
              </p>
              <p className="text-xs font-extrabold text-slate-900 leading-relaxed">
                <strong>किस काम की है:</strong> आपकी वेबसाइट के फॉर्म में जब वेंडर किसी एजेंट का <strong>Refer ID</strong> डाले, तो फॉर्म सबमिट होने से पहले ही यह API चेक करके बताती है कि Refer ID असली है या नहीं और किस एजेंट का नाम है।
              </p>
            </div>
            <p className="text-[11px] font-black text-amber-950 uppercase pt-2 border-t border-amber-300/80">
              Best For: Instant Refer ID Validation Before Submit
            </p>
          </div>
        </div>
      </section>

      {/* MAIN 3D WORKSPACE GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Bridge Config + Endpoints + Live Test */}
        <div className="lg:col-span-6 space-y-8">
          {/* BOX 1: Bridge Credentials, Website Connection & Endpoints */}
          <Card className="box-3d-global rounded-[36px] bg-white overflow-hidden">
            <CardHeader className="p-7 sm:p-8 border-b-2 border-sky-200 bg-gradient-to-r from-sky-50 via-indigo-50 to-blue-50 flex flex-row items-center justify-between gap-4">
              <div>
                <CardTitle className="text-xl sm:text-2xl font-black text-slate-950 uppercase tracking-tight">
                  1. Website Connection &amp; APIs
                </CardTitle>
                <CardDescription className="text-xs sm:text-sm font-extrabold text-slate-700 mt-1">
                  अपनी वेबसाइट का लिंक और Secret Key सेव करके लाइव कनेक्शन चालू करें
                </CardDescription>
              </div>
              <Badge
                className={cn(
                  'rounded-full px-4 py-1.5 font-black text-[11px] uppercase border-2 shadow-sm shrink-0',
                  bridgeConfig?.enabled
                    ? 'bg-emerald-100 text-emerald-900 border-emerald-400'
                    : 'bg-amber-100 text-amber-900 border-amber-400'
                )}
              >
                {bridgeConfig?.enabled ? '● Bridge Active' : 'Not Saved Yet'}
              </Badge>
            </CardHeader>

            <CardContent className="p-6 sm:p-8 space-y-5">
              {/* Highlighted External Website Connection Box */}
              <div className="box-3d-violet rounded-[24px] p-5 space-y-3">
                <Label className="text-xs font-black uppercase tracking-wider text-violet-950 flex items-center gap-2">
                  <Globe className="h-4 w-4 text-violet-700 stroke-[2.5]" />
                  आपकी External Website का लिंक (Connect Website URL) *
                </Label>
                <div className="flex gap-2">
                  <Input
                    value={externalWebsiteUrl}
                    onChange={(e) => setExternalWebsiteUrl(e.target.value)}
                    placeholder="https://your-existing-vendor-website.com"
                    className="h-12 rounded-2xl bg-white border-2 border-violet-300 font-black text-sm text-slate-950 shadow-inner"
                  />
                  {normalizedSiteUrl && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      asChild
                      className="h-12 w-12 rounded-2xl border-2 border-violet-400 bg-white text-violet-800 hover:bg-violet-100 shadow-[0_3px_0_0_#7c3aed] shrink-0"
                    >
                      <a href={normalizedSiteUrl} target="_blank" rel="noopener noreferrer" title="Open Connected Website">
                        <ExternalLink className="h-4 w-4 stroke-[2.5]" />
                      </a>
                    </Button>
                  )}
                </div>
                <p className="text-xs font-extrabold text-violet-950 leading-relaxed">
                  ऊपर अपनी वेबसाइट का लिंक डालकर नीचे <strong>Save &amp; Connect Website Bridge</strong> दबाएं — नीचे दिया गया Agent Refer Link और Code अपने-आप आपकी वेबसाइट के लिए तैयार हो जाएगा।
                </p>

                {/* Live Agent Referral Link Generator */}
                <div className="rounded-2xl bg-white/95 border-2 border-violet-300 p-3.5 space-y-2.5 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-violet-900">
                      Agent Refer ID Link (Website पर यही लिंक शेयर होगा):
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <Input
                      readOnly
                      value={generatedExternalRefLink}
                      className="h-11 rounded-xl bg-violet-50/70 border-2 border-violet-200 font-mono font-black text-xs text-slate-950"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => copyText(generatedExternalRefLink, 'Agent Website Referral Link')}
                      className="h-11 w-11 rounded-xl border-2 border-violet-400 bg-white text-violet-900 hover:bg-violet-100 shrink-0"
                    >
                      <Copy className="h-4 w-4 stroke-[2.5]" />
                    </Button>
                  </div>
                  {availableReferralIds.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {availableReferralIds.slice(0, 5).map((item, idx) => (
                        <button
                          key={`preview-${item.uid || 'cand'}-${item.code || 'ref'}-${idx}`}
                          type="button"
                          onClick={() => {
                            setSelectedPreviewRefId(item.code);
                            setTestReferralId(item.code);
                          }}
                          className={cn(
                            'px-2.5 py-1 rounded-lg border-2 font-black text-[10px] uppercase cursor-pointer transition-all',
                            previewRefCode === item.code
                              ? 'bg-violet-700 text-white border-violet-900 shadow-sm'
                              : 'bg-violet-50 hover:bg-violet-100 text-violet-950 border-violet-300'
                          )}
                        >
                          {item.code} ({item.name})
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Endpoint 1 */}
              <div className="box-3d-emerald rounded-[22px] p-4 space-y-2">
                <Label className="text-xs font-black uppercase tracking-wider text-emerald-950 block">
                  API 1 — Referral Tracking Webhook URL (POST · Header: x-api-key)
                </Label>
                <p className="text-[11px] font-extrabold text-emerald-900">
                  काम: वेंडर के Joined / Verified स्टेटस और Agent Dashboard के लाइव काउंटर्स अपडेट करने के लिए।
                </p>
                <div className="flex gap-2">
                  <Input
                    readOnly
                    value={trackReferralEndpointUrl}
                    className="h-12 rounded-2xl bg-white border-2 border-emerald-400 font-mono font-black text-xs text-slate-950"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => copyText(trackReferralEndpointUrl, 'Track Referral Webhook URL')}
                    className="h-12 w-12 rounded-2xl border-2 border-emerald-500 bg-white text-emerald-900 hover:bg-emerald-100 shadow-[0_3px_0_0_#059669] shrink-0"
                  >
                    <Copy className="h-4 w-4 stroke-[2.5]" />
                  </Button>
                </div>
              </div>

              {/* Endpoint 2 */}
              <div className="box-3d-blue rounded-[22px] p-4 space-y-2">
                <Label className="text-xs font-black uppercase tracking-wider text-blue-950 block">
                  API 2 — Full Vendor Profile Sync URL (POST · Header: x-webhook-secret)
                </Label>
                <p className="text-[11px] font-extrabold text-blue-900">
                  काम: दूसरी वेबसाइट से वेंडर का पूरा विवरण (नाम, दुकान, फोन, पता, शहर) सीधे Agent के Dashboard में भेजने के लिए।
                </p>
                <div className="flex gap-2">
                  <Input
                    readOnly
                    value={syncEndpointUrl}
                    className="h-12 rounded-2xl bg-white border-2 border-blue-400 font-mono font-black text-xs text-slate-950"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => copyText(syncEndpointUrl, 'Full Vendor Sync API URL')}
                    className="h-12 w-12 rounded-2xl border-2 border-blue-500 bg-white text-blue-900 hover:bg-blue-100 shadow-[0_3px_0_0_#2563eb] shrink-0"
                  >
                    <Copy className="h-4 w-4 stroke-[2.5]" />
                  </Button>
                </div>
              </div>

              {/* Endpoint 3 */}
              <div className="box-3d-amber rounded-[22px] p-4 space-y-2">
                <Label className="text-xs font-black uppercase tracking-wider text-amber-950 block">
                  API 3 — Refer ID Verify URL (GET · No Secret Required)
                </Label>
                <p className="text-[11px] font-extrabold text-amber-950">
                  काम: दूसरी वेबसाइट पर Agent का Refer ID सही है या नहीं — यह लाइव चेक करने के लिए।
                </p>
                <div className="flex gap-2">
                  <Input
                    readOnly
                    value={verifyEndpointUrl}
                    className="h-12 rounded-2xl bg-white border-2 border-amber-400 font-mono font-black text-xs text-slate-950"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => copyText(verifyEndpointUrl, 'Refer ID Verify URL')}
                    className="h-12 w-12 rounded-2xl border-2 border-amber-500 bg-white text-amber-950 hover:bg-amber-100 shadow-[0_3px_0_0_#d97706] shrink-0"
                  >
                    <Copy className="h-4 w-4 stroke-[2.5]" />
                  </Button>
                </div>
              </div>

              {/* Secret Key Box */}
              <div className="rounded-[24px] p-4 bg-slate-50 border-2 border-slate-300 shadow-[0_5px_0_0_#cbd5e1] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs font-black uppercase tracking-wider text-slate-950 flex items-center gap-1.5">
                    <KeyRound className="h-4 w-4 text-rose-600 stroke-[2.5]" />
                    Secret Key (x-webhook-secret / x-api-key)
                  </Label>
                  <button
                    type="button"
                    onClick={() => setWebhookSecret(generateSecureSecret())}
                    className="text-xs font-black text-indigo-700 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5 stroke-[2.5]" /> Regenerate
                  </button>
                </div>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-rose-600 stroke-[2.5]" />
                    <Input
                      type={showSecret ? 'text' : 'password'}
                      value={webhookSecret}
                      onChange={(e) => setWebhookSecret(e.target.value)}
                      placeholder="Enter or generate strong secret key"
                      className="h-12 pl-11 pr-11 rounded-2xl bg-white border-2 border-slate-300 font-mono font-black text-xs text-slate-950"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecret(!showSecret)}
                      aria-label={showSecret ? 'Hide secret' : 'Show secret'}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-700 hover:text-slate-950 cursor-pointer"
                    >
                      {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => copyText(webhookSecret, 'Webhook Secret Key')}
                    className="h-12 w-12 rounded-2xl border-2 border-slate-400 bg-white text-slate-950 shadow-[0_3px_0_0_#94a3b8] shrink-0"
                  >
                    <Copy className="h-4 w-4 stroke-[2.5]" />
                  </Button>
                </div>
              </div>

              {/* Toggle Box */}
              <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-100 border-2 border-slate-300 shadow-[0_4px_0_0_#cbd5e1]">
                <div>
                  <p className="text-xs sm:text-sm font-black text-slate-950 uppercase">
                    Enable External Website Sync
                  </p>
                  <p className="text-xs font-extrabold text-slate-700">
                    चालू रखने पर आपकी वेबसाइट से आने वाले सभी वेंडर लाइव सेव होंगे
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={enabled ? 'default' : 'outline'}
                  onClick={() => setEnabled(!enabled)}
                  className={cn(
                    'rounded-xl font-black uppercase text-xs px-4 h-10 border-b-4 active:translate-y-0.5',
                    enabled
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-900'
                      : 'bg-white text-slate-900 border-slate-400'
                  )}
                >
                  {enabled ? 'Enabled' : 'Disabled'}
                </Button>
              </div>

              <Button
                onClick={handleSaveConfig}
                disabled={saving}
                className="w-full h-14 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-black uppercase text-xs sm:text-sm tracking-widest shadow-xl border-b-4 border-indigo-950 active:translate-y-0.5 transition-all"
              >
                {saving ? (
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                ) : (
                  <Save className="mr-2 h-5 w-5 stroke-[2.5]" />
                )}
                Save &amp; Connect Website Bridge
              </Button>
            </CardContent>
          </Card>

          {/* BOX 2: Live End-to-End Test Form */}
          <Card className="box-3d-emerald rounded-[36px] bg-white overflow-hidden">
            <CardHeader className="p-7 sm:p-8 border-b-2 border-emerald-200 bg-gradient-to-r from-emerald-50 via-teal-50 to-sky-50">
              <CardTitle className="text-xl sm:text-2xl font-black text-slate-950 uppercase flex items-center gap-2.5">
                <Send className="h-6 w-6 text-emerald-700 stroke-[2.5]" /> 2. Live Website Sync Test
              </CardTitle>
              <CardDescription className="text-xs sm:text-sm font-extrabold text-slate-800 mt-1">
                यहीं से किसी Agent का Refer ID चुनकर टेस्ट करें — वेंडर का सारा डिटेल तुरंत उसी एजेंट के डैशबोर्ड पर LIVE दिखेगा!
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 sm:p-8 bg-white">
              <form onSubmit={handleRunLiveTest} className="space-y-4">
                {/* Mode Toggle: Test API 2 (/vendor-sync) or API 1 (/track-referral) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1.5 rounded-2xl bg-slate-100 border-2 border-slate-200">
                  <button
                    type="button"
                    onClick={() => setTestApiMode('vendor_sync')}
                    className={cn(
                      'py-2.5 px-3 rounded-xl text-xs font-black uppercase tracking-wide transition-all cursor-pointer',
                      testApiMode === 'vendor_sync'
                        ? 'bg-blue-600 text-white shadow-[0_3px_0_0_#1e3a8a]'
                        : 'text-slate-700 hover:bg-white'
                    )}
                  >
                    API 2: Full Vendor Sync
                  </button>
                  <button
                    type="button"
                    onClick={() => setTestApiMode('track_referral')}
                    className={cn(
                      'py-2.5 px-3 rounded-xl text-xs font-black uppercase tracking-wide transition-all cursor-pointer',
                      testApiMode === 'track_referral'
                        ? 'bg-emerald-600 text-white shadow-[0_3px_0_0_#065f46]'
                        : 'text-slate-700 hover:bg-white'
                    )}
                  >
                    API 1: Track Referral Webhook
                  </button>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-black uppercase text-slate-900">
                    Agent Referral ID (जिस एजेंट के डैशबोर्ड पर दिखाना है) *
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      value={testReferralId}
                      onChange={(e) => setTestReferralId(e.target.value)}
                      placeholder="e.g. DG-AGT-1001"
                      className="h-12 rounded-2xl border-2 border-slate-300 font-black uppercase text-slate-950"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={verifyingCode}
                      onClick={handleVerifyReferIdLive}
                      className="h-12 px-4 rounded-2xl border-2 border-amber-500 bg-amber-50 hover:bg-amber-100 text-amber-950 font-black uppercase text-[11px] shrink-0 shadow-[0_3px_0_0_#d97706]"
                    >
                      {verifyingCode ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <SearchCheck className="h-4 w-4 mr-1.5" /> Test API 3
                        </>
                      )}
                    </Button>
                  </div>

                  {verifyResult && (
                    <div
                      className={cn(
                        'px-3.5 py-2 rounded-xl border-2 text-xs font-black',
                        verifyResult.ok
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                          : 'bg-rose-50 border-rose-400 text-rose-900'
                      )}
                    >
                      {verifyResult.message}
                    </div>
                  )}

                  {availableReferralIds.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {availableReferralIds.slice(0, 6).map((item, idx) => (
                        <button
                          key={`test-${item.uid || 'cand'}-${item.code || 'ref'}-${idx}`}
                          type="button"
                          onClick={() => setTestReferralId(item.code)}
                          className="px-3 py-1.5 rounded-xl bg-indigo-100 hover:bg-indigo-200 text-indigo-950 border-2 border-indigo-300 font-black text-[11px] uppercase cursor-pointer shadow-[0_2px_0_0_#818cf8]"
                        >
                          {item.code} ({item.name})
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {testApiMode === 'track_referral' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3.5 rounded-2xl bg-emerald-50/80 border-2 border-emerald-200">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-black uppercase text-emerald-950">
                        Vendor ID (Duplicate Guard Key)
                      </Label>
                      <Input
                        value={testExternalVendorId}
                        onChange={(e) => setTestExternalVendorId(e.target.value)}
                        placeholder="Auto-generated (e.g. VND_101)"
                        className="h-11 rounded-xl border-2 border-emerald-300 bg-white font-mono font-black text-slate-950"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-black uppercase text-emerald-950">
                        Webhook Event Status *
                      </Label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setTestTrackStatus('joined')}
                          className={cn(
                            'h-11 rounded-xl border-2 font-black text-xs uppercase cursor-pointer',
                            testTrackStatus === 'joined'
                              ? 'bg-yellow-400 text-slate-950 border-yellow-600 shadow-sm'
                              : 'bg-white text-slate-700 border-slate-300'
                          )}
                        >
                          Joined
                        </button>
                        <button
                          type="button"
                          onClick={() => setTestTrackStatus('verified')}
                          className={cn(
                            'h-11 rounded-xl border-2 font-black text-xs uppercase cursor-pointer',
                            testTrackStatus === 'verified'
                              ? 'bg-emerald-600 text-white border-emerald-800 shadow-sm'
                              : 'bg-white text-slate-700 border-slate-300'
                          )}
                        >
                          Verified
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-black uppercase text-slate-900">Vendor Owner Name *</Label>
                    <Input
                      value={testVendorName}
                      onChange={(e) => setTestVendorName(e.target.value)}
                      placeholder="Vendor full name"
                      className="h-11 rounded-xl border-2 border-slate-300 font-extrabold text-slate-950"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-black uppercase text-slate-900">Shop / Business Name *</Label>
                    <Input
                      value={testShopName}
                      onChange={(e) => setTestShopName(e.target.value)}
                      placeholder="Shop / Business name"
                      className="h-11 rounded-xl border-2 border-slate-300 font-extrabold text-slate-950"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-black uppercase text-slate-900">Mobile Number</Label>
                    <Input
                      value={testMobile}
                      onChange={(e) => setTestMobile(e.target.value)}
                      placeholder="9876543210"
                      className="h-11 rounded-xl border-2 border-slate-300 font-extrabold text-slate-950"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-black uppercase text-slate-900">City</Label>
                    <Input
                      value={testCity}
                      onChange={(e) => setTestCity(e.target.value)}
                      placeholder="City"
                      className="h-11 rounded-xl border-2 border-slate-300 font-extrabold text-slate-950"
                    />
                  </div>
                </div>

                {testApiMode === 'vendor_sync' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-black uppercase text-slate-900">Full Shop Address</Label>
                      <Input
                        value={testAddress}
                        onChange={(e) => setTestAddress(e.target.value)}
                        placeholder="Shop address"
                        className="h-11 rounded-xl border-2 border-slate-300 font-extrabold text-slate-950"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-black uppercase text-slate-900">Connected Source Website</Label>
                      <Input
                        value={testWebsite}
                        onChange={(e) => setTestWebsite(e.target.value)}
                        placeholder={normalizedSiteUrl || 'https://myvendorwebsite.com'}
                        className="h-11 rounded-xl border-2 border-slate-300 font-extrabold text-slate-950"
                      />
                    </div>
                  </div>
                )}

                {/* Subscription Status Selector for Live Testing */}
                <div className="p-4 rounded-2xl bg-slate-50 border-2 border-slate-200 space-y-3">
                  <Label className="text-xs font-black uppercase text-slate-900 block">
                    Vendor Subscription Status (क्या वेंडर ने Subscription लिया है?)
                  </Label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setTestHasSubscription(true)}
                      className={cn(
                        'h-11 rounded-xl border-2 font-black text-xs uppercase cursor-pointer transition-all',
                        testHasSubscription
                          ? 'bg-emerald-600 text-white border-emerald-800 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-300'
                      )}
                    >
                      With Subscription
                    </button>
                    <button
                      type="button"
                      onClick={() => setTestHasSubscription(false)}
                      className={cn(
                        'h-11 rounded-xl border-2 font-black text-xs uppercase cursor-pointer transition-all',
                        !testHasSubscription
                          ? 'bg-orange-600 text-white border-orange-800 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-300'
                      )}
                    >
                      Without Subscription
                    </button>
                  </div>
                  {testHasSubscription && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="space-y-1">
                        <Label className="text-[11px] font-black uppercase text-slate-700">Plan Name</Label>
                        <Input
                          value={testSubscriptionPlan}
                          onChange={(e) => setTestSubscriptionPlan(e.target.value)}
                          placeholder="Gold Plan"
                          className="h-10 rounded-xl border-2 border-slate-300 bg-white font-bold"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] font-black uppercase text-slate-700">Subscription Amount (₹)</Label>
                        <Input
                          type="number"
                          value={testSubscriptionAmount}
                          onChange={(e) => setTestSubscriptionAmount(e.target.value)}
                          placeholder="499"
                          className="h-10 rounded-xl border-2 border-slate-300 bg-white font-bold"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <Button
                  type="submit"
                  disabled={testing}
                  className={cn(
                    'w-full h-13 text-white rounded-2xl font-black uppercase text-xs sm:text-sm tracking-widest border-b-4 active:translate-y-0.5 shadow-lg',
                    testApiMode === 'track_referral'
                      ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-900'
                      : 'bg-blue-600 hover:bg-blue-700 border-blue-900'
                  )}
                >
                  {testing ? (
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  ) : (
                    <Send className="mr-2 h-5 w-5 stroke-[2.5]" />
                  )}
                  {testApiMode === 'track_referral'
                    ? `Send Live API 1 (${testTrackStatus.toUpperCase()}) Webhook`
                    : 'Send Live API 2 Vendor To Agent Dashboard'}
                </Button>

                {testResult && (
                  <div
                    className={cn(
                      'p-4 rounded-2xl border-2 text-xs sm:text-sm font-extrabold shadow-sm',
                      testResult.ok
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                        : 'bg-rose-50 border-rose-400 text-rose-950'
                    )}
                  >
                    <p className="font-black uppercase mb-1">
                      {testResult.ok ? '✓ Success — Synced Live!' : '✗ Sync Failed'}
                    </p>
                    <p>{testResult.message}</p>
                  </div>
                )}
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Right: 3D Copy-Paste Code Box for External Website */}
        <div className="lg:col-span-6">
          <Card className="rounded-[36px] bg-slate-950 text-white border-2 border-indigo-500/60 shadow-[0_10px_0_0_#1e1b4b,0_24px_48px_-12px_rgba(15,23,42,0.7)] overflow-hidden h-full flex flex-col">
            <CardHeader className="p-7 sm:p-8 border-b-2 border-white/15 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="h-12 w-12 bg-indigo-600 rounded-2xl flex items-center justify-center shadow-[0_4px_0_0_#312e81] border border-indigo-400 shrink-0">
                    <Code className="h-6 w-6 text-white stroke-[2.5]" />
                  </div>
                  <div>
                    <CardTitle className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white">
                      3. External Website Connector Code
                    </CardTitle>
                    <CardDescription className="text-xs font-extrabold text-indigo-200 mt-1">
                      यह कोड अपनी कनेक्टेड वेबसाइट के वेंडर फॉर्म में पेस्ट करें
                    </CardDescription>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 bg-slate-900 p-1.5 rounded-2xl border-2 border-white/15">
                  {(
                    [
                      ['full_js', 'Full Sync JS'],
                      ['track_js', 'Track API JS'],
                      ['php', 'PHP'],
                      ['curl', 'cURL'],
                    ] as const
                  ).map(([tab, label]) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setCodeTab(tab)}
                      className={cn(
                        'px-3 py-1.5 rounded-xl text-[11px] font-black uppercase cursor-pointer transition-all',
                        codeTab === tab
                          ? 'bg-indigo-600 text-white shadow-[0_3px_0_0_#312e81]'
                          : 'text-slate-300 hover:text-white hover:bg-white/10'
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-6 sm:p-8 space-y-6 flex-1 flex flex-col">
              {/* Step-by-Step Bold Hindi/Hinglish Flow */}
              <div className="rounded-2xl bg-indigo-950/90 border-2 border-indigo-400/50 p-5 text-xs sm:text-sm font-extrabold text-white space-y-2.5 shadow-[0_5px_0_0_#1e1b4b]">
                <p className="font-black uppercase text-amber-300 flex items-center gap-2 text-sm">
                  <Link2 className="h-4 w-4 stroke-[2.5]" /> आपकी Website को Connect कैसे करें (4 आसान स्टेप्स):
                </p>
                <p className="leading-relaxed">
                  <strong>1. Website Link सेव करें:</strong> बाईं तरफ अपनी वेबसाइट का लिंक (
                  <span className="text-sky-300">{normalizedSiteUrl || 'https://your-website.com'}</span>) डालकर <strong>Save &amp; Connect</strong> दबाएं।
                </p>
                <p className="leading-relaxed">
                  <strong>2. Agent का Refer ID लें:</strong> हर एजेंट के पास अपना यूनिक <strong>Refer ID</strong> होता है (जैसे <span className="text-emerald-300">{previewRefCode}</span>)। वह अपनी वेबसाइट लिंक <span className="text-amber-200 font-mono">?ref=REFER_ID</span> के साथ वेंडर को शेयर करेगा या वेंडर फॉर्म में डालेगा।
                </p>
                <p className="leading-relaxed">
                  <strong>3. नीचे वाला कोड वेबसाइट में पेस्ट करें:</strong> जैसे ही वेंडर आपकी वेबसाइट पर रजिस्टर होगा, यह API पूरा डेटा इस प्रोजेक्ट में भेज देगी।
                </p>
                <p className="leading-relaxed">
                  <strong>4. उसी Agent के Dashboard में LIVE दिखेगा:</strong> जिस एजेंट का Refer ID डाला गया था, उस वेंडर के <strong>सारे डिटेल्स + Total Joined / Verified काउंट</strong> सीधे उसी एजेंट के डैशबोर्ड पर तुरंत दिखने लगेंगे!
                </p>
              </div>

              <div className="relative flex-1">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => copyText(activeSnippet, 'Integration Code')}
                  className="absolute top-3.5 right-3.5 bg-indigo-600 hover:bg-indigo-500 text-white border-b-4 border-indigo-900 rounded-xl font-black uppercase text-[11px] px-4 h-9 active:translate-y-0.5"
                >
                  <Copy className="h-3.5 w-3.5 mr-1.5 stroke-[2.5]" /> Copy Code
                </Button>
                <pre className="bg-black/80 p-6 pt-16 rounded-2xl border-2 border-indigo-500/30 font-mono text-xs font-bold text-emerald-300 overflow-x-auto leading-relaxed h-full min-h-[380px] shadow-inner">
                  <code>{activeSnippet}</code>
                </pre>
              </div>

              <div className="flex items-start gap-2.5 rounded-2xl bg-emerald-950/60 border border-emerald-500/40 p-4 text-xs font-extrabold text-emerald-100">
                <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5 stroke-[2.5]" />
                <span className="leading-relaxed">
                  SHA-256 सिग्नेचर से 100% सुरक्षित। कोड पेस्ट करने के बाद{' '}
                  <code className="text-amber-300 font-black">PASTE_YOUR_WEBHOOK_SECRET_HERE</code> की जगह अपनी ऊपर सेव की हुई Secret Key डाल दें।
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
