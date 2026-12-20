
'use client';

import { useState, useEffect, type FormEvent } from 'react';
import type { ProfileData } from '@/lib/types';
import { ProfileForm } from '@/app/(main)/settings/components/ProfileForm';
import { ShopPhotoUpload } from '@/app/(main)/settings/components/ShopPhotoUpload';
import { LogoUpload } from '@/app/(main)/settings/components/LogoUpload';
import { TaglineGenerator } from '@/app/(main)/settings/components/TaglineGenerator';
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Lock, Settings2, Save, Wifi, Activity, Database, Server, ShieldCheck, Cpu, IndianRupee, History, Diamond, Briefcase, Users, Zap, Percent, Phone, Mail, Clock, Loader2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { useVendorAuth } from '@/hooks/useVendorAuth';
import { useRouter } from 'next/navigation';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { format } from 'date-fns';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { useFirestore, useDoc } from '@/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { useMemo } from 'react';

const SETTINGS_KEY = 'jobconnect-platform-settings';
const AUDIT_LOG_KEY = 'jobconnect-settings-audit-log';
const SETTINGS_UNLOCKED_KEY = 'dukaango-settings-unlocked';

export default function AdminSettingsPage() {
  const { currentUser, updateCurrentUser, setAdminPassword, loading: authLoading } = useVendorAuth();
  const db = useFirestore();
  const { toast } = useToast();
  const router = useRouter();

  const [isUnlocked, setIsUnlocked] = useState(false);
  const [passwordAttempt, setPasswordAttempt] = useState('');
  const [isClient, setIsClient] = useState(false);
  const [savingSupport, setSavingSupport] = useState(false);
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [confirmAdminPassword, setConfirmAdminPassword] = useState('');
  const [savingAdminPassword, setSavingAdminPassword] = useState(false);
  const [adminPasswordFeedback, setAdminPasswordFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const supportDocRef = useMemo(
    () => (db ? doc(db, 'site_settings', 'contact_support') : null),
    [db]
  );
  const { data: liveSupportConfig } = useDoc<{
    supportPhone?: string;
    supportEmail?: string;
    supportHours?: string;
  }>(supportDocRef);

  const [supportForm, setSupportForm] = useState({
    supportPhone: '',
    supportEmail: '',
    supportHours: '',
  });

  useEffect(() => {
    if (liveSupportConfig) {
      setSupportForm({
        supportPhone: liveSupportConfig.supportPhone || '',
        supportEmail: liveSupportConfig.supportEmail || '',
        supportHours: liveSupportConfig.supportHours || '',
      });
    }
  }, [liveSupportConfig]);
  
  const platformDocRef = useMemo(
    () => (db ? doc(db, 'site_settings', 'platform_config') : null),
    [db]
  );
  const { data: livePlatformConfig } = useDoc<any>(platformDocRef);

  const [settings, setSettings] = useState({
    maintenanceMode: false,
    jobPostingsEnabled: true,
    candidateRegistrationEnabled: true,
    trainingModulesEnabled: true,
    payoutRequestsEnabled: true,
    referralSystemEnabled: true,
    commissionRate: 10,
    minPayoutAmount: 500,
    platformName: 'Dukaango JobConnect Pro',
    supportEmail: '',
    apiNodeStatus: 'Active',
    bridgeSyncEnabled: true,
    jwtExpiry: '24h',
    apiKeyRestriction: true
  });

  useEffect(() => {
    if (livePlatformConfig) {
      setSettings((prev) => ({ ...prev, ...livePlatformConfig }));
    }
  }, [livePlatformConfig]);

  const [auditLogs, setAuditLogs] = useLocalStorage<any[]>(AUDIT_LOG_KEY, []);

  useEffect(() => {
    setIsClient(true);
    if (typeof window === 'undefined' || authLoading) return;

    if (currentUser) {
      const sessionIsUnlocked = sessionStorage.getItem(SETTINGS_UNLOCKED_KEY) === 'true';
      if (!currentUser.password || sessionIsUnlocked) {
        setIsUnlocked(true);
      } else {
        setIsUnlocked(false);
      }
    } else {
      router.push('/login');
    }
  }, [currentUser, authLoading, router]);

  const handleToggle = (key: string) => {
    setSettings((prev: any) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleInputChange = (key: string, value: any) => {
    setSettings((prev: any) => ({ ...prev, [key]: value }));
  };

  const handleSaveFooterSupport = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (!db) return;

    const cleanPhone = supportForm.supportPhone.trim();
    const cleanEmail = supportForm.supportEmail.trim();
    const cleanHours = supportForm.supportHours.trim();

    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      toast({
        title: 'Invalid Email Format',
        description: 'Please enter a valid support email address.',
        variant: 'destructive',
      });
      return;
    }

    setSavingSupport(true);
    try {
      await setDoc(
        doc(db, 'site_settings', 'contact_support'),
        {
          supportPhone: cleanPhone,
          supportEmail: cleanEmail,
          supportHours: cleanHours,
          updatedAt: new Date().toISOString(),
          updatedBy: currentUser?.email || 'Admin',
        },
        { merge: true }
      );
      setSettings((prev: any) => ({ ...prev, supportEmail: cleanEmail }));
      setAuditLogs((prev: any) => [
        {
          id: Date.now(),
          action: 'FOOTER_SUPPORT_CONTACT_UPDATE',
          user: currentUser?.email || 'Admin_Master',
          time: new Date().toISOString(),
          status: 'Synced',
        },
        ...prev,
      ].slice(0, 10));
      toast({
        title: 'Footer Contact Details Updated!',
        description: 'Support Phone & Email are now live across the global website footer.',
      });
    } catch (err) {
      console.error('Failed to save footer support contact:', err);
      toast({
        title: 'Save Failed',
        description: 'Could not update Footer Contact details in Firestore.',
        variant: 'destructive',
      });
    } finally {
      setSavingSupport(false);
    }
  };

  const saveSettings = async () => {
    if (!db) return;
    const nowIso = new Date().toISOString();
    try {
      await setDoc(
        doc(db, 'site_settings', 'platform_config'),
        {
          ...settings,
          commissionRate: Number(settings.commissionRate) || 10,
          minPayoutAmount: Number(settings.minPayoutAmount) || 500,
          updatedAt: nowIso,
          updatedBy: currentUser?.email || 'Admin',
        },
        { merge: true }
      );

      await setDoc(
        doc(db, 'site_settings', 'payment_config'),
        {
          commissionPercent: Number(settings.commissionRate) || 10,
          minWithdrawalAmount: Number(settings.minPayoutAmount) || 500,
          updatedAt: nowIso,
          updatedBy: currentUser?.email || 'Admin',
        },
        { merge: true }
      );

      if (supportForm.supportPhone || supportForm.supportEmail || supportForm.supportHours) {
        await handleSaveFooterSupport();
      } else {
        setAuditLogs((prev: any) => [
          {
            id: Date.now(),
            action: 'GLOBAL_PLATFORM_CONFIG_LIVE_SYNC',
            user: currentUser?.email || 'Admin_Master',
            time: nowIso,
            status: 'Synced',
          },
          ...prev,
        ].slice(0, 10));
        toast({
          title: 'Global Settings Live!',
          description: 'सभी ग्लोबल सेटिंग्स Firestore पर लाइव सेव हो गई हैं।',
        });
      }
    } catch (err) {
      console.error('Failed to sync global settings:', err);
      toast({ title: 'Sync Failed', description: 'Could not write settings to Firestore.', variant: 'destructive' });
    }
  };

  const handleProfileFormSave = (data: ProfileData) => {
    if (!currentUser) return;
    updateCurrentUser(data, false);
    toast({ title: 'Profile Saved' });
  };
  
  const handleTaglineUpdate = (tagline: string) => {
    if (!currentUser) return;
    updateCurrentUser({ tagline }, true);
  };
  
  const handleShopPhotoUpdate = (photoUrl: string) => {
    if (!currentUser) return;
    updateCurrentUser({ shopPhotoUrl: photoUrl }, true);
  };

  const handleLogoUpdate = (logoUrl: string) => {
     if (!currentUser) return;
     updateCurrentUser({ logoUrl }, true);
  };

  const handlePasswordSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (passwordAttempt === currentUser?.password) {
        setIsUnlocked(true);
        sessionStorage.setItem(SETTINGS_UNLOCKED_KEY, 'true');
        toast({ title: "Success!", description: "Settings unlocked." });
    } else {
        toast({ title: "Incorrect Password", variant: "destructive" });
        setPasswordAttempt('');
    }
  };

  const handleSaveAdminLoginPassword = async (e: FormEvent) => {
    e.preventDefault();
    setAdminPasswordFeedback(null);
    if (newAdminPassword.length < 8) {
      setAdminPasswordFeedback({ ok: false, text: 'पासवर्ड कम से कम 8 अक्षरों का होना चाहिए।' });
      return;
    }
    if (newAdminPassword !== confirmAdminPassword) {
      setAdminPasswordFeedback({ ok: false, text: 'दोनों पासवर्ड मेल नहीं खा रहे हैं।' });
      return;
    }
    setSavingAdminPassword(true);
    const res = await setAdminPassword(newAdminPassword);
    setSavingAdminPassword(false);
    setAdminPasswordFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      setNewAdminPassword('');
      setConfirmAdminPassword('');
    }
  };

  const handleForgotPassword = () => {
    if (!currentUser) return;
    const { password, ...rest } = currentUser as any;
    const updatedUser = { ...rest, password: undefined };
    updateCurrentUser(updatedUser, false); 
    setIsUnlocked(true); 
    sessionStorage.setItem(SETTINGS_UNLOCKED_KEY, 'true');
  };

  if (authLoading || !currentUser || !isClient) {
    return <div className="space-y-8 animate-pulse"><div className="h-10 w-1/2 bg-muted rounded-md"></div><div className="h-96 w-full bg-muted rounded-md"></div></div>;
  }
  
  if (!isUnlocked) {
     return (
        <div className="flex items-center justify-center min-h-[60vh]">
            <Card className="w-full max-w-md shadow-lg">
                <CardHeader className="text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 mb-4">
                        <Lock className="h-6 w-6 text-primary"/>
                    </div>
                    <CardTitle>Settings Locked</CardTitle>
                    <CardDescription>Please enter your password to view or edit your business settings.</CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handlePasswordSubmit} className="space-y-4">
                        <Input 
                            type="password" 
                            placeholder="Enter password" 
                            value={passwordAttempt} 
                            onChange={(e) => setPasswordAttempt(e.target.value)} 
                            required 
                        />
                        <Button type="submit" className="w-full">Unlock</Button>
                    </form>
                </CardContent>
                <CardFooter>
                    <AlertDialog>
                        <AlertDialogTrigger asChild>
                            <Button variant="link" className="text-xs text-muted-foreground mx-auto">Forgot Password?</Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                <AlertDialogDescription>
                                    This will remove your current password.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={handleForgotPassword} className="bg-destructive">Continue</AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                </CardFooter>
            </Card>
        </div>
     )
  }

  return (
    <div className="space-y-8 sm:space-y-12 pb-20 max-w-7xl mx-auto animate-in fade-in duration-700">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-3">
           <div className="flex items-center gap-3">
              <div className="bg-indigo-600 p-2.5 rounded-xl text-white shadow-xl shadow-indigo-600/20 rotate-12 shrink-0">
                 <Settings2 className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <Badge className="bg-indigo-50 text-indigo-600 border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-[0.25em]">Master Command Hub</Badge>
           </div>
           <h2 className="text-3xl sm:text-5xl lg:text-6xl font-black text-slate-900 tracking-tighter uppercase leading-[0.9]">Global <br/> Parameters.</h2>
           <p className="text-slate-500 font-medium text-sm sm:text-base lg:text-lg">Manage essential platform logic, financial nodes, and cross-project security.</p>
        </div>
        
        <div className="flex items-center gap-4">
           <div className="hidden lg:flex items-center gap-6 bg-white p-6 rounded-[32px] shadow-sm border border-slate-100">
               <div className="text-right">
                  <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">System Health</p>
                  <p className="text-lg font-black text-emerald-600">Stable Node</p>
               </div>
               <div className="h-12 w-12 bg-emerald-50 rounded-2xl flex items-center justify-center text-emerald-600 shadow-inner">
                  <Wifi className="h-6 w-6 animate-pulse" />
               </div>
           </div>
           <Button onClick={saveSettings} className="w-full md:w-auto h-14 sm:h-16 px-6 sm:px-10 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl sm:rounded-3xl font-black uppercase text-[11px] tracking-[0.25em] shadow-2xl shadow-indigo-600/30 group active:scale-95 transition-all">
              <Save className="mr-3 h-5 w-5 transition-transform group-hover:scale-110" /> Sync Master Node
           </Button>
        </div>
      </header>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
         <StatusNode icon={Database} label="DATA CLOUD" status="Online" color="text-emerald-500" />
         <StatusNode icon={Server} label="API BRIDGE" status="Syncing" color="text-blue-500" />
         <StatusNode icon={ShieldCheck} label="FIREWALL" status="Active" color="text-indigo-500" />
         <StatusNode icon={Activity} label="REALTIME" status="Healthy" color="text-emerald-500" />
      </div>

      <Tabs defaultValue="core" className="w-full">
         <TabsList className="bg-white p-2 rounded-[32px] shadow-sm border border-slate-100 h-auto grid grid-cols-2 md:grid-cols-4 gap-2">
            <TabsTrigger value="core" className="rounded-2xl font-black uppercase text-[10px] tracking-widest py-4 data-[state=active]:bg-indigo-600 data-[state=active]:text-white shadow-none border-none">
               <Cpu className="mr-2 h-4 w-4" /> Core Logic
            </TabsTrigger>
            <TabsTrigger value="financial" className="rounded-2xl font-black uppercase text-[10px] tracking-widest py-4 data-[state=active]:bg-indigo-600 data-[state=active]:text-white shadow-none border-none">
               <IndianRupee className="mr-2 h-4 w-4" /> Financial Node
            </TabsTrigger>
            <TabsTrigger value="security" className="rounded-2xl font-black uppercase text-[10px] tracking-widest py-4 data-[state=active]:bg-indigo-600 data-[state=active]:text-white shadow-none border-none">
               <Lock className="mr-2 h-4 w-4" /> Security Hub
            </TabsTrigger>
            <TabsTrigger value="audit" className="rounded-2xl font-black uppercase text-[10px] tracking-widest py-4 data-[state=active]:bg-indigo-600 data-[state=active]:text-white shadow-none border-none">
               <History className="mr-2 h-4 w-4" /> Audit Ledger
            </TabsTrigger>
         </TabsList>

         <TabsContent value="core" className="mt-10 animate-in slide-in-from-bottom-4 duration-500">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
               <div className="lg:col-span-7 space-y-8">
                  <Card className="border-none shadow-sm rounded-[48px] bg-white overflow-hidden">
                     <CardHeader className="p-10 border-b border-slate-50 bg-slate-50/50">
                        <CardTitle className="text-2xl font-black text-slate-900 uppercase">Operational Modules</CardTitle>
                        <CardDescription className="text-xs font-bold text-slate-400 uppercase tracking-widest">Master switches for global features</CardDescription>
                     </CardHeader>
                     <CardContent className="p-10 space-y-8">
                        <SettingToggle icon={Briefcase} label="Job Signal Engine" sub="Manage recruitment broadcasts" checked={settings.jobPostingsEnabled} onCheckedChange={() => handleToggle('jobPostingsEnabled')} />
                        <SettingToggle icon={Users} label="Worker Node Registry" sub="Enable new partner identification" checked={settings.candidateRegistrationEnabled} onCheckedChange={() => handleToggle('candidateRegistrationEnabled')} />
                        <SettingToggle icon={Activity} label="LMS Mastery Node" sub="Certification and training modules" checked={settings.trainingModulesEnabled} onCheckedChange={() => handleToggle('trainingModulesEnabled')} />
                        <SettingToggle icon={Zap} label="Growth Referral Loop" sub="Refer-and-earn logic sync" checked={settings.referralSystemEnabled} onCheckedChange={() => handleToggle('referralSystemEnabled')} />
                     </CardContent>
                  </Card>

                  {/* Global Footer Contact & Support Desk (Live Firestore site_settings/contact_support) */}
                  <Card className="border-2 border-sky-200 dark:border-slate-700 shadow-sm rounded-[36px] bg-white dark:bg-slate-900 overflow-hidden">
                     <CardHeader className="p-6 sm:p-8 border-b border-slate-100 dark:border-slate-800 bg-sky-50/70 dark:bg-slate-800/60">
                        <CardTitle className="text-xl font-black text-slate-900 dark:text-white uppercase">
                          Footer Support Phone &amp; Email
                        </CardTitle>
                        <CardDescription className="text-xs font-bold text-slate-600 dark:text-slate-300">
                          Live contact details displayed in the global Footer Contact Support Strip (stored in Firestore).
                        </CardDescription>
                     </CardHeader>
                     <CardContent className="p-6 sm:p-8">
                        <form onSubmit={handleSaveFooterSupport} className="space-y-5">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-2">
                              <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                                <Phone className="w-3.5 h-3.5 text-emerald-600" /> Support Phone Number
                              </Label>
                              <Input
                                type="tel"
                                value={supportForm.supportPhone}
                                onChange={(e) => setSupportForm((p) => ({ ...p, supportPhone: e.target.value }))}
                                placeholder="+91 XXXXX XXXXX"
                                className="h-12 rounded-xl font-bold bg-slate-50 dark:bg-slate-800"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                                <Mail className="w-3.5 h-3.5 text-sky-600" /> Support Email Address
                              </Label>
                              <Input
                                type="email"
                                value={supportForm.supportEmail}
                                onChange={(e) => setSupportForm((p) => ({ ...p, supportEmail: e.target.value }))}
                                placeholder="support@dukaango.com"
                                className="h-12 rounded-xl font-bold bg-slate-50 dark:bg-slate-800"
                              />
                            </div>
                          </div>
                          <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-indigo-600" /> Support Hours (Optional)
                            </Label>
                            <Input
                              type="text"
                              value={supportForm.supportHours}
                              onChange={(e) => setSupportForm((p) => ({ ...p, supportHours: e.target.value }))}
                              placeholder="e.g. Mon–Sat, 9:00 AM – 7:00 PM IST"
                              className="h-12 rounded-xl font-bold bg-slate-50 dark:bg-slate-800"
                            />
                          </div>
                          <Button
                            type="submit"
                            disabled={savingSupport}
                            className="h-12 px-6 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-black uppercase text-xs tracking-wider shadow-md"
                          >
                            {savingSupport ? (
                              <>
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving to Live Footer...
                              </>
                            ) : (
                              <>
                                <Save className="w-4 h-4 mr-2" /> Save Footer Contact Details
                              </>
                            )}
                          </Button>
                        </form>
                     </CardContent>
                  </Card>
               </div>
               <div className="lg:col-span-5 space-y-8">
                  <Card className="box-3d-orange rounded-[40px] text-slate-900 p-10 relative overflow-hidden group">
                     <div className="relative z-10 space-y-6">
                        <div className="bg-gradient-to-br from-orange-500 to-rose-500 w-fit p-4 rounded-3xl border-2 border-white shadow-lg">
                           <Wifi className="h-8 w-8 text-white animate-pulse" />
                        </div>
                        <h3 className="text-3xl font-black uppercase tracking-tight leading-none text-orange-950">System <br/> Lockdown</h3>
                        <p className="text-slate-700 text-sm font-bold leading-relaxed uppercase tracking-tighter">
                           Activating Maintenance Mode protects public routes while keeping authorized Admin controls active.
                        </p>
                        <div className="flex items-center justify-between p-5 bg-white/90 rounded-3xl border-2 border-orange-200 shadow-sm">
                           <div className="space-y-1">
                              <p className="text-xs font-black uppercase text-slate-900">Maintenance Mode</p>
                              <p className="text-[10px] font-bold text-orange-700 uppercase">Admin-Only Access</p>
                           </div>
                           <Switch checked={settings.maintenanceMode} onCheckedChange={() => handleToggle('maintenanceMode')} />
                        </div>
                     </div>
                     <div className="absolute -right-20 -bottom-20 h-64 w-64 text-orange-500/15 rotate-12 transition-transform group-hover:scale-110 duration-1000">
                        <Diamond className="h-full w-full" />
                     </div>
                  </Card>
               </div>
            </div>
         </TabsContent>

         <TabsContent value="financial" className="mt-10 animate-in slide-in-from-bottom-4 duration-500">
            <Card className="border-none shadow-sm rounded-[56px] bg-white overflow-hidden p-12">
               <div className="grid lg:grid-cols-2 gap-16">
                  <div className="space-y-10">
                     <div className="space-y-4">
                        <h4 className="text-xl font-black uppercase text-slate-900 tracking-tight">Net Yield Settings</h4>
                        <p className="text-sm text-slate-500 font-medium">Define platform commission nodes and withdrawal thresholds.</p>
                     </div>
                     <div className="space-y-8">
                        <div className="space-y-3">
                           <Label className="text-[10px] font-black uppercase text-slate-400 ml-2">Master Commission Rate (%)</Label>
                           <div className="relative">
                              <Percent className="absolute left-6 top-1/2 -translate-y-1/2 h-5 w-5 text-indigo-600" />
                              <Input type="number" value={settings.commissionRate} onChange={e => handleInputChange('commissionRate', e.target.value)} className="h-16 pl-16 rounded-2xl border-none bg-slate-50 font-black text-2xl text-indigo-600 shadow-inner" />
                           </div>
                        </div>
                        <div className="space-y-3">
                           <Label className="text-[10px] font-black uppercase text-slate-400 ml-2">Min. Withdrawal Signal (₹)</Label>
                           <div className="relative">
                              <IndianRupee className="absolute left-6 top-1/2 -translate-y-1/2 h-5 w-5 text-emerald-600" />
                              <Input type="number" value={settings.minPayoutAmount} onChange={e => handleInputChange('minPayoutAmount', e.target.value)} className="h-16 pl-16 rounded-2xl border-none bg-slate-50 font-black text-2xl text-emerald-600 shadow-inner" />
                           </div>
                        </div>
                     </div>
                  </div>
                  <div className="space-y-10">
                     <div className="space-y-4">
                        <h4 className="text-xl font-black uppercase text-slate-900 tracking-tight">Identity Branding</h4>
                        <p className="text-sm text-slate-500 font-medium">Platform nomenclature and support nodes.</p>
                     </div>
                     <div className="space-y-6">
                        <div className="space-y-2">
                           <Label className="text-[10px] font-black uppercase text-slate-400">Master Brand Name</Label>
                           <Input value={settings.platformName} onChange={e => handleInputChange('platformName', e.target.value)} className="h-14 rounded-xl border-slate-100 font-bold bg-slate-50 shadow-inner" />
                        </div>
                        <div className="space-y-2">
                           <Label className="text-[10px] font-black uppercase text-slate-400">Direct Support Node (Email)</Label>
                           <Input value={settings.supportEmail} onChange={e => handleInputChange('supportEmail', e.target.value)} className="h-14 rounded-xl border-slate-100 font-bold bg-slate-50 shadow-inner" />
                        </div>
                     </div>
                  </div>
               </div>
            </Card>
         </TabsContent>

         <TabsContent value="security" className="mt-10 animate-in slide-in-from-bottom-4 duration-500">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
               <div className="lg:col-span-8 space-y-8">
                  <Card className="border-2 border-indigo-200 shadow-sm rounded-[40px] bg-white overflow-hidden">
                     <CardHeader className="p-8 border-b-2 border-indigo-100 bg-gradient-to-r from-indigo-50 via-blue-50 to-sky-50 text-slate-900">
                        <div className="flex items-center gap-4">
                           <div className="bg-indigo-600 p-3 rounded-2xl border-2 border-white shadow-md">
                              <ShieldCheck className="h-6 w-6 text-white" />
                           </div>
                           <div>
                              <CardTitle className="text-xl sm:text-2xl font-black uppercase tracking-tight text-slate-900">
                                 Owner Admin Login ID &amp; Password
                              </CardTitle>
                              <CardDescription className="text-xs font-bold text-slate-600">
                                 Locked exclusively to your verified owner email ({currentUser?.email})
                              </CardDescription>
                           </div>
                        </div>
                     </CardHeader>
                     <CardContent className="p-8">
                        <form onSubmit={handleSaveAdminLoginPassword} className="space-y-5">
                           <div className="space-y-2">
                              <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                                 Locked Admin Login ID
                              </Label>
                              <Input
                                 value={currentUser?.email || ''}
                                 readOnly
                                 className="h-12 rounded-xl bg-slate-100 border-slate-200 font-black text-slate-800"
                              />
                           </div>
                           <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div className="space-y-2">
                                 <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                                    New Admin Password (Min 8 chars)
                                 </Label>
                                 <Input
                                    type="password"
                                    value={newAdminPassword}
                                    onChange={(e) => setNewAdminPassword(e.target.value)}
                                    placeholder="Enter strong password"
                                    className="h-12 rounded-xl bg-slate-50 border-slate-200 font-bold"
                                    required
                                 />
                              </div>
                              <div className="space-y-2">
                                 <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                                    Confirm New Password
                                 </Label>
                                 <Input
                                    type="password"
                                    value={confirmAdminPassword}
                                    onChange={(e) => setConfirmAdminPassword(e.target.value)}
                                    placeholder="Re-enter password"
                                    className="h-12 rounded-xl bg-slate-50 border-slate-200 font-bold"
                                    required
                                 />
                              </div>
                           </div>
                           {adminPasswordFeedback && (
                              <p
                                 className={cn(
                                    'text-xs font-black',
                                    adminPasswordFeedback.ok ? 'text-emerald-700' : 'text-rose-600'
                                 )}
                              >
                                 {adminPasswordFeedback.text}
                              </p>
                           )}
                           <Button
                              type="submit"
                              disabled={savingAdminPassword}
                              className="h-12 px-6 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase text-xs tracking-wider shadow-md"
                           >
                              {savingAdminPassword ? (
                                 <>
                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Updating Password...
                                 </>
                              ) : (
                                 <>
                                    <Lock className="w-4 h-4 mr-2" /> Save / Update Admin Password
                                 </>
                              )}
                           </Button>
                        </form>
                     </CardContent>
                  </Card>

                  <Card className="border-none shadow-sm rounded-[48px] bg-white overflow-hidden">
                     <CardHeader className="p-10 border-b-2 border-sky-200 bg-gradient-to-r from-sky-100 via-blue-50 to-indigo-100 text-slate-900">
                        <div className="flex items-center gap-4">
                           <div className="bg-gradient-to-br from-sky-500 to-indigo-600 p-3 rounded-2xl border-2 border-white shadow-md">
                              <Lock className="h-6 w-6 text-white" />
                           </div>
                           <CardTitle className="text-2xl font-black uppercase tracking-tight text-slate-900">API Bridge Security</CardTitle>
                        </div>
                     </CardHeader>
                     <CardContent className="p-12 space-y-10">
                        <div className="grid md:grid-cols-2 gap-10">
                           <div className="space-y-4">
                              <Label className="text-[10px] font-black uppercase text-slate-400">Token Expiry Signal</Label>
                              <Select value={settings.jwtExpiry} onValueChange={v => handleInputChange('jwtExpiry', v)}>
                                 <SelectTrigger className="h-16 bg-slate-50 border-none font-black text-lg rounded-2xl px-6"><SelectValue /></SelectTrigger>
                                 <SelectContent className="rounded-2xl border-none shadow-3xl"><SelectItem value="1h">1 Hour Node</SelectItem><SelectItem value="24h">24 Hour Node</SelectItem><SelectItem value="7d">7 Day Archive</SelectItem></SelectContent>
                              </Select>
                           </div>
                           <div className="space-y-4">
                              <Label className="text-[10px] font-black uppercase text-slate-400">Node Syncing Protocol</Label>
                              <div className="flex items-center justify-between h-16 px-6 bg-slate-50 rounded-2xl shadow-inner">
                                 <span className="text-xs font-black uppercase text-slate-600">Cross-Project Sync</span>
                                 <Switch checked={settings.bridgeSyncEnabled} onCheckedChange={() => handleToggle('bridgeSyncEnabled')} />
                              </div>
                           </div>
                        </div>
                     </CardContent>
                  </Card>
               </div>
               <div className="lg:col-span-4">
                  <div className="bg-indigo-600 p-12 rounded-[56px] text-white shadow-3xl relative overflow-hidden group h-full flex flex-col justify-center gap-8">
                     <div className="relative z-10 space-y-6">
                        <div className="bg-white/10 w-fit p-5 rounded-3xl backdrop-blur-md border border-white/20"><ShieldCheck className="h-10 w-10 text-white" /></div>
                        <h3 className="text-4xl font-black uppercase tracking-tighter leading-none">Security <br/> Master ID.</h3>
                        <p className="text-indigo-100/70 text-lg font-medium leading-relaxed uppercase tracking-tighter">Verified single-owner Firebase Auth protection enforced across every route and Firestore rule.</p>
                     </div>
                     <div className="absolute -right-16 -bottom-16 h-80 w-80 opacity-5 rotate-12 transition-transform group-hover:scale-110 duration-1000 text-white">
                        <Diamond className="h-full w-full" />
                     </div>
                  </div>
               </div>
            </div>
         </TabsContent>

         <TabsContent value="audit" className="mt-10 animate-in slide-in-from-bottom-4 duration-500">
            <Card className="border-none shadow-sm rounded-[48px] overflow-hidden bg-white">
               <CardHeader className="p-10 border-b border-slate-50 bg-slate-50/50 flex flex-row items-center justify-between">
                  <div>
                     <CardTitle className="text-xl font-black text-slate-900 uppercase">Configuration Ledger</CardTitle>
                     <CardDescription className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">Audit trail for global parameter changes</CardDescription>
                  </div>
               </CardHeader>
               <CardContent className="p-0 overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left">
                     <thead className="bg-slate-50/80">
                        <tr className="border-slate-100">
                           <th className="px-10 py-6 font-black uppercase text-[10px] tracking-widest text-slate-400">Operation ID</th>
                           <th className="font-black uppercase text-[10px] tracking-widest text-slate-400">Node Action</th>
                           <th className="font-black uppercase text-[10px] tracking-widest text-slate-400">Administrator</th>
                           <th className="font-black uppercase text-[10px] tracking-widest text-slate-400">Sync Date</th>
                           <th className="text-right pr-10 font-black uppercase text-[10px] tracking-widest text-slate-400">Status</th>
                        </tr>
                     </thead>
                     <tbody className="divide-y divide-slate-100">
                        {auditLogs.map((log) => (
                           <tr key={log.id} className="hover:bg-slate-50/50 transition-colors border-slate-100">
                              <td className="px-10 py-6 font-mono text-[10px] text-slate-400">#{log.id}</td>
                              <td className="font-black text-slate-900 text-xs uppercase">{log.action}</td>
                              <td className="text-xs font-bold text-indigo-600 uppercase">{log.user}</td>
                              <td className="text-xs font-bold text-slate-400 uppercase">{format(new Date(log.time), 'dd MMM, HH:mm')}</td>
                              <td className="text-right pr-10">
                                 <Badge className={cn(
                                    "rounded-full px-3 py-1 font-black text-[8px] uppercase tracking-widest border-none shadow-sm",
                                    log.status === 'Synced' ? "bg-emerald-100 text-emerald-700" : "bg-blue-100 text-blue-700"
                                 )}>{log.status}</Badge>
                              </td>
                           </tr>
                        ))}
                     </tbody>
                  </table>
               </CardContent>
            </Card>
         </TabsContent>
      </Tabs>
      
      <Separator />

      <section aria-labelledby="profile-details-heading">
        <h2 id="profile-details-heading" className="font-headline text-2xl font-medium mb-4">Profile Details</h2>
        <ProfileForm profile={currentUser as unknown as ProfileData} onProfileUpdate={handleProfileFormSave} />
      </section>
      
      <Separator />
      
      <section aria-labelledby="business-images-heading">
        <h2 id="business-images-heading" className="font-headline text-2xl font-medium mb-4">Business Images</h2>
         <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <ShopPhotoUpload profile={currentUser as unknown as ProfileData} onPhotoUpdate={handleShopPhotoUpdate} />
          <LogoUpload profile={currentUser as unknown as ProfileData} onLogoUpdate={handleLogoUpdate} />
        </div>
      </section>

      <Separator />

      <section aria-labelledby="tagline-generator-heading">
        <h2 id="tagline-generator-heading" className="font-headline text-2xl font-medium mb-4">Tagline Generator</h2>
        <TaglineGenerator profile={currentUser as unknown as ProfileData} onTaglineUpdate={handleTaglineUpdate} />
      </section>
    </div>
  );
}

