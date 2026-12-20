'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  collection,
  limit,
  orderBy,
  query,
} from 'firebase/firestore';
import { useCollection, useFirestore } from '@/firebase';
import { useVendorAuth } from '@/hooks/useVendorAuth';
import { isAdminRole } from '@/lib/rbac';
import {
  LegalPolicyRecord,
  PolicyAudience,
  PolicyAcceptanceRecord,
  PolicyVersionRecord,
  mergeLegalPolicies,
  publishLegalPolicy,
  saveLegalPolicyDraft,
  unpublishLegalPolicy,
  slugifyPolicyKey,
  getPolicyPublicHref,
} from '@/lib/legal-policies';
import { RichPolicyRenderer } from '@/components/legal/RichPolicyRenderer';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import {
  Scale,
  Plus,
  Save,
  Send,
  Eye,
  EyeOff,
  History,
  CheckCircle2,
  Clock,
  FileText,
  Bold,
  Italic,
  Underline,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Minus,
  ExternalLink,
  Search,
  ShieldAlert,
  RotateCcw,
  Users,
  Loader2,
  Globe,
} from 'lucide-react';
import { format } from 'date-fns';

const AUDIENCE_OPTIONS: { id: PolicyAudience; label: string }[] = [
  { id: 'public', label: 'Public Website' },
  { id: 'candidate', label: 'Candidate Dashboard' },
  { id: 'agent', label: 'Agent Dashboard' },
  { id: 'worker', label: 'Worker Dashboard' },
  { id: 'employer', label: 'Employer Dashboard' },
];

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return format(dt, 'dd MMM yyyy • hh:mm a');
}

