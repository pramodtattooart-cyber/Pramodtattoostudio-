'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  collection,
  doc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
} from 'firebase/firestore';
import { useFirestore, useUser } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  FileText,
  Plus,
  Search,
  Save,
  Trash2,
  Copy,
  Download,
  Upload,
  Pin,
  RefreshCw,
  Loader2,
  Code2,
  Check,
  FolderOpen,
  FilePlus2,
  CopyPlus,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

export type ScriptColorTag = 'indigo' | 'emerald' | 'amber' | 'rose' | 'sky' | 'slate';

export interface ScriptNoteRecord {
  id: string;
  ownerUid: string;
  ownerName?: string;
  ownerEmail?: string;
  title: string;
  category: string;
  language?: string;
  colorTag: ScriptColorTag;
  content: string;
  fileName?: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

const COLOR_TAGS: Record<
  ScriptColorTag,
  { label: string; dot: string; badge: string; border: string }
> = {
  indigo: {
    label: 'Indigo',
    dot: 'bg-indigo-500',
    badge: 'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-900/50 dark:text-indigo-200 dark:border-indigo-700',
    border: 'border-l-indigo-500',
  },
  emerald: {
    label: 'Green',
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-900/50 dark:text-emerald-200 dark:border-emerald-700',
    border: 'border-l-emerald-500',
  },
  amber: {
    label: 'Amber',
    dot: 'bg-amber-500',
    badge: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-900/50 dark:text-amber-200 dark:border-amber-700',
    border: 'border-l-amber-500',
  },
  rose: {
    label: 'Red',
    dot: 'bg-rose-500',
    badge: 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-900/50 dark:text-rose-200 dark:border-rose-700',
    border: 'border-l-rose-500',
  },
  sky: {
    label: 'Blue',
    dot: 'bg-sky-500',
    badge: 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-900/50 dark:text-sky-200 dark:border-sky-700',
    border: 'border-l-sky-500',
  },
  slate: {
    label: 'Grey',
    dot: 'bg-slate-500',
    badge: 'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600',
    border: 'border-l-slate-500',
  },
};

const ALL_COLOR_TAGS = Object.keys(COLOR_TAGS) as ScriptColorTag[];

const PRESET_CATEGORIES = [
  'Calling Script',
  'Sales Pitch',
  'WhatsApp Template',
  'Video Script',
  'Follow-up Script',
  'Website Code',
  'PHP / API Script',
  'Training Script',
  'General Note',
  'Other',
];

const LANGUAGE_OPTIONS = [
  'Plain Text',
  'Hindi / Hinglish',
  'JavaScript / TS',
  'PHP',
  'HTML / CSS',
  'JSON',
  'SQL',
  'Python',
  'Markdown',
];

const MAX_CONTENT_BYTES = 100000;

function getSafeColorTag(val?: string): ScriptColorTag {
  if (val && val in COLOR_TAGS) return val as ScriptColorTag;
  return 'indigo';
}

function guessLanguageFromFile(fileName: string): string {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  if (ext === 'php') return 'PHP';
  if (ext === 'js' || ext === 'ts' || ext === 'jsx' || ext === 'tsx') return 'JavaScript / TS';
  if (ext === 'html' || ext === 'htm' || ext === 'css') return 'HTML / CSS';
  if (ext === 'json') return 'JSON';
  if (ext === 'sql') return 'SQL';
  if (ext === 'py') return 'Python';
  if (ext === 'md') return 'Markdown';
  return 'Plain Text';
}

interface ScriptNotebookProps {
  mode: 'admin' | 'owner';
  ownerName?: string;
}

export function ScriptNotebook({ mode, ownerName }: ScriptNotebookProps) {
  const db = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [scripts, setScripts] = useState<ScriptNoteRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [colorFilter, setColorFilter] = useState<ScriptColorTag | 'ALL'>('ALL');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Calling Script');
  const [customCategory, setCustomCategory] = useState('');
  const [language, setLanguage] = useState('Plain Text');
  const [colorTag, setColorTag] = useState<ScriptColorTag>('indigo');
  const [content, setContent] = useState('');
  const [fileName, setFileName] = useState('');
  const [pinned, setPinned] = useState(false);
  const [monoMode, setMonoMode] = useState(false);

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [dirty, setDirty] = useState(false);

  const loadDraftFromRecord = useCallback((rec: ScriptNoteRecord) => {
    const isPreset = PRESET_CATEGORIES.includes(rec.category);
    setSelectedId(rec.id);
    setTitle(rec.title);
    setCategory(isPreset ? rec.category : '__CUSTOM__');
    setCustomCategory(isPreset ? '' : rec.category);
    setLanguage(rec.language || 'Plain Text');
    setColorTag(getSafeColorTag(rec.colorTag));
    setContent(rec.content || '');
    setFileName(rec.fileName || '');
    setPinned(Boolean(rec.pinned));
    setMonoMode(
      ['JavaScript / TS', 'PHP', 'HTML / CSS', 'JSON', 'SQL', 'Python'].includes(rec.language || '')
    );
    setDirty(false);
  }, []);

  const resetToNewDraft = useCallback(() => {
    setSelectedId(null);
    setTitle('');
    setCategory('Calling Script');
    setCustomCategory('');
    setLanguage('Plain Text');
    setColorTag('indigo');
    setContent('');
    setFileName('');
    setPinned(false);
    setMonoMode(false);
    setDirty(false);
  }, []);

  const fetchScripts = useCallback(
    async (isRefresh = false) => {
      if (!db || !user) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const q =
          mode === 'admin'
            ? query(collection(db, 'script_notes'), limit(300))
            : query(
                collection(db, 'script_notes'),
                where('ownerUid', '==', user.uid),
                limit(300)
              );
        const snap = await getDocs(q);
        const list: ScriptNoteRecord[] = snap.docs.map((d) => {
          const data = d.data() as Omit<ScriptNoteRecord, 'id'>;
          return {
            id: d.id,
            ...data,
            colorTag: getSafeColorTag(data.colorTag),
            pinned: Boolean(data.pinned),
          };
        });
        list.sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '');
        });
        setScripts(list);
        if (!isRefresh && list.length > 0 && !selectedId) {
          loadDraftFromRecord(list[0]);
        }
      } catch (err: any) {
        console.error('Failed to load script notes:', err);
        toast({
          variant: 'destructive',
          title: 'Scripts Load Failed',
          description: err?.message || 'Could not load script notebook.',
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [db, user, mode, toast, selectedId, loadDraftFromRecord]
  );

  useEffect(() => {
    void fetchScripts(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, user, mode]);

  const categoriesList = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of scripts) {
      counts.set(s.category, (counts.get(s.category) || 0) + 1);
    }
    const all = new Set<string>([...PRESET_CATEGORIES, ...counts.keys()]);
    return Array.from(all).map((name) => ({ name, count: counts.get(name) || 0 }));
  }, [scripts]);

  const filteredScripts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scripts.filter((s) => {
      if (categoryFilter !== 'ALL' && s.category !== categoryFilter) return false;
      if (colorFilter !== 'ALL' && s.colorTag !== colorFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        (s.language || '').toLowerCase().includes(q) ||
        (s.fileName || '').toLowerCase().includes(q) ||
        s.content.toLowerCase().includes(q)
      );
    });
  }, [scripts, searchQuery, categoryFilter, colorFilter]);

  const handleUploadScriptFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    if (file.size > 200 * 1024) {
      toast({
        variant: 'destructive',
        title: 'File bahut badi hai',
        description: 'Kripya 100 KB tak ki text/script file load karein.',
      });
      return;
    }

    try {
      const text = await file.text();
      if (text.length > MAX_CONTENT_BYTES) {
        toast({
          variant: 'destructive',
          title: 'Script limit exceeded',
          description: 'Max 100,000 characters ek script mein save kar sakte hain.',
        });
        return;
      }
      const guessedLang = guessLanguageFromFile(file.name);
      setTitle((prev) => prev.trim() || file.name.replace(/\.[^.]+$/, '').slice(0, 160));
      setContent(text);
      setFileName(file.name.slice(0, 160));
      setLanguage(guessedLang);
      setMonoMode(guessedLang !== 'Plain Text' && guessedLang !== 'Hindi / Hinglish');
      setDirty(true);
      toast({
        title: 'Script File Loaded!',
        description: `${file.name} editor mein load ho gayi hai. Ab Save button dabayein.`,
      });
    } catch {
      toast({
        variant: 'destructive',
        title: 'File Load Failed',
        description: 'Kripya valid plain text script file chunein.',
      });
    }
  };

  const handleSave = async () => {
    if (!db || !user) return;
    const cleanTitle = title.trim().slice(0, 160);
    const rawCat = category === '__CUSTOM__' ? customCategory : category;
    const cleanCategory = (rawCat.trim() || 'General Note').slice(0, 60);
    const cleanContent = content.slice(0, MAX_CONTENT_BYTES);
    const cleanFileName = fileName.trim().slice(0, 160);
    const cleanLanguage = language.trim().slice(0, 32);

    if (!cleanTitle) {
      toast({ variant: 'destructive', title: 'Script Title zaroori hai' });
      return;
    }

    setSaving(true);
    const nowIso = new Date().toISOString();

    try {
      if (selectedId) {
        const updatePayload = {
          title: cleanTitle,
          category: cleanCategory,
          language: cleanLanguage,
          colorTag,
          content: cleanContent,
          fileName: cleanFileName,
          pinned,
          updatedAt: nowIso,
        };
        await updateDoc(doc(db, 'script_notes', selectedId), updatePayload);
        setScripts((prev) => {
          const next = prev.map((s) => (s.id === selectedId ? { ...s, ...updatePayload } : s));
          next.sort((a, b) => {
            if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
            return (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '');
          });
          return next;
        });
        toast({ title: 'Script Updated!', description: `"${cleanTitle}" save ho gayi.` });
      } else {
        const createPayload = {
          ownerUid: user.uid,
          ownerName: (ownerName || user.displayName || user.email?.split('@')[0] || 'User').slice(0, 120),
          ownerEmail: (user.email || '').slice(0, 160),
          title: cleanTitle,
          category: cleanCategory,
          language: cleanLanguage,
          colorTag,
          content: cleanContent,
          fileName: cleanFileName,
          pinned,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        const ref = await addDoc(collection(db, 'script_notes'), createPayload);
        const created: ScriptNoteRecord = { id: ref.id, ...createPayload };
        setScripts((prev) => {
          const next = [created, ...prev];
          next.sort((a, b) => {
            if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
            return (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '');
          });
          return next;
        });
        setSelectedId(ref.id);
        toast({ title: 'Script Saved!', description: `"${cleanTitle}" notebook mein add ho gayi.` });
      }
      setDirty(false);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: err?.message || 'Could not save script.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!db || !selectedId) return;
    setDeleting(true);
    try {
      const deletingTitle = title;
      await deleteDoc(doc(db, 'script_notes', selectedId));
      const remaining = scripts.filter((s) => s.id !== selectedId);
      setScripts(remaining);
      if (remaining.length > 0) loadDraftFromRecord(remaining[0]);
      else resetToNewDraft();
      toast({ title: 'Deleted', description: `"${deletingTitle}" hata di gayi.` });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Delete Failed',
        description: err?.message || 'Could not delete script.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleTogglePin = async (rec: ScriptNoteRecord, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!db) return;
    const nextPinned = !rec.pinned;
    const nowIso = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'script_notes', rec.id), {
        pinned: nextPinned,
        updatedAt: nowIso,
      });
      setScripts((prev) => {
        const next = prev.map((s) =>
          s.id === rec.id ? { ...s, pinned: nextPinned, updatedAt: nowIso } : s
        );
        next.sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '');
        });
        return next;
      });
      if (selectedId === rec.id) setPinned(nextPinned);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Pin Update Failed', description: err?.message });
    }
  };

  const handleCopyContent = () => {
    if (!content) return;
    navigator.clipboard?.writeText(content).then(
      () => {
        setCopied(true);
        toast({ title: 'Script Copied!', description: 'Clipboard mein copy ho gayi.' });
        setTimeout(() => setCopied(false), 1800);
      },
      () => {}
    );
  };

  const handleDownload = () => {
    if (!content && !title) return;
    const safeName = (fileName || `${title || 'script'}.txt`).replace(/[^a-zA-Z0-9._-]/g, '_');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName.includes('.') ? safeName : `${safeName}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDuplicate = () => {
    setSelectedId(null);
    setTitle((prev) => `${prev || 'Untitled Script'} (Copy)`.slice(0, 160));
    setPinned(false);
    setDirty(true);
    toast({
      title: 'Copy Ready',
      description: 'Ab Save button dabakar nayi copy save karein.',
    });
  };

  const charCount = content.length;
  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0;

  return (
    <div className="max-w-7xl mx-auto space-y-5 pb-16">
      {/* HEADER BANNER */}
      <div className="rounded-[32px] p-6 sm:p-7 bg-gradient-to-r from-[#0f172a] via-[#312e81] to-[#0284c7] text-white shadow-[0_8px_0_0_#020617,0_20px_40px_-10px_rgba(30,58,138,0.4)] border-2 border-indigo-400/30">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-white/15 border border-white/25 text-[10px] font-black uppercase tracking-widest">
              <FileText className="h-3.5 w-3.5" /> Script Notebook • Safe Plain-Text Vault
            </span>
            <h1 className="text-2xl sm:text-4xl font-black uppercase tracking-tight">
              My Script Notebook
            </h1>
            <p className="text-indigo-100 font-bold text-xs sm:text-sm max-w-2xl">
              यहाँ अपनी कॉलिंग स्क्रिप्ट, सेल्स पिच, WhatsApp मैसेज, वीडियो स्क्रिप्ट या कोई भी कोड/टेक्स्ट फ़ाइल (.txt, .php, .js, .html, .md) सुरक्षित लोड करें, सेव करें, कॉपी करें और कभी भी एडिट करें।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              type="button"
              onClick={resetToNewDraft}
              className="btn-3d-emerald h-11 px-5 rounded-2xl text-white font-black uppercase text-xs border-0 gap-2"
            >
              <FilePlus2 className="h-4 w-4" /> New Script
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.js,.ts,.jsx,.tsx,.php,.html,.htm,.css,.json,.csv,.sql,.py,.sh,.xml,.log"
              onChange={(e) => void handleUploadScriptFile(e)}
              className="hidden"
            />
            <Button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn-3d-primary h-11 px-5 rounded-2xl text-white font-black uppercase text-xs border-0 gap-2"
            >
              <Upload className="h-4 w-4" /> Load Script File
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={refreshing}
              onClick={() => void fetchScripts(true)}
              className="h-11 w-11 p-0 rounded-2xl border-2 border-white/40 bg-white/10 text-white hover:bg-white/20"
              title="Refresh scripts"
            >
              <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
            </Button>
          </div>
        </div>
      </div>

      {/* MAIN TWO-COLUMN NOTEBOOK WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT: SAVED SCRIPTS LIST */}
        <div className="lg:col-span-4 box-3d-global rounded-[28px] overflow-hidden flex flex-col max-h-[760px]">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3 bg-slate-50/70 dark:bg-slate-900/60">
            <div className="flex items-center justify-between">
              <p className="text-xs font-black uppercase text-slate-800 dark:text-slate-100">
                Saved Scripts ({filteredScripts.length})
              </p>
              <button
                type="button"
                onClick={resetToNewDraft}
                className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400 flex items-center gap-1 hover:underline"
              >
                <Plus className="h-3.5 w-3.5" /> Add New
              </button>
            </div>

            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, script text, file..."
                className="h-10 pl-9 rounded-xl border-2 text-xs bg-white dark:bg-[#0b1324]"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full h-9 rounded-xl border-2 border-slate-200 dark:border-slate-700 px-2.5 text-xs font-black bg-white dark:bg-[#0b1324]"
            >
              <option value="ALL">All Categories ({scripts.length})</option>
              {categoriesList.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({c.count})
                </option>
              ))}
            </select>

            <div className="flex flex-wrap gap-1.5">
              {ALL_COLOR_TAGS.map((col) => {
                const active = colorFilter === col;
                return (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setColorFilter(active ? 'ALL' : col)}
                    className={cn(
                      'h-6 px-2 rounded-lg border text-[10px] font-black flex items-center gap-1 transition-all',
                      active
                        ? `${COLOR_TAGS[col].badge} ring-2 ring-slate-700 dark:ring-white`
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    )}
                  >
                    <span className={cn('h-2 w-2 rounded-full', COLOR_TAGS[col].dot)} />
                    {COLOR_TAGS[col].label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <div className="p-10 flex flex-col items-center gap-2">
                <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
                <p className="text-[11px] font-black uppercase text-slate-500">Loading scripts...</p>
              </div>
            ) : filteredScripts.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <FileText className="h-8 w-8 text-slate-400 mx-auto" />
                <p className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">
                  Koi script nahi mili
                </p>
                <p className="text-[11px] font-bold text-slate-500">
                  Right side mein likhein ya &quot;Load Script File&quot; se upload karke Save karein.
                </p>
              </div>
            ) : (
              filteredScripts.map((rec) => {
                const isActive = selectedId === rec.id;
                const tag = COLOR_TAGS[rec.colorTag];
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => loadDraftFromRecord(rec)}
                    className={cn(
                      'w-full text-left p-3.5 border-l-4 transition-colors space-y-1.5',
                      tag.border,
                      isActive
                        ? 'bg-indigo-50/90 dark:bg-indigo-950/50'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-black text-slate-950 dark:text-white line-clamp-1">
                        {rec.title}
                      </p>
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(e) => void handleTogglePin(rec, e)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleTogglePin(rec, e as any);
                        }}
                        className={cn(
                          'p-1 rounded-md shrink-0',
                          rec.pinned
                            ? 'text-amber-600 bg-amber-100 dark:bg-amber-900/50'
                            : 'text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                        )}
                        title={rec.pinned ? 'Unpin' : 'Pin to top'}
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={cn('px-2 py-0.5 rounded-md border text-[10px] font-black', tag.badge)}>
                        {rec.category}
                      </span>
                      {rec.language && rec.language !== 'Plain Text' && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                          {rec.language}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 font-medium">
                      {rec.content || '(Empty script)'}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT: SCRIPT EDITOR */}
        <div className="lg:col-span-8 box-3d-global rounded-[28px] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <span className="text-xs font-black uppercase text-slate-900 dark:text-white">
                {selectedId ? 'Edit Script' : 'New Script'}
              </span>
              {dirty && (
                <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[10px] font-black uppercase">
                  Unsaved
                </span>
              )}
              {fileName && (
                <span className="px-2 py-0.5 rounded-md bg-sky-100 text-sky-900 text-[10px] font-bold flex items-center gap-1">
                  <FolderOpen className="h-3 w-3" /> {fileName}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setMonoMode((m) => !m)}
                className={cn(
                  'h-9 px-3 rounded-xl border-2 text-xs font-black gap-1.5',
                  monoMode && 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-950'
                )}
              >
                <Code2 className="h-3.5 w-3.5" /> Code View
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCopyContent}
                disabled={!content}
                className="h-9 px-3 rounded-xl border-2 text-xs font-black gap-1.5"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                Copy
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownload}
                disabled={!content}
                className="h-9 px-3 rounded-xl border-2 text-xs font-black gap-1.5"
              >
                <Download className="h-3.5 w-3.5" /> Download
              </Button>
              {selectedId && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleDuplicate}
                    className="h-9 px-3 rounded-xl border-2 text-xs font-black gap-1.5"
                    title="Duplicate script"
                  >
                    <CopyPlus className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={deleting}
                    onClick={() => void handleDelete()}
                    className="h-9 px-3 rounded-xl border-2 border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-black"
                    title="Delete script"
                  >
                    {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                  </Button>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6 space-y-1">
              <Label className="text-[11px] font-black uppercase">Script Title *</Label>
              <Input
                value={title}
                onChange={(e) => { setTitle(e.target.value); setDirty(true); }}
                placeholder="e.g. Vendor Calling Script, Hostinger PHP Code..."
                className="h-11 rounded-xl border-2 font-bold"
              />
            </div>

            <div className="sm:col-span-3 space-y-1">
              <Label className="text-[11px] font-black uppercase">Category</Label>
              <select
                value={category}
                onChange={(e) => { setCategory(e.target.value); setDirty(true); }}
                className="w-full h-11 rounded-xl border-2 border-slate-200 dark:border-slate-700 px-2.5 text-xs font-black bg-white dark:bg-[#0b1324]"
              >
                {PRESET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
                <option value="__CUSTOM__">+ Custom...</option>
              </select>
            </div>

            <div className="sm:col-span-3 space-y-1">
              <Label className="text-[11px] font-black uppercase">Type / Language</Label>
              <select
                value={language}
                onChange={(e) => {
                  const val = e.target.value;
                  setLanguage(val);
                  setMonoMode(['JavaScript / TS', 'PHP', 'HTML / CSS', 'JSON', 'SQL', 'Python'].includes(val));
                  setDirty(true);
                }}
                className="w-full h-11 rounded-xl border-2 border-slate-200 dark:border-slate-700 px-2.5 text-xs font-black bg-white dark:bg-[#0b1324]"
              >
                {LANGUAGE_OPTIONS.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>
          </div>

          {category === '__CUSTOM__' && (
            <Input
              value={customCategory}
              onChange={(e) => { setCustomCategory(e.target.value); setDirty(true); }}
              placeholder="Apni custom category likhein..."
              className="h-10 rounded-xl border-2"
            />
          )}

          {/* Color tag + Pin row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-black uppercase text-slate-500 mr-1">Color Tag:</span>
              {ALL_COLOR_TAGS.map((col) => {
                const active = colorTag === col;
                return (
                  <button
                    key={col}
                    type="button"
                    onClick={() => { setColorTag(col); setDirty(true); }}
                    className={cn(
                      'h-7 w-7 rounded-full flex items-center justify-center transition-transform border-2 border-white dark:border-slate-900 shadow',
                      COLOR_TAGS[col].dot,
                      active && 'scale-110 ring-2 ring-offset-1 ring-slate-900 dark:ring-white'
                    )}
                    title={COLOR_TAGS[col].label}
                  >
                    {active && <Check className="h-3.5 w-3.5 text-white" />}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => { setPinned((p) => !p); setDirty(true); }}
              className={cn(
                'h-8 px-3 rounded-xl border-2 text-xs font-black flex items-center gap-1.5 transition-all',
                pinned
                  ? 'bg-amber-100 text-amber-900 border-amber-400'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              )}
            >
              <Pin className="h-3.5 w-3.5" /> {pinned ? 'Pinned Top' : 'Pin Script'}
            </button>
          </div>

          {/* Script Content Editor */}
          <div className="space-y-1.5">
            <Textarea
              rows={15}
              value={content}
              onChange={(e) => { setContent(e.target.value); setDirty(true); }}
              placeholder={'Yahan apni script likhein, paste karein, ya upar "Load Script File" button se koi bhi .txt / .php / .js / .html / .md file load karein...\n\n(Files safely plain text ke roop mein save hoti hain.)'}
              className={cn(
                'rounded-2xl border-2 min-h-[360px] p-4 leading-relaxed resize-y',
                monoMode
                  ? 'font-mono text-xs bg-slate-950 text-emerald-300 border-slate-700 placeholder:text-slate-500'
                  : 'text-sm font-medium bg-white dark:bg-[#0b1324]'
              )}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-500">
              <span className="tabular-nums">
                {wordCount} words • {charCount.toLocaleString()} / {MAX_CONTENT_BYTES.toLocaleString()} chars
              </span>
              <span className="text-[10px] uppercase tracking-wider text-slate-400">
                Plain-text storage only • Safe from script execution
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              className="h-11 px-4 rounded-2xl border-2 font-black uppercase text-xs gap-1.5"
            >
              <Upload className="h-4 w-4 text-indigo-600" /> Load File
            </Button>
            <Button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="btn-3d-emerald h-11 px-7 rounded-2xl text-white font-black uppercase text-xs border-0 gap-2"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {selectedId ? 'Save Changes' : 'Save Script'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
