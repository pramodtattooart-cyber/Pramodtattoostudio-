'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  Palette,
  Save,
  ShieldCheck,
  Smartphone,
  Laptop,
  RefreshCw,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { useDoc, useFirestore, useUser } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { usePWA } from '@/contexts/PWAContext';
import {
  DEFAULT_PWA_CONFIG,
  mergePwaConfig,
  type PwaSettingsConfig,
} from '@/lib/pwa-config';

export default function AdminPwaSettingsPage() {
  const db = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();
  const { status, platformLabel, swRegistered, canPromptNatively, triggerNativeInstall } = usePWA();

  const configRef = useMemo(() => (db ? doc(db, 'site_settings', 'pwa_config') : null), [db]);
  const { data: liveRaw, loading } = useDoc<any>(configRef);
  const liveConfig = useMemo(() => mergePwaConfig(liveRaw), [liveRaw]);

  const [form, setForm] = useState<PwaSettingsConfig>(DEFAULT_PWA_CONFIG);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(liveConfig);
  }, [liveConfig]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !user) return;
    if (!form.appName.trim() || !form.shortName.trim()) {
      toast({
        title: 'Required Fields Missing',
        description: 'App Name and Short App Name are required.',
        variant: 'destructive',
      });
      return;
    }

    setSaving(true);
    try {
      const payload: PwaSettingsConfig = {
        ...mergePwaConfig(form),
        updatedAt: new Date().toISOString(),
        updatedBy: user.email || 'Admin',
      };
      await setDoc(doc(db, 'site_settings', 'pwa_config'), payload, { merge: true });
      toast({
        title: 'App Installation Settings Saved!',
        description:
          'Manifest metadata, theme colors, header install button visibility, and device guides are now live.',
      });
    } catch (err) {
      console.error('Failed to save PWA settings:', err);
      toast({
        title: 'Save Failed',
        description: 'Could not save App Installation Settings.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <Loader2 className="w-10 h-10 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-20 max-w-6xl mx-auto">
      <div className="rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <Badge className="bg-sky-400/20 text-sky-200 border border-sky-300/40 text-[10px] font-black uppercase tracking-widest">
            <Download className="w-3.5 h-3.5 mr-1.5" /> Progressive Web App Control
          </Badge>
          <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-tight">
            App Installation Settings (PWA)
          </h1>
          <p className="text-xs sm:text-sm font-semibold text-slate-300 max-w-2xl">
            Configure JobConnect Pro app branding, 192px/512px icons, theme colors, header Install App button visibility, and cross-platform guides for Windows, Desktop PC, Android, and iPhone.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Button
            asChild
            variant="outline"
            className="h-11 rounded-2xl border-white/25 bg-white/10 hover:bg-white/20 text-white font-black text-xs uppercase"
          >
            <a href="/manifest.webmanifest" target="_blank" rel="noreferrer">
              <ExternalLink className="w-4 h-4 mr-1.5" /> Inspect Manifest
            </a>
          </Button>
          {canPromptNatively && (
            <Button
              type="button"
              onClick={() => triggerNativeInstall()}
              className="h-11 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase"
            >
              <Download className="w-4 h-4 mr-1.5" /> Test Native Install
            </Button>
          )}
        </div>
      </div>

      {/* Live Browser PWA Diagnostics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-2xl border border-slate-200 bg-white">
          <CardContent className="p-4">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
              Installation Status
            </p>
            <p className="text-sm font-black text-indigo-700 mt-1">{status}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border border-slate-200 bg-white">
          <CardContent className="p-4">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
              Detected Browser / OS
            </p>
            <p className="text-sm font-black text-slate-900 mt-1">{platformLabel}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border border-slate-200 bg-white">
          <CardContent className="p-4">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
              Service Worker (/sw.js)
            </p>
            <p className="text-sm font-black text-emerald-700 mt-1 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              {swRegistered ? 'Active & Privacy-Safe' : 'Registering...'}
            </p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border border-slate-200 bg-white">
          <CardContent className="p-4">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
              Active App Version
            </p>
            <p className="text-sm font-black text-slate-900 mt-1 tabular-nums">
              v{form.appVersion}
            </p>
          </CardContent>
        </Card>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Identity & Theme */}
        <Card className="rounded-3xl border border-slate-200 bg-white shadow-sm">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <CardTitle className="text-lg font-black uppercase text-slate-900 flex items-center gap-2">
                <Palette className="w-5 h-5 text-indigo-600" /> App Identity, Colors &amp; Visibility
              </CardTitle>
              <CardDescription className="text-xs font-semibold">
                Changes update the live Web App Manifest (/manifest.webmanifest) and header Install App button.
              </CardDescription>
            </div>

            <div className="flex items-center gap-3 rounded-2xl bg-slate-50 border border-slate-200 px-4 py-2.5">
              <Switch
                checked={form.showInstallButton}
                onCheckedChange={(checked) =>
                  setForm((prev) => ({ ...prev, showInstallButton: checked }))
                }
              />
              <span className="text-xs font-black uppercase text-slate-800">
                Header Install Button: {form.showInstallButton ? 'Visible' : 'Hidden'}
              </span>
            </div>
          </CardHeader>

          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-slate-700">App Name *</Label>
              <Input
                value={form.appName}
                onChange={(e) => setForm((p) => ({ ...p, appName: e.target.value }))}
                placeholder="JobConnect Pro"
                className="h-11 rounded-xl font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-slate-700">
                Short App Name (Max 12 chars) *
              </Label>
              <Input
                value={form.shortName}
                maxLength={12}
                onChange={(e) => setForm((p) => ({ ...p, shortName: e.target.value.slice(0, 12) }))}
                placeholder="JobConnect"
                className="h-11 rounded-xl font-bold"
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <Label className="text-xs font-black uppercase text-slate-700">App Description</Label>
              <Input
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                className="h-11 rounded-xl font-semibold"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-slate-700">Theme Color</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={form.themeColor}
                  onChange={(e) => setForm((p) => ({ ...p, themeColor: e.target.value }))}
                  className="h-11 w-14 rounded-xl border border-slate-200 cursor-pointer"
                />
                <Input
                  value={form.themeColor}
                  onChange={(e) => setForm((p) => ({ ...p, themeColor: e.target.value }))}
                  className="h-11 rounded-xl font-mono font-bold"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-slate-700">
                Splash Background Color
              </Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={form.backgroundColor}
                  onChange={(e) => setForm((p) => ({ ...p, backgroundColor: e.target.value }))}
                  className="h-11 w-14 rounded-xl border border-slate-200 cursor-pointer"
                />
                <Input
                  value={form.backgroundColor}
                  onChange={(e) => setForm((p) => ({ ...p, backgroundColor: e.target.value }))}
                  className="h-11 rounded-xl font-mono font-bold"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-slate-700">App Version</Label>
              <Input
                value={form.appVersion}
                onChange={(e) => setForm((p) => ({ ...p, appVersion: e.target.value }))}
                placeholder="2.4.0"
                className="h-11 rounded-xl font-mono font-bold"
              />
            </div>
          </CardContent>
        </Card>

        {/* Icons Configuration & Live Preview */}
        <Card className="rounded-3xl border border-slate-200 bg-white shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg font-black uppercase text-slate-900">
              App Logo &amp; PNG Icons (192x192, 512x512, Maskable, iOS Apple Touch)
            </CardTitle>
            <CardDescription className="text-xs font-semibold">
              Pre-configured with compliant JobConnect Pro PNG icons in /public. You may override with custom HTTPS PNG URLs if desired.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex flex-wrap items-center gap-6 rounded-2xl bg-slate-50 border border-slate-200 p-4">
              <div className="flex items-center gap-3">
                <img
                  src={form.icon192Url || '/pwa-192x192.png'}
                  alt="192x192 App Icon"
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-2xl border border-slate-300 shadow-sm object-cover"
                />
                <div>
                  <p className="text-xs font-black text-slate-900">Standard 192px / 512px</p>
                  <p className="text-[11px] font-semibold text-slate-500">Desktop &amp; Android</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <img
                  src={form.maskableIconUrl || '/pwa-maskable-512x512.png'}
                  alt="Maskable App Icon"
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-full border border-slate-300 shadow-sm object-cover"
                />
                <div>
                  <p className="text-xs font-black text-slate-900">Maskable Safe-Zone</p>
                  <p className="text-[11px] font-semibold text-slate-500">Android Adaptive Circle</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <img
                  src={form.appleTouchIconUrl || '/apple-touch-icon.png'}
                  alt="Apple Touch Icon"
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-[18px] border border-slate-300 shadow-sm object-cover"
                />
                <div>
                  <p className="text-xs font-black text-slate-900">iOS 180x180 PNG</p>
                  <p className="text-[11px] font-semibold text-slate-500">iPhone &amp; iPad Home</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-700">192x192 PNG URL</Label>
                <Input
                  value={form.icon192Url}
                  onChange={(e) => setForm((p) => ({ ...p, icon192Url: e.target.value }))}
                  className="h-10 rounded-xl font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-700">512x512 PNG URL</Label>
                <Input
                  value={form.icon512Url}
                  onChange={(e) => setForm((p) => ({ ...p, icon512Url: e.target.value }))}
                  className="h-10 rounded-xl font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-700">
                  Maskable 512x512 PNG URL
                </Label>
                <Input
                  value={form.maskableIconUrl}
                  onChange={(e) => setForm((p) => ({ ...p, maskableIconUrl: e.target.value }))}
                  className="h-10 rounded-xl font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-700">
                  iOS Apple Touch Icon (180x180 PNG)
                </Label>
                <Input
                  value={form.appleTouchIconUrl}
                  onChange={(e) => setForm((p) => ({ ...p, appleTouchIconUrl: e.target.value }))}
                  className="h-10 rounded-xl font-mono text-xs"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Device Installation Guides */}
        <Card className="rounded-3xl border border-slate-200 bg-white shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg font-black uppercase text-slate-900">
              Installation Guide Content (Android, Desktop PC, iPhone/iPad)
            </CardTitle>
            <CardDescription className="text-xs font-semibold">
              Displayed inside the Install App guide modal when native browser prompting is unavailable.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-emerald-600" /> Android Chrome Instructions
              </Label>
              <Textarea
                rows={2}
                value={form.installGuideAndroid}
                onChange={(e) => setForm((p) => ({ ...p, installGuideAndroid: e.target.value }))}
                className="rounded-xl text-xs font-semibold"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
                <Laptop className="w-3.5 h-3.5 text-indigo-600" /> Windows / Desktop PC (Chrome &amp; Edge)
              </Label>
              <Textarea
                rows={2}
                value={form.installGuideDesktop}
                onChange={(e) => setForm((p) => ({ ...p, installGuideDesktop: e.target.value }))}
                className="rounded-xl text-xs font-semibold"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-sky-600" /> iPhone &amp; iPad Safari Instructions
              </Label>
              <Textarea
                rows={3}
                value={form.installGuideIOS}
                onChange={(e) => setForm((p) => ({ ...p, installGuideIOS: e.target.value }))}
                className="rounded-xl text-xs font-semibold"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <p className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Service worker strictly isolates private user/admin API &amp; dashboard data from offline caching.
              </p>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setForm(DEFAULT_PWA_CONFIG)}
                  className="h-11 rounded-xl font-black text-xs uppercase"
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Reset Defaults
                </Button>
                <Button
                  type="submit"
                  disabled={saving}
                  className="h-11 px-6 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase tracking-wider shadow-md"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving...
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4 mr-2" /> Save App Settings
                    </>
                  )}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