export default function AdminLegalPoliciesPage() {
  const db = useFirestore();
  const { currentUser, loading: authLoading } = useVendorAuth();
  const { toast } = useToast();
  const isAdmin = isAdminRole(currentUser?.role);

  const policiesQuery = useMemo(
    () => (db && isAdmin ? collection(db, 'legal_policies') : null),
    [db, isAdmin]
  );
  const { data: firestorePolicies, loading: policiesLoading } = useCollection<any>(policiesQuery);

  const allPolicies = useMemo(
    () => mergeLegalPolicies(firestorePolicies || []),
    [firestorePolicies]
  );

  const [selectedId, setSelectedId] = useState<string>('terms');
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'editor' | 'versions' | 'acceptances'>('editor');
  const [editorMode, setEditorMode] = useState<'split' | 'edit' | 'preview'>('split');

  // Local editable policy state
  const [draft, setDraft] = useState<LegalPolicyRecord | null>(null);
  const [changeNote, setChangeNote] = useState('');
  const [busyAction, setBusyAction] = useState<'draft' | 'publish' | 'unpublish' | 'create' | null>(null);

  // Create new policy dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newHindiTitle, setNewHindiTitle] = useState('');
  const [newCategory, setNewCategory] = useState<LegalPolicyRecord['category']>('compliance');
  const [newSummary, setNewSummary] = useState('');

  // Version preview state
  const [previewVersion, setPreviewVersion] = useState<PolicyVersionRecord | null>(null);

  // Acceptance search
  const [acceptanceSearch, setAcceptanceSearch] = useState('');

  const editorTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const selectedPolicy = useMemo(
    () => allPolicies.find((p) => p.id === selectedId) || allPolicies[0] || null,
    [allPolicies, selectedId]
  );

  // Sync local draft whenever selected policy changes
  useEffect(() => {
    if (selectedPolicy) {
      setDraft({
        ...selectedPolicy,
        draftContentHtml: selectedPolicy.draftContentHtml ?? selectedPolicy.contentHtml,
      });
      setChangeNote('');
    }
  }, [selectedPolicy?.id, selectedPolicy?.version, selectedPolicy?.status]);

  // Version history for currently selected policy
  const versionsQuery = useMemo(
    () =>
      db && isAdmin && selectedPolicy
        ? query(
            collection(db, 'legal_policies', selectedPolicy.id, 'versions'),
            orderBy('version', 'desc'),
            limit(30)
          )
        : null,
    [db, isAdmin, selectedPolicy?.id]
  );
  const { data: versionHistory } = useCollection<PolicyVersionRecord>(versionsQuery);

  // User acceptance audit records (latest 100)
  const acceptancesQuery = useMemo(
    () =>
      db && isAdmin
        ? query(
            collection(db, 'policy_acceptances'),
            orderBy('acceptedAt', 'desc'),
            limit(100)
          )
        : null,
    [db, isAdmin]
  );
  const { data: acceptanceRecords } = useCollection<PolicyAcceptanceRecord>(acceptancesQuery);

  const filteredPolicies = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    if (!q) return allPolicies;
    return allPolicies.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.hindiTitle || '').toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q)
    );
  }, [allPolicies, sidebarSearch]);

  const filteredAcceptances = useMemo(() => {
    const q = acceptanceSearch.trim().toLowerCase();
    const list = acceptanceRecords || [];
    if (!q) return list;
    return list.filter(
      (r) =>
        (r.userName || '').toLowerCase().includes(q) ||
        (r.userEmail || '').toLowerCase().includes(q) ||
        (r.userId || '').toLowerCase().includes(q) ||
        (r.policyTitle || '').toLowerCase().includes(q) ||
        (r.userRole || '').toLowerCase().includes(q)
    );
  }, [acceptanceRecords, acceptanceSearch]);

  const insertFormatting = (before: string, after: string, placeholder: string) => {
    if (!draft) return;
    const currentText = draft.draftContentHtml ?? draft.contentHtml ?? '';
    const el = editorTextareaRef.current;
    if (!el) {
      setDraft({ ...draft, draftContentHtml: `${currentText}\n${before}${placeholder}${after}` });
      return;
    }
    const start = el.selectionStart ?? currentText.length;
    const end = el.selectionEnd ?? currentText.length;
    const selected = currentText.slice(start, end) || placeholder;
    const next = `${currentText.slice(0, start)}${before}${selected}${after}${currentText.slice(end)}`;
    setDraft({ ...draft, draftContentHtml: next });
    setTimeout(() => {
      el.focus();
      const cursor = start + before.length + selected.length + after.length;
      el.setSelectionRange(cursor, cursor);
    }, 0);
  };

  const toggleAudience = (audience: PolicyAudience) => {
    if (!draft) return;
    const exists = draft.audiences.includes(audience);
    const nextAudiences = exists
      ? draft.audiences.filter((a) => a !== audience)
      : [...draft.audiences, audience];
    setDraft({
      ...draft,
      audiences: nextAudiences.length > 0 ? nextAudiences : ['public'],
    });
  };

  const handleSaveDraft = async () => {
    if (!db || !draft || !currentUser) return;
    setBusyAction('draft');
    try {
      const saved = await saveLegalPolicyDraft(db, draft, currentUser.email || 'admin');
      setDraft(saved);
      toast({
        title: 'Draft Saved',
        description: `${saved.title} draft saved securely. Public pages remain unchanged until you click Publish.`,
      });
    } catch (err: any) {
      toast({
        title: 'Save Draft Failed',
        description: err?.message || 'Could not save draft. Check Admin permissions.',
        variant: 'destructive',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handlePublish = async () => {
    if (!db || !draft || !currentUser) return;
    setBusyAction('publish');
    try {
      const published = await publishLegalPolicy(
        db,
        draft,
        currentUser.email || 'admin',
        changeNote.trim() || `Published updated ${draft.title}`
      );
      setDraft(published);
      setChangeNote('');
      toast({
        title: `Published Live (v${published.version})`,
        description: `${published.title} is now automatically updated across the Website, Footer, and connected Dashboards.`,
      });
    } catch (err: any) {
      toast({
        title: 'Publish Failed',
        description: err?.message || 'Could not publish policy.',
        variant: 'destructive',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleUnpublish = async () => {
    if (!db || !draft || !currentUser) return;
    setBusyAction('unpublish');
    try {
      const updated = await unpublishLegalPolicy(db, draft, currentUser.email || 'admin');
      setDraft(updated);
      toast({
        title: 'Policy Unpublished',
        description: `${updated.title} has been hidden from public pages and footer links.`,
      });
    } catch (err: any) {
      toast({
        title: 'Unpublish Failed',
        description: err?.message || 'Could not unpublish policy.',
        variant: 'destructive',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreatePolicy = async () => {
    if (!db || !currentUser) return;
    const cleanTitle = newTitle.trim();
    const slug = slugifyPolicyKey(cleanTitle);
    if (!cleanTitle || !slug) {
      toast({
        title: 'Policy Title Required',
        description: 'Please enter a clear policy name.',
        variant: 'destructive',
      });
      return;
    }
    if (allPolicies.some((p) => p.id === slug)) {
      toast({
        title: 'Policy Already Exists',
        description: `A policy with key "${slug}" already exists. Select it from the sidebar to edit.`,
        variant: 'destructive',
      });
      return;
    }

    setBusyAction('create');
    try {
      const today = new Date().toISOString().slice(0, 10);
      const newPolicy: LegalPolicyRecord = {
        id: slug,
        slug,
        title: cleanTitle,
        hindiTitle: newHindiTitle.trim(),
        category: newCategory,
        summary: newSummary.trim() || `Official ${cleanTitle} for Dukaango Job Hub / JobConnect Pro.`,
        contentHtml: `<h2>1. Overview</h2><p>Enter official terms for ${cleanTitle} here.</p>`,
        draftContentHtml: `<h2>1. Overview</h2><p>Enter official terms for ${cleanTitle} here.</p>`,
        status: 'Draft',
        version: 1,
        effectiveDate: today,
        lastUpdatedAt: new Date().toISOString(),
        updatedBy: currentUser.email || 'admin',
        audiences: ['public', 'candidate', 'agent', 'worker'],
        showInFooter: true,
        requireOnRegistration: false,
        requireOnPaidService: false,
        displayOrder: allPolicies.length + 1,
        isBuiltIn: false,
      };
      await saveLegalPolicyDraft(db, newPolicy, currentUser.email || 'admin');
      setSelectedId(slug);
      setDraft(newPolicy);
      setCreateOpen(false);
      setNewTitle('');
      setNewHindiTitle('');
      setNewSummary('');
      toast({
        title: 'New Policy Draft Created',
        description: `${cleanTitle} created as Draft. Edit and click Publish Live when ready.`,
      });
    } catch (err: any) {
      toast({
        title: 'Creation Failed',
        description: err?.message || 'Could not create policy.',
        variant: 'destructive',
      });
    } finally {
      setBusyAction(null);
    }
  };

  if (authLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <Card className="max-w-lg mx-auto mt-12 rounded-3xl border-2 border-rose-200 p-8 text-center space-y-4">
        <ShieldAlert className="h-12 w-12 text-rose-600 mx-auto" />
        <h2 className="text-xl font-black uppercase text-slate-900">Admin Access Required</h2>
        <p className="text-sm font-bold text-slate-600">
          Only authorized Administrators can create, edit, publish, or unpublish legal policies.
        </p>
      </Card>
    );
  }

  const publishedCount = allPolicies.filter((p) => p.status === 'Published').length;

  return (
    <div className="space-y-6 pb-16 max-w-[1500px] mx-auto">
      {/* HEADER */}
      <header className="box-3d-sky rounded-[32px] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge className="bg-indigo-600 text-white border-none px-3.5 py-1 rounded-full font-black text-[10px] uppercase tracking-widest">
              Existing Admin Panel • Integrated Module
            </Badge>
            <Badge className="bg-emerald-600 text-white border-none px-3 py-1 rounded-full font-black text-[10px] uppercase">
              {publishedCount}/{allPolicies.length} Published Live
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-4xl font-black text-slate-950 tracking-tight uppercase flex items-center gap-3">
            <Scale className="h-8 w-8 text-indigo-600 shrink-0" />
            Legal &amp; Policy Management
          </h1>
          <p className="text-xs sm:text-sm font-bold text-slate-600">
            Publish once here — policies automatically sync live to the Public Website, Footer, Candidate, Agent, Worker &amp; Employer Dashboards with immutable version &amp; consent history.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            asChild
            variant="outline"
            className="h-11 rounded-2xl border-2 border-indigo-200 bg-white font-black uppercase text-xs"
          >
            <Link href="/policies" target="_blank">
              <Globe className="h-4 w-4 mr-1.5 text-indigo-600" /> View Live Public Policies
            </Link>
          </Button>
          <Button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="btn-3d-primary h-11 px-5 rounded-2xl text-white font-black uppercase text-xs"
          >
            <Plus className="h-4 w-4 mr-1.5" /> Create Policy
          </Button>
        </div>
      </header>

      {/* MAIN TWO-COLUMN STUDIO */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT POLICY DIRECTORY (ALL 12 BUILT-IN + CUSTOM) */}
        <Card className="lg:col-span-4 xl:col-span-3 rounded-[28px] border-2 border-sky-200 bg-white overflow-hidden shadow-md">
          <CardHeader className="p-4 border-b border-slate-100 bg-slate-50/70 space-y-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-xs font-black uppercase tracking-wider text-slate-800">
                All Platform Policies ({allPolicies.length})
              </CardTitle>
              {policiesLoading && <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />}
            </div>
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                placeholder="Search policy..."
                className="pl-9 h-10 rounded-xl bg-white text-xs font-bold"
              />
            </div>
          </CardHeader>
          <CardContent className="p-2.5 max-h-[72vh] overflow-y-auto space-y-1.5">
            {filteredPolicies.map((p) => {
              const isSelected = selectedPolicy?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(p.id);
                    setActiveTab('editor');
                  }}
                  className={`w-full text-left p-3 rounded-2xl border-2 transition-all cursor-pointer flex flex-col gap-1 ${
                    isSelected
                      ? 'bg-indigo-50 border-indigo-500 shadow-sm'
                      : 'bg-white border-transparent hover:border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-900 truncate">{p.title}</span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase shrink-0 ${
                        p.status === 'Published'
                          ? 'bg-emerald-100 text-emerald-800'
                          : p.status === 'Unpublished'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-500">
                    <span className="truncate">{p.hindiTitle || p.slug}</span>
                    <span className="font-mono text-indigo-700 shrink-0">v{p.version}</span>
                  </div>
                </button>
              );
            })}
          </CardContent>
        </Card>

        {/* RIGHT EDITOR / VERSION HISTORY / ACCEPTANCE AUDIT */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-5">
          {/* Sub-tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-2.5 rounded-2xl border-2 border-sky-100 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant={activeTab === 'editor' ? 'default' : 'ghost'}
                onClick={() => setActiveTab('editor')}
                className={`h-10 rounded-xl font-black uppercase text-xs ${
                  activeTab === 'editor' ? 'bg-indigo-600 text-white' : 'text-slate-700'
                }`}
              >
                <FileText className="h-4 w-4 mr-1.5" /> Policy Editor &amp; Preview
              </Button>
              <Button
                type="button"
                variant={activeTab === 'versions' ? 'default' : 'ghost'}
                onClick={() => setActiveTab('versions')}
                className={`h-10 rounded-xl font-black uppercase text-xs ${
                  activeTab === 'versions' ? 'bg-indigo-600 text-white' : 'text-slate-700'
                }`}
              >
                <History className="h-4 w-4 mr-1.5" /> Version History ({versionHistory?.length || 0})
              </Button>
              <Button
                type="button"
                variant={activeTab === 'acceptances' ? 'default' : 'ghost'}
                onClick={() => setActiveTab('acceptances')}
                className={`h-10 rounded-xl font-black uppercase text-xs ${
                  activeTab === 'acceptances' ? 'bg-indigo-600 text-white' : 'text-slate-700'
                }`}
              >
                <Users className="h-4 w-4 mr-1.5" /> User Acceptances ({acceptanceRecords?.length || 0})
              </Button>
            </div>

            {draft && (
              <Link
                href={getPolicyPublicHref(draft)}
                target="_blank"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-black uppercase hover:bg-sky-100"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Live Route: {getPolicyPublicHref(draft)}
              </Link>
            )}
          </div>

          {/* TAB 1: RICH POLICY EDITOR */}
          {activeTab === 'editor' && draft && (
            <Card className="rounded-[28px] border-2 border-indigo-200 bg-white shadow-md overflow-hidden">
              <CardHeader className="p-5 sm:p-6 bg-gradient-to-r from-indigo-50 via-white to-sky-50 border-b border-indigo-100 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge
                        className={`text-[10px] font-black uppercase border-none ${
                          draft.status === 'Published'
                            ? 'bg-emerald-600 text-white'
                            : draft.status === 'Unpublished'
                              ? 'bg-rose-600 text-white'
                              : 'bg-amber-500 text-white'
                        }`}
                      >
                        {draft.status}
                      </Badge>
                      <Badge variant="outline" className="text-[10px] font-black">
                        Current Version: v{draft.version}
                      </Badge>
                      <span className="text-[11px] font-bold text-slate-500 inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" /> Last Updated: {formatDateTime(draft.lastUpdatedAt)}
                      </span>
                    </div>
                    <CardTitle className="text-xl sm:text-2xl font-black text-slate-950 mt-1">
                      {draft.title}
                    </CardTitle>
                  </div>

                  {/* Action Buttons: Save Draft / Publish / Unpublish */}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busyAction !== null}
                      onClick={handleSaveDraft}
                      className="h-10 rounded-xl border-2 border-slate-300 font-black uppercase text-xs"
                    >
                      {busyAction === 'draft' ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                      ) : (
                        <Save className="h-4 w-4 mr-1.5" />
                      )}
                      Save Draft
                    </Button>
                    {draft.status === 'Published' && (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={busyAction !== null}
                        onClick={handleUnpublish}
                        className="h-10 rounded-xl border-2 border-rose-300 text-rose-700 hover:bg-rose-50 font-black uppercase text-xs"
                      >
                        {busyAction === 'unpublish' ? (
                          <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                        ) : (
                          <EyeOff className="h-4 w-4 mr-1.5" />
                        )}
                        Unpublish
                      </Button>
                    )}
                    <Button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handlePublish}
                      className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase text-xs shadow-md"
                    >
                      {busyAction === 'publish' ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                      ) : (
                        <Send className="h-4 w-4 mr-1.5" />
                      )}
                      Publish Live
                    </Button>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="p-5 sm:p-6 space-y-6">
                {/* Metadata Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-black uppercase text-slate-700">Policy Title *</Label>
                    <Input
                      value={draft.title}
                      onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                      className="h-11 rounded-xl font-bold"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-black uppercase text-slate-700">Hindi Subtitle</Label>
                    <Input
                      value={draft.hindiTitle || ''}
                      onChange={(e) => setDraft({ ...draft, hindiTitle: e.target.value })}
                      placeholder="जैसे: नियम एवं शर्तें"
                      className="h-11 rounded-xl font-bold"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-black uppercase text-slate-700">Effective Date *</Label>
                    <Input
                      type="date"
                      value={draft.effectiveDate}
                      onChange={(e) => setDraft({ ...draft, effectiveDate: e.target.value })}
                      className="h-11 rounded-xl font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-black uppercase text-slate-700">Short Summary</Label>
                    <Input
                      value={draft.summary}
                      onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
                      className="h-11 rounded-xl font-semibold"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-black uppercase text-slate-700">
                      Publish Change Note (Recorded in Version History)
                    </Label>
                    <Input
                      value={changeNote}
                      onChange={(e) => setChangeNote(e.target.value)}
                      placeholder="e.g. Updated refund timeline and payout rules"
                      className="h-11 rounded-xl font-semibold"
                    />
                  </div>
                </div>

                {/* Rich Text Editor + Live Preview */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label className="text-xs font-black uppercase text-slate-700">
                      Rich Text Policy Content
                    </Label>
                    <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                      {(['edit', 'split', 'preview'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setEditorMode(m)}
                          className={`px-3 py-1 rounded-lg text-[11px] font-black uppercase cursor-pointer transition ${
                            editorMode === m ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
                          }`}
                        >
                          {m === 'split' ? 'Split View' : m === 'edit' ? 'Editor' : 'Preview'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Formatting Toolbar */}
                  {editorMode !== 'preview' && (
                    <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-2xl bg-slate-50 border border-slate-200">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => insertFormatting('<h2>', '</h2>', 'Section Heading')}
                        className="h-8 px-2.5 text-xs font-black"
                        title="Heading 2"
                      >
                        <Heading2 className="h-4 w-4 mr-1" /> H2
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => insertFormatting('<h3>', '</h3>', 'Subheading')}
                        className="h-8 px-2.5 text-xs font-black"
                        title="Heading 3"
                      >
                        <Heading3 className="h-4 w-4 mr-1" /> H3
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => insertFormatting('<p>', '</p>', 'Paragraph text...')}
                        className="h-8 px-2.5 text-xs font-black"
                        title="Paragraph"
                      >
                        P
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => insertFormatting('<strong>', '</strong>', 'Bold text')}
                        className="h-8 px-2"
                        title="Bold"
                      >
                        <Bold className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => insertFormatting('<em>', '</em>', 'Italic text')}
                        className="h-8 px-2"
                        title="Italic"
                      >
                        <Italic className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => insertFormatting('<u>', '</u>', 'Underlined text')}
                        className="h-8 px-2"
                        title="Underline"
                      >
                        <Underline className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          insertFormatting('<ul>\n  <li>', '</li>\n</ul>', 'Bullet point item')
                        }
                        className="h-8 px-2"
                        title="Bullet List"
                      >
                        <List className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          insertFormatting('<ol>\n  <li>', '</li>\n</ol>', 'Numbered item')
                        }
                        className="h-8 px-2"
                        title="Numbered List"
                      >
                        <ListOrdered className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          insertFormatting('<blockquote>', '</blockquote>', 'Important legal notice')
                        }
                        className="h-8 px-2"
                        title="Callout Quote"
                      >
                        <Quote className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => insertFormatting('\n<hr />\n', '', '')}
                        className="h-8 px-2"
                        title="Horizontal Divider"
                      >
                        <Minus className="h-4 w-4" />
                      </Button>
                    </div>
                  )}

                  <div
                    className={`grid gap-4 ${
                      editorMode === 'split' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
                    }`}
                  >
                    {editorMode !== 'preview' && (
                      <Textarea
                        ref={editorTextareaRef}
                        value={draft.draftContentHtml ?? draft.contentHtml}
                        onChange={(e) => setDraft({ ...draft, draftContentHtml: e.target.value })}
                        rows={15}
                        className="rounded-2xl border-2 border-slate-200 font-mono text-xs sm:text-sm leading-relaxed p-4"
                        placeholder="<h2>1. Section Title</h2><p>Write official policy terms...</p>"
                      />
                    )}
                    {editorMode !== 'edit' && (
                      <div className="rounded-2xl border-2 border-indigo-100 bg-slate-50/70 p-5 max-h-[420px] overflow-y-auto space-y-3">
                        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                          <span className="text-[10px] font-black uppercase tracking-widest text-indigo-700 inline-flex items-center gap-1">
                            <Eye className="h-3.5 w-3.5" /> Live Public Preview
                          </span>
                          <span className="text-[10px] font-bold text-slate-500">
                            Effective: {draft.effectiveDate}
                          </span>
                        </div>
                        <RichPolicyRenderer html={draft.draftContentHtml ?? draft.contentHtml} />
                      </div>
                    )}
                  </div>
                </div>

                {/* Automatic Distribution & Consent Settings */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                  <div className="rounded-2xl border border-slate-200 p-4 space-y-3 bg-slate-50/60">
                    <p className="text-xs font-black uppercase text-slate-800">
                      Automatic Display Destinations
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {AUDIENCE_OPTIONS.map((aud) => {
                        const checked = draft.audiences.includes(aud.id);
                        return (
                          <button
                            key={aud.id}
                            type="button"
                            onClick={() => toggleAudience(aud.id)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-black border-2 transition cursor-pointer ${
                              checked
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300'
                            }`}
                          >
                            {checked ? '✓ ' : ''}
                            {aud.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 p-4 space-y-3.5 bg-slate-50/60">
                    <p className="text-xs font-black uppercase text-slate-800">
                      Footer &amp; Consent Automation
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700">
                        Show Automatically in Website &amp; Dashboard Footer
                      </span>
                      <Switch
                        checked={draft.showInFooter}
                        onCheckedChange={(v) => setDraft({ ...draft, showInFooter: v })}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700">
                        Require Checkbox Acceptance During Registration
                      </span>
                      <Switch
                        checked={draft.requireOnRegistration}
                        onCheckedChange={(v) => setDraft({ ...draft, requireOnRegistration: v })}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700">
                        Require Checkbox Acceptance Before Paid Services
                      </span>
                      <Switch
                        checked={draft.requireOnPaidService}
                        onCheckedChange={(v) => setDraft({ ...draft, requireOnPaidService: v })}
                      />
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* TAB 2: IMMUTABLE VERSION HISTORY */}
          {activeTab === 'versions' && draft && (
            <Card className="rounded-[28px] border-2 border-indigo-200 bg-white shadow-md">
              <CardHeader className="p-6 border-b border-slate-100">
                <CardTitle className="text-lg font-black uppercase text-slate-950">
                  Immutable Version History — {draft.title}
                </CardTitle>
                <CardDescription className="text-xs font-bold text-slate-600">
                  Every published version is archived permanently so historical user consent records remain legally verifiable.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-3">
                {!versionHistory || versionHistory.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-slate-50 border-2 border-dashed border-slate-200 text-center space-y-2">
                    <History className="h-8 w-8 text-slate-400 mx-auto" />
                    <p className="text-sm font-black text-slate-700">
                      No Archived Versions Yet
                    </p>
                    <p className="text-xs font-semibold text-slate-500">
                      Click &ldquo;Publish Live&rdquo; in the editor to archive Version {draft.version} into immutable history.
                    </p>
                  </div>
                ) : (
                  versionHistory.map((ver) => (
                    <div
                      key={ver.id || `v-${ver.version}`}
                      className="p-4 rounded-2xl border-2 border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge className="bg-indigo-600 text-white text-[10px] font-black">
                            Version {ver.version}
                          </Badge>
                          <span className="text-xs font-black text-slate-900">
                            Effective: {ver.effectiveDate}
                          </span>
                          <span className="text-[11px] font-bold text-slate-500">
                            Published {formatDateTime(ver.publishedAt)} by {ver.publishedBy}
                          </span>
                        </div>
                        {ver.changeNote && (
                          <p className="text-xs font-semibold text-slate-600">{ver.changeNote}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setPreviewVersion(ver)}
                          className="rounded-xl text-xs font-black"
                        >
                          <Eye className="h-3.5 w-3.5 mr-1" /> Preview
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            setDraft({
                              ...draft,
                              draftContentHtml: ver.contentHtml,
                              effectiveDate: ver.effectiveDate,
                            });
                            setActiveTab('editor');
                            toast({
                              title: `Loaded v${ver.version} into Draft`,
                              description: 'Review in the editor and click Publish Live to republish as a new version.',
                            });
                          }}
                          className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black"
                        >
                          <RotateCcw className="h-3.5 w-3.5 mr-1" /> Load to Draft
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          )}

          {/* TAB 3: IMMUTABLE ACCEPTANCE AUDIT LOG */}
          {activeTab === 'acceptances' && (
            <Card className="rounded-[28px] border-2 border-indigo-200 bg-white shadow-md">
              <CardHeader className="p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-lg font-black uppercase text-slate-950">
                    Immutable User Policy Acceptance Records
                  </CardTitle>
                  <CardDescription className="text-xs font-bold text-slate-600">
                    Timestamped audit trail storing User ID, Role, Policy ID, Version, and Context (read-only immutable history).
                  </CardDescription>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    value={acceptanceSearch}
                    onChange={(e) => setAcceptanceSearch(e.target.value)}
                    placeholder="Filter user / policy..."
                    className="pl-9 h-10 rounded-xl text-xs font-bold"
                  />
                </div>
              </CardHeader>
              <CardContent className="p-4 sm:p-6 overflow-x-auto">
                {filteredAcceptances.length === 0 ? (
                  <div className="p-10 text-center space-y-2 text-slate-500">
                    <CheckCircle2 className="h-8 w-8 mx-auto text-slate-400" />
                    <p className="text-sm font-black">No Policy Acceptance Records Yet</p>
                    <p className="text-xs font-semibold">
                      Every user registration and paid service checkout automatically records immutable consent entries here.
                    </p>
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b-2 border-slate-200 text-[10px] font-black uppercase text-slate-500">
                        <th className="py-2.5 px-3">User</th>
                        <th className="py-2.5 px-3">Role</th>
                        <th className="py-2.5 px-3">Policy</th>
                        <th className="py-2.5 px-3">Version</th>
                        <th className="py-2.5 px-3">Context</th>
                        <th className="py-2.5 px-3">Accepted At</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredAcceptances.map((rec, i) => (
                        <tr key={rec.id || i} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3">
                            <p className="font-black text-slate-900">{rec.userName || rec.userEmail || 'User'}</p>
                            <p className="font-mono text-[10px] text-slate-500">{rec.userId}</p>
                          </td>
                          <td className="py-2.5 px-3 uppercase font-black text-indigo-700">
                            {rec.userRole}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-slate-800">{rec.policyTitle}</td>
                          <td className="py-2.5 px-3">
                            <Badge variant="outline" className="font-mono text-[10px] font-black">
                              v{rec.policyVersion}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-3 uppercase text-[10px] font-black text-slate-600">
                            {rec.context}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-600 whitespace-nowrap">
                            {formatDateTime(rec.acceptedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* CREATE NEW POLICY DIALOG */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-black uppercase">Create New Legal Policy</DialogTitle>
            <DialogDescription className="text-xs font-bold">
              New policies start as Drafts and automatically appear on Website, Footer &amp; Dashboards once Published.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase">Policy Name *</Label>
              <Input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Cookie Policy or Partner NDA"
                className="h-11 rounded-xl font-bold"
              />
              {newTitle.trim() && (
                <p className="text-[11px] font-mono text-indigo-700">
                  Public URL: /policies/{slugifyPolicyKey(newTitle)}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase">Hindi Title (Optional)</Label>
              <Input
                value={newHindiTitle}
                onChange={(e) => setNewHindiTitle(e.target.value)}
                placeholder="जैसे: कुकी पॉलिसी"
                className="h-11 rounded-xl font-bold"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase">Category</Label>
              <div className="grid grid-cols-2 gap-2">
                {(['core', 'financial', 'role', 'compliance'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setNewCategory(cat)}
                    className={`h-10 rounded-xl border-2 text-xs font-black uppercase cursor-pointer ${
                      newCategory === cat
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase">Short Summary</Label>
              <Input
                value={newSummary}
                onChange={(e) => setNewSummary(e.target.value)}
                placeholder="Brief one-line summary for policy directory"
                className="h-11 rounded-xl font-semibold"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} className="rounded-xl">
                Cancel
              </Button>
              <Button
                type="button"
                disabled={busyAction === 'create'}
                onClick={handleCreatePolicy}
                className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase text-xs"
              >
                {busyAction === 'create' ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
                Create Draft
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* VERSION SNAPSHOT PREVIEW MODAL */}
      <Dialog open={Boolean(previewVersion)} onOpenChange={(open) => !open && setPreviewVersion(null)}>
        <DialogContent className="max-w-2xl max-h-[82vh] overflow-y-auto rounded-3xl">
          {previewVersion && (
            <>
              <DialogHeader>
                <Badge className="w-fit bg-indigo-600 text-white text-[10px] font-black">
                  Archived Version v{previewVersion.version}
                </Badge>
                <DialogTitle className="text-xl font-black">{previewVersion.title}</DialogTitle>
                <DialogDescription className="text-xs font-bold">
                  Effective {previewVersion.effectiveDate} • Published {formatDateTime(previewVersion.publishedAt)}
                </DialogDescription>
              </DialogHeader>
              <div className="py-4 border-t border-slate-200">
                <RichPolicyRenderer html={previewVersion.contentHtml} />
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