function StatusNode({ icon: Icon, label, status, color }: any) {
   return (
      <Card className="border-none shadow-sm rounded-[32px] bg-white p-6 group hover:shadow-xl transition-all">
         <div className="flex items-center gap-4">
            <div className="h-10 w-10 bg-slate-50 rounded-xl flex items-center justify-center text-slate-400 group-hover:bg-indigo-600 group-hover:text-white transition-all shadow-inner">
               <Icon className="h-5 w-5" />
            </div>
            <div>
               <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">{label}</p>
               <p className={cn("text-sm font-black uppercase tracking-tight", color)}>{status}</p>
            </div>
         </div>
      </Card>
   )
}

function SettingToggle({ icon: Icon, label, sub, checked, onCheckedChange }: any) {
  return (
    <div className="flex items-center justify-between group">
       <div className="flex items-center gap-5">
          <div className="bg-slate-100 p-3.5 rounded-2xl text-slate-400 group-hover:bg-indigo-600 group-hover:text-white transition-all shadow-sm group-hover:rotate-6">
             <Icon className="h-6 w-6" />
          </div>
          <div>
             <p className="text-sm font-black text-slate-900 uppercase tracking-tight leading-none mb-1">{label}</p>
             <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{sub}</p>
          </div>
       </div>
       <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}
