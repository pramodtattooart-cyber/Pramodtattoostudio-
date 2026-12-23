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
  writeBatch,
} from 'firebase/firestore';
import { useFirestore, useUser } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Phone,
  Plus,
  Search,
  Edit3,
  Trash2,
  Copy,
  MessageCircle,
  Tag,
  Calendar,
  FolderOpen,
  Download,
  Upload,
  RefreshCw,
  Loader2,
  BookMarked,
  ChevronLeft,
  ChevronRight,
  Users,
  ClipboardPaste,
  AlertCircle,
  Check,
  X,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

export type LabelColorKey =
  | 'red'
  | 'orange'
  | 'amber'
  | 'emerald'
  | 'teal'
  | 'blue'
  | 'indigo'
  | 'violet'
  | 'pink'
  | 'slate';

export interface PhonebookContact {
  id: string;
  ownerUid: string;
  ownerName?: string;
  ownerEmail?: string;
  name: string;
  phone: string;
  altPhone?: string;
  businessName?: string;
  city?: string;
  category: string;
  labelName: string;
  labelColor: LabelColorKey;
  year: number;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

const COLOR_STYLES: Record<
  LabelColorKey,
  {
    label: string;
    dot: string;
    pill: string;
    ring: string;
    borderLeft: string;
  }
> = {
  red: {
    label: 'Red',
    dot: 'bg-red-500',
    pill: 'bg-red-100 text-red-800 border-red-300 dark:bg-red-900/50 dark:text-red-200 dark:border-red-700',
    ring: 'ring-red-500',
    borderLeft: 'border-l-red-500',
  },
  orange: {
    label: 'Orange',
    dot: 'bg-orange-500',
    pill: 'bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-900/50 dark:text-orange-200 dark:border-orange-700',
    ring: 'ring-orange-500',
    borderLeft: 'border-l-orange-500',
  },
  amber: {
    label: 'Amber',
    dot: 'bg-amber-500',
    pill: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-900/50 dark:text-amber-200 dark:border-amber-700',
    ring: 'ring-amber-500',
    borderLeft: 'border-l-amber-500',
  },
  emerald: {
    label: 'Green',
    dot: 'bg-emerald-500',
    pill: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-900/50 dark:text-emerald-200 dark:border-emerald-700',
    ring: 'ring-emerald-500',
    borderLeft: 'border-l-emerald-500',
  },
  teal: {
    label: 'Teal',
    dot: 'bg-teal-500',
    pill: 'bg-teal-100 text-teal-800 border-teal-300 dark:bg-teal-900/50 dark:text-teal-200 dark:border-teal-700',
    ring: 'ring-teal-500',
    borderLeft: 'border-l-teal-500',
  },
  blue: {
    label: 'Blue',
    dot: 'bg-blue-500',
    pill: 'bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-900/50 dark:text-blue-200 dark:border-blue-700',
    ring: 'ring-blue-500',
    borderLeft: 'border-l-blue-500',
  },
  indigo: {
    label: 'Indigo',
    dot: 'bg-indigo-500',
    pill: 'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-900/50 dark:text-indigo-200 dark:border-indigo-700',
    ring: 'ring-indigo-500',
    borderLeft: 'border-l-indigo-500',
  },
  violet: {
    label: 'Purple',
    dot: 'bg-violet-500',
    pill: 'bg-violet-100 text-violet-800 border-violet-300 dark:bg-violet-900/50 dark:text-violet-200 dark:border-violet-700',
    ring: 'ring-violet-500',
    borderLeft: 'border-l-violet-500',
  },
  pink: {
    label: 'Pink',
    dot: 'bg-pink-500',
    pill: 'bg-pink-100 text-pink-800 border-pink-300 dark:bg-pink-900/50 dark:text-pink-200 dark:border-pink-700',
    ring: 'ring-pink-500',
    borderLeft: 'border-l-pink-500',
  },
  slate: {
    label: 'Grey',
    dot: 'bg-slate-500',
    pill: 'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600',
    ring: 'ring-slate-500',
    borderLeft: 'border-l-slate-500',
  },
};

const ALL_COLORS = Object.keys(COLOR_STYLES) as LabelColorKey[];

const PRESET_CATEGORIES = [
  'General Customer',
  'VIP Buyer',
  'Retail Shop',
  'Wholesale',
  'Vendor / Partner',
  'Lead / Enquiry',
  'Supplier',
  'Staff',
  'Personal',
  'Other',
];

const PRESET_LABELS: { name: string; color: LabelColorKey }[] = [
  { name: 'VIP', color: 'red' },
  { name: 'Hot Lead', color: 'orange' },
  { name: 'Follow Up', color: 'amber' },
  { name: 'Paid / Done', color: 'emerald' },
  { name: 'Wholesale', color: 'teal' },
  { name: 'Regular', color: 'blue' },
  { name: 'Priority', color: 'indigo' },
  { name: 'Pending', color: 'violet' },
  { name: 'New', color: 'pink' },
  { name: 'Old', color: 'slate' },
];

const PAGE_SIZE = 50;
const SOFT_GOAL = 1000;

function normalizePhoneDigits(raw: string): string {
  return String(raw || '').replace(/[^\d+]/g, '');
}

function getWhatsAppUrl(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  const withCode = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${withCode}`;
}

function getSafeColor(val?: string): LabelColorKey {
  if (val && val in COLOR_STYLES) return val as LabelColorKey;
  return 'blue';
}

interface PhonebookNotebookProps {
  mode: 'admin' | 'owner';
  ownerName?: string;
}

export function PhonebookNotebook({ mode, ownerName }: PhonebookNotebookProps) {
  const db = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentYear = new Date().getFullYear();
  const defaultThreeYears = useMemo(
    () => [currentYear - 1, currentYear, currentYear + 1],
    [currentYear]
  );

  const [contacts, setContacts] = useState<PhonebookContact[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters & sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [yearFilter, setYearFilter] = useState<number | 'ALL'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [colorFilter, setColorFilter] = useState<LabelColorKey | 'ALL'>('ALL');
  const [labelFilter, setLabelFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'name_asc' | 'name_desc' | 'newest' | 'oldest'>('name_asc');
  const [page, setPage] = useState(1);

  // Add / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PhonebookContact | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    altPhone: '',
    businessName: '',
    city: '',
    category: 'General Customer',
    customCategory: '',
    labelName: 'Regular',
    labelColor: 'blue' as LabelColorKey,
    year: currentYear,
    note: '',
  });
  const [duplicateWarning, setDuplicateWarning] = useState<PhonebookContact | null>(null);

  // Bulk Paste modal state
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkDefaultYear, setBulkDefaultYear] = useState(currentYear);
  const [bulkDefaultCategory, setBulkDefaultCategory] = useState('General Customer');
  const [bulkDefaultLabel, setBulkDefaultLabel] = useState('New');
  const [bulkDefaultColor, setBulkDefaultColor] = useState<LabelColorKey>('blue');
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadContacts = useCallback(
    async (isRefresh = false) => {
      if (!db || !user) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const q =
          mode === 'admin'
            ? query(collection(db, 'notebook_phonebook'), limit(1200))
            : query(
                collection(db, 'notebook_phonebook'),
                where('ownerUid', '==', user.uid),
                limit(1200)
              );
        const snap = await getDocs(q);
        const list: PhonebookContact[] = snap.docs.map((d) => {
          const data = d.data() as Omit<PhonebookContact, 'id'>;
          return {
            id: d.id,
            ...data,
            labelColor: getSafeColor(data.labelColor),
            year: Number(data.year) || currentYear,
          };
        });
        setContacts(list);
      } catch (err: any) {
        console.error('Phonebook fetch failed:', err);
        toast({
          variant: 'destructive',
          title: 'Phonebook Load Failed',
          description: err?.message || 'Could not load contacts from database.',
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [db, user, mode, currentYear, toast]
  );

  useEffect(() => {
    void loadContacts(false);
  }, [loadContacts]);

  // Reset pagination when filters change
  useEffect(() => {
    setPage(1);
  }, [searchQuery, yearFilter, categoryFilter, colorFilter, labelFilter, sortBy]);

  // Dynamic year tabs (always shows 3 primary years + any other saved years)
  const yearTabs = useMemo(() => {
    const set = new Set<number>(defaultThreeYears);
    for (const c of contacts) {
      if (Number.isFinite(c.year) && c.year >= 2000 && c.year <= 2100) {
        set.add(c.year);
      }
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [contacts, defaultThreeYears]);

  // Dynamic category list with counts
  const categoryOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of contacts) {
      const cat = (c.category || 'Other').trim();
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    const allNames = new Set<string>([...PRESET_CATEGORIES, ...counts.keys()]);
    return Array.from(allNames).map((name) => ({
      name,
      count: counts.get(name) || 0,
    }));
  }, [contacts]);

  // Dynamic custom label chips with color & counts
  const labelSummary = useMemo(() => {
    const map = new Map<string, { name: string; color: LabelColorKey; count: number }>();
    for (const c of contacts) {
      const key = `${c.labelName.toLowerCase()}__${c.labelColor}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, { name: c.labelName, color: c.labelColor, count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [contacts]);

  // Year counts for 3-year tabs
  const yearCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const c of contacts) {
      counts[c.year] = (counts[c.year] || 0) + 1;
    }
    return counts;
  }, [contacts]);

  // Filtered + sorted contacts
  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = contacts.filter((c) => {
      if (yearFilter !== 'ALL' && c.year !== yearFilter) return false;
      if (categoryFilter !== 'ALL' && c.category !== categoryFilter) return false;
      if (colorFilter !== 'ALL' && c.labelColor !== colorFilter) return false;
      if (labelFilter !== 'ALL' && c.labelName.toLowerCase() !== labelFilter.toLowerCase()) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.altPhone || '').toLowerCase().includes(q) ||
        (c.businessName || '').toLowerCase().includes(q) ||
        (c.city || '').toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.labelName.toLowerCase().includes(q) ||
        (c.note || '').toLowerCase().includes(q) ||
        String(c.year).includes(q)
      );
    });

    list.sort((a, b) => {
      if (sortBy === 'name_asc') return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
      if (sortBy === 'name_desc') return b.name.localeCompare(a.name, 'en', { sensitivity: 'base' });
      if (sortBy === 'oldest') return (a.createdAt || '').localeCompare(b.createdAt || '');
      return (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '');
    });
    return list;
  }, [contacts, searchQuery, yearFilter, categoryFilter, colorFilter, labelFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredContacts.length / PAGE_SIZE));
  const pagedContacts = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredContacts.slice(start, start + PAGE_SIZE);
  }, [filteredContacts, page]);

  const openAddModal = () => {
    setEditing(null);
    setDuplicateWarning(null);
    setForm({
      name: '',
      phone: '',
      altPhone: '',
      businessName: '',
      city: '',
      category: categoryFilter !== 'ALL' ? categoryFilter : 'General Customer',
      customCategory: '',
      labelName: labelFilter !== 'ALL' ? labelFilter : 'Regular',
      labelColor: colorFilter !== 'ALL' ? colorFilter : 'blue',
      year: yearFilter !== 'ALL' ? yearFilter : currentYear,
      note: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (contact: PhonebookContact) => {
    setEditing(contact);
    setDuplicateWarning(null);
    const isPreset = PRESET_CATEGORIES.includes(contact.category);
    setForm({
      name: contact.name,
      phone: contact.phone,
      altPhone: contact.altPhone || '',
      businessName: contact.businessName || '',
      city: contact.city || '',
      category: isPreset ? contact.category : '__CUSTOM__',
      customCategory: isPreset ? '' : contact.category,
      labelName: contact.labelName,
      labelColor: contact.labelColor,
      year: contact.year,
      note: contact.note || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (ignoreDuplicate = false) => {
    if (!db || !user) return;
    const cleanName = form.name.trim().slice(0, 120);
    const cleanPhone = normalizePhoneDigits(form.phone).slice(0, 25);
    const cleanAlt = normalizePhoneDigits(form.altPhone).slice(0, 25);
    const cleanBusiness = form.businessName.trim().slice(0, 120);
    const cleanCity = form.city.trim().slice(0, 80);
    const rawCat = form.category === '__CUSTOM__' ? form.customCategory : form.category;
    const cleanCategory = (rawCat.trim() || 'General Customer').slice(0, 60);
    const cleanLabelName = (form.labelName.trim() || 'General').slice(0, 40);
    const cleanNote = form.note.trim().slice(0, 500);
    const cleanYear = Math.min(2100, Math.max(2000, Math.round(Number(form.year) || currentYear)));

    if (!cleanName) {
      toast({ variant: 'destructive', title: 'Customer naam zaroori hai' });
      return;
    }
    if (cleanPhone.length < 5) {
      toast({ variant: 'destructive', title: 'Sahi phone number dalein (min 5 digits)' });
      return;
    }

    // Duplicate phone check on new entries
    if (!editing && !ignoreDuplicate) {
      const existing = contacts.find(
        (c) => normalizePhoneDigits(c.phone) === cleanPhone && c.phone.length >= 7
      );
      if (existing) {
        setDuplicateWarning(existing);
        return;
      }
    }

    setSaving(true);
    const nowIso = new Date().toISOString();

    try {
      if (editing) {
        const updatePayload = {
          name: cleanName,
          phone: cleanPhone,
          altPhone: cleanAlt,
          businessName: cleanBusiness,
          city: cleanCity,
          category: cleanCategory,
          labelName: cleanLabelName,
          labelColor: form.labelColor,
          year: cleanYear,
          note: cleanNote,
          updatedAt: nowIso,
        };
        await updateDoc(doc(db, 'notebook_phonebook', editing.id), updatePayload);
        setContacts((prev) =>
          prev.map((c) => (c.id === editing.id ? { ...c, ...updatePayload } : c))
        );
        toast({
          title: 'Contact Updated',
          description: `${cleanName} (${cleanPhone}) save ho gaya.`,
        });
      } else {
        const createPayload = {
          ownerUid: user.uid,
          ownerName: (ownerName || user.displayName || user.email?.split('@')[0] || 'User').slice(0, 120),
          ownerEmail: (user.email || '').slice(0, 160),
          name: cleanName,
          phone: cleanPhone,
          altPhone: cleanAlt,
          businessName: cleanBusiness,
          city: cleanCity,
          category: cleanCategory,
          labelName: cleanLabelName,
          labelColor: form.labelColor,
          year: cleanYear,
          note: cleanNote,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        const ref = await addDoc(collection(db, 'notebook_phonebook'), createPayload);
        setContacts((prev) => [{ id: ref.id, ...createPayload }, ...prev]);
        toast({
          title: 'Phone Note Saved',
          description: `${cleanName} — ${cleanLabelName} (${cleanYear})`,
        });
      }
      setModalOpen(false);
      setDuplicateWarning(null);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: err?.message || 'Could not save contact.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (contact: PhonebookContact) => {
    if (!db) return;
    setDeletingId(contact.id);
    try {
      await deleteDoc(doc(db, 'notebook_phonebook', contact.id));
      setContacts((prev) => prev.filter((c) => c.id !== contact.id));
      toast({
        title: 'Deleted',
        description: `${contact.name} hata diya gaya.`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Delete Failed',
        description: err?.message || 'Could not delete contact.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleCopy = (phone: string) => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(phone).then(
      () => toast({ title: 'Copied!', description: phone }),
      () => {}
    );
  };

  const commitBatchContacts = async (
    rows: Array<{
      name: string;
      phone: string;
      altPhone?: string;
      businessName?: string;
      city?: string;
      category?: string;
      labelName?: string;
      labelColor?: LabelColorKey;
      year?: number;
      note?: string;
    }>
  ) => {
    if (!db || !user || rows.length === 0) return;
    setImporting(true);
    try {
      const nowIso = new Date().toISOString();
      const added: PhonebookContact[] = [];
      const ownerDisplay = (ownerName || user.displayName || user.email?.split('@')[0] || 'User').slice(0, 120);
      const ownerMail = (user.email || '').slice(0, 160);

      // Process in chunks of 400 (Firestore batch limit is 500)
      for (let i = 0; i < rows.length; i += 400) {
        const chunk = rows.slice(i, i + 400);
        const batch = writeBatch(db);
        for (const r of chunk) {
          const cleanName = r.name.trim().slice(0, 120);
          const cleanPhone = normalizePhoneDigits(r.phone).slice(0, 25);
          if (!cleanName || cleanPhone.length < 5) continue;

          const docRef = doc(collection(db, 'notebook_phonebook'));
          const payload = {
            ownerUid: user.uid,
            ownerName: ownerDisplay,
            ownerEmail: ownerMail,
            name: cleanName,
            phone: cleanPhone,
            altPhone: normalizePhoneDigits(r.altPhone || '').slice(0, 25),
            businessName: (r.businessName || '').trim().slice(0, 120),
            city: (r.city || '').trim().slice(0, 80),
            category: (r.category || bulkDefaultCategory).trim().slice(0, 60) || 'General Customer',
            labelName: (r.labelName || bulkDefaultLabel).trim().slice(0, 40) || 'New',
            labelColor: getSafeColor(r.labelColor || bulkDefaultColor),
            year: Math.min(2100, Math.max(2000, Math.round(Number(r.year) || bulkDefaultYear))),
            note: (r.note || '').trim().slice(0, 500),
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          batch.set(docRef, payload);
          added.push({ id: docRef.id, ...payload });
        }
        await batch.commit();
      }

      if (added.length === 0) {
        toast({ variant: 'destructive', title: 'Koi valid naam + phone number nahi mila' });
        return;
      }

      setContacts((prev) => [...added, ...prev]);
      toast({
        title: `${added.length} Contacts Imported!`,
        description: 'Sabhi phone numbers Phonebook mein save ho gaye.',
      });
      setBulkText('');
      setBulkOpen(false);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Import Failed',
        description: err?.message || 'Could not import contacts.',
      });
    } finally {
      setImporting(false);
    }
  };

  // Parse bulk pasted lines: Name, Phone, [Label], [Category], [Year], [Note]
  const handleBulkPasteImport = async () => {
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      toast({ variant: 'destructive', title: 'Pehle contacts paste karein' });
      return;
    }

    const parsed = lines
      .map((line) => {
        const parts = line.split(/[,\t|]+/).map((p) => p.trim());
        const [name = '', phone = '', labelName = '', category = '', yearStr = '', note = ''] = parts;
        const parsedYear = Number(yearStr);
        return {
          name,
          phone,
          labelName: labelName || bulkDefaultLabel,
          category: category || bulkDefaultCategory,
          year: Number.isFinite(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100 ? parsedYear : bulkDefaultYear,
          labelColor: bulkDefaultColor,
          note,
        };
      })
      .filter((r) => r.name && normalizePhoneDigits(r.phone).length >= 5);

    if (parsed.length === 0) {
      toast({
        variant: 'destructive',
        title: 'Format sahi nahi hai',
        description: 'Har line mein likhein: Naam, Phone, Label, Category, Year',
      });
      return;
    }

    await commitBatchContacts(parsed);
  };

  const handleExcelFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const XLSX = await import('xlsx');
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(firstSheet, { defval: '' });

      const mapped = rawRows
        .map((row) => {
          const get = (keys: string[]) => {
            for (const k of Object.keys(row)) {
              const lower = k.toLowerCase().trim();
              if (keys.some((t) => lower.includes(t))) return String(row[k] ?? '').trim();
            }
            return '';
          };
          const yearVal = Number(get(['year', 'sal', 'saal']));
          return {
            name: get(['name', 'customer', 'naam', 'client']),
            phone: get(['phone', 'mobile', 'number', 'contact', 'tel']),
            altPhone: get(['whatsapp', 'alt']),
            businessName: get(['business', 'shop', 'company', 'firm']),
            city: get(['city', 'area', 'village', 'address']),
            category: get(['category', 'type', 'group']) || bulkDefaultCategory,
            labelName: get(['label', 'tag', 'status']) || bulkDefaultLabel,
            labelColor: getSafeColor(get(['color', 'colour']).toLowerCase() || bulkDefaultColor),
            year: Number.isFinite(yearVal) && yearVal >= 2000 && yearVal <= 2100 ? yearVal : bulkDefaultYear,
            note: get(['note', 'remark', 'comment']),
          };
        })
        .filter((r) => r.name && normalizePhoneDigits(r.phone).length >= 5);

      if (mapped.length === 0) {
        toast({
          variant: 'destructive',
          title: 'Excel mein valid contacts nahi mile',
          description: 'Columns mein Name aur Phone zaroori hain.',
        });
        return;
      }

      await commitBatchContacts(mapped.slice(0, 1200));
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'File Import Failed',
        description: err?.message || 'Could not read Excel/CSV file.',
      });
    }
  };

  const handleExportExcel = async () => {
    if (filteredContacts.length === 0) {
      toast({ variant: 'destructive', title: 'Export karne ke liye koi contact nahi hai' });
      return;
    }
    setExporting(true);
    try {
      const XLSX = await import('xlsx');
      const rows = filteredContacts.map((c, idx) => ({
        '#': idx + 1,
        Name: c.name,
        Phone: c.phone,
        'Alt / WhatsApp': c.altPhone || '',
        Business: c.businessName || '',
        City: c.city || '',
        Category: c.category,
        Label: c.labelName,
        Color: c.labelColor,
        Year: c.year,
        Note: c.note || '',
        'Saved At': c.createdAt ? c.createdAt.slice(0, 10) : '',
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Phonebook');
      XLSX.writeFile(wb, `Business_Diary_Phonebook_${new Date().toISOString().slice(0, 10)}.xlsx`);
      toast({
        title: 'Excel Downloaded',
        description: `${rows.length} contacts export ho gaye.`,
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Export Failed', description: err?.message });
    } finally {
      setExporting(false);
    }
  };

  const clearFilters = () => {
    setSearchQuery('');
    setYearFilter('ALL');
    setCategoryFilter('ALL');
    setColorFilter('ALL');
    setLabelFilter('ALL');
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    yearFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    colorFilter !== 'ALL' ||
    labelFilter !== 'ALL';

  const progressPct = Math.min(100, Math.round((contacts.length / SOFT_GOAL) * 100));

  return (
    <div className="space-y-5">
      {/* HEADER CARD WITH CAPACITY BAR */}
      <div className="box-3d-global rounded-[28px] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 text-[10px] font-black uppercase tracking-widest">
              <BookMarked className="h-3.5 w-3.5" /> Business Diary Phonebook • 1,000+ Contacts
            </div>
            <h2 className="text-xl sm:text-2xl font-black uppercase text-slate-950 dark:text-white tracking-tight">
              Customer Phone Notebook (Color Labels &amp; 3-Year Categories)
            </h2>
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300 max-w-2xl">
              कस्टमर के नाम, फ़ोन नंबर, मनचाहे कलर लेबल, कैटेगरी और 3 साल ({defaultThreeYears.join(' / ')}) के हिसाब से 1,000+ नंबर आसानी से सेव और सर्च करें।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              onClick={openAddModal}
              className="btn-3d-emerald h-11 px-5 rounded-2xl text-white font-black uppercase text-xs border-0 gap-2"
            >
              <Plus className="h-4 w-4" /> Add Phone
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setBulkOpen(true)}
              className="h-11 px-4 rounded-2xl border-2 font-black uppercase text-xs gap-1.5"
            >
              <ClipboardPaste className="h-4 w-4 text-indigo-600" /> Bulk Import
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={exporting}
              onClick={handleExportExcel}
              className="h-11 px-4 rounded-2xl border-2 font-black uppercase text-xs gap-1.5"
            >
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4 text-emerald-600" />}
              Excel
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={refreshing}
              onClick={() => void loadContacts(true)}
              className="h-11 w-11 p-0 rounded-2xl border-2"
              title="Refresh contacts"
            >
              <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
            </Button>
          </div>
        </div>

        {/* Capacity Progress Bar */}
        <div className="bg-slate-50 dark:bg-slate-900/70 rounded-2xl p-3.5 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-xs font-black">
            <span className="text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Users className="h-4 w-4 text-indigo-600" />
              Saved Phone Notes: <span className="text-indigo-700 dark:text-indigo-300 tabular-nums">{contacts.length}</span> / 1,000+
            </span>
            <span className="text-slate-500 uppercase text-[10px]">
              Showing {filteredContacts.length} matched
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-sky-500 to-emerald-500 transition-all duration-300"
              style={{ width: `${Math.max(contacts.length > 0 ? 2 : 0, progressPct)}%` }}
            />
          </div>
        </div>

        {/* 3-YEAR TABS */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1 mr-1">
            <Calendar className="h-3.5 w-3.5" /> Year:
          </span>
          <button
            type="button"
            onClick={() => setYearFilter('ALL')}
            className={cn(
              'px-3.5 py-2 rounded-xl text-xs font-black border-2 transition-all',
              yearFilter === 'ALL'
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-950 dark:border-white'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-400'
            )}
          >
            All Years ({contacts.length})
          </button>
          {yearTabs.map((yr) => (
            <button
              key={yr}
              type="button"
              onClick={() => setYearFilter(yr)}
              className={cn(
                'px-3.5 py-2 rounded-xl text-xs font-black border-2 transition-all tabular-nums',
                yearFilter === yr
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
              )}
            >
              {yr} ({yearCounts[yr] || 0})
            </button>
          ))}
        </div>
      </div>

      {/* SEARCH + CATEGORY + COLOR + SORT */}
      <div className="box-3d-global rounded-[26px] p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="relative lg:col-span-5">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search customer name, phone, business, city, label..."
              className="h-11 pl-10 rounded-xl border-2"
            />
          </div>

          <div className="lg:col-span-3">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full h-11 rounded-xl border-2 border-slate-200 dark:border-slate-700 px-3 text-xs font-black bg-white dark:bg-[#0b1324]"
            >
              <option value="ALL">All Categories ({contacts.length})</option>
              {categoryOptions.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({c.count})
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={colorFilter}
              onChange={(e) => setColorFilter(e.target.value as LabelColorKey | 'ALL')}
              className="w-full h-11 rounded-xl border-2 border-slate-200 dark:border-slate-700 px-3 text-xs font-black bg-white dark:bg-[#0b1324]"
            >
              <option value="ALL">All Colors</option>
              {ALL_COLORS.map((col) => (
                <option key={col} value={col}>
                  {COLOR_STYLES[col].label} Label
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="w-full h-11 rounded-xl border-2 border-slate-200 dark:border-slate-700 px-3 text-xs font-black bg-white dark:bg-[#0b1324]"
            >
              <option value="name_asc">Name A → Z</option>
              <option value="name_desc">Name Z → A</option>
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
            </select>
          </div>
        </div>

        {/* Color Dot Quick Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1 mr-1">
            <Tag className="h-3.5 w-3.5" /> Color Filter:
          </span>
          {ALL_COLORS.map((col) => {
            const active = colorFilter === col;
            const style = COLOR_STYLES[col];
            return (
              <button
                key={col}
                type="button"
                onClick={() => setColorFilter(active ? 'ALL' : col)}
                className={cn(
                  'h-7 px-2.5 rounded-lg border text-[10px] font-black flex items-center gap-1.5 transition-all',
                  active
                    ? `${style.pill} ring-2 ${style.ring}`
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                )}
              >
                <span className={cn('h-2.5 w-2.5 rounded-full', style.dot)} />
                {style.label}
              </button>
            );
          })}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="ml-auto px-3 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[10px] font-black uppercase flex items-center gap-1"
            >
              <X className="h-3 w-3" /> Clear
            </button>
          )}
        </div>

        {/* Saved Custom Label Pills */}
        {labelSummary.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 mr-1">
              Labels:
            </span>
            {labelSummary.slice(0, 18).map((item) => {
              const style = COLOR_STYLES[item.color];
              const isSelected = labelFilter.toLowerCase() === item.name.toLowerCase();
              return (
                <button
                  key={`${item.name}-${item.color}`}
                  type="button"
                  onClick={() => setLabelFilter(isSelected ? 'ALL' : item.name)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg border text-[10px] font-black flex items-center gap-1 transition-all',
                    style.pill,
                    isSelected && `ring-2 ${style.ring}`
                  )}
                >
                  <span className={cn('h-2 w-2 rounded-full', style.dot)} />
                  {item.name} ({item.count})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* CONTACTS LIST */}
      <div className="box-3d-global rounded-[28px] overflow-hidden">
        {loading ? (
          <div className="p-14 flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
            <p className="text-xs font-black uppercase text-slate-500">Loading phonebook contacts...</p>
          </div>
        ) : pagedContacts.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Phone className="h-10 w-10 text-slate-400 mx-auto" />
            <p className="text-base font-black uppercase text-slate-900 dark:text-white">
              {contacts.length === 0 ? 'Phonebook abhi khali hai' : 'Is filter mein koi contact nahi mila'}
            </p>
            <p className="text-xs font-bold text-slate-500 max-w-md mx-auto">
              {contacts.length === 0
                ? 'Customer ka naam, phone number, color label, category aur saal daal kar yahan 1,000+ numbers save karein.'
                : 'Search ya color/year filter hata kar dobara dekhein.'}
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              <Button onClick={openAddModal} className="btn-3d-emerald rounded-xl text-white font-black uppercase text-xs border-0 gap-1.5">
                <Plus className="h-4 w-4" /> Add First Contact
              </Button>
              {hasActiveFilters && (
                <Button variant="outline" onClick={clearFilters} className="rounded-xl border-2 font-black uppercase text-xs">
                  Reset Filters
                </Button>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-900 border-b-2 border-slate-200 dark:border-slate-800 text-[10px] font-black uppercase text-slate-600 dark:text-slate-300">
                    <th className="p-3.5">#</th>
                    <th className="p-3.5">Customer Name</th>
                    <th className="p-3.5">Phone Number</th>
                    <th className="p-3.5">Color Label</th>
                    <th className="p-3.5">Category &amp; Year</th>
                    <th className="p-3.5">Note</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pagedContacts.map((c, idx) => {
                    const style = COLOR_STYLES[c.labelColor];
                    const serial = (page - 1) * PAGE_SIZE + idx + 1;
                    const waUrl = getWhatsAppUrl(c.altPhone || c.phone);
                    return (
                      <tr
                        key={c.id}
                        className={cn(
                          'border-l-4 hover:bg-slate-50/80 dark:hover:bg-slate-900/50 transition-colors',
                          style.borderLeft
                        )}
                      >
                        <td className="p-3.5 text-xs font-black text-slate-400 tabular-nums w-12">
                          {serial}
                        </td>
                        <td className="p-3.5 min-w-[180px]">
                          <p className="text-sm font-black text-slate-950 dark:text-white leading-tight">
                            {c.name}
                          </p>
                          {(c.businessName || c.city) && (
                            <p className="text-[11px] font-bold text-slate-500 mt-0.5">
                              {[c.businessName, c.city].filter(Boolean).join(' • ')}
                            </p>
                          )}
                          {mode === 'admin' && c.ownerName && c.ownerUid !== user?.uid && (
                            <p className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">
                              By: {c.ownerName}
                            </p>
                          )}
                        </td>
                        <td className="p-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-black text-slate-900 dark:text-white tabular-nums">
                              {c.phone}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy(c.phone)}
                              className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500"
                              title="Copy phone"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          {c.altPhone && (
                            <p className="text-[11px] font-bold text-slate-500 tabular-nums mt-0.5">
                              Alt: {c.altPhone}
                            </p>
                          )}
                        </td>
                        <td className="p-3.5 whitespace-nowrap">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-black',
                              style.pill
                            )}
                          >
                            <span className={cn('h-2 w-2 rounded-full', style.dot)} />
                            {c.labelName}
                          </span>
                        </td>
                        <td className="p-3.5 whitespace-nowrap">
                          <p className="text-xs font-black text-slate-800 dark:text-slate-100 flex items-center gap-1">
                            <FolderOpen className="h-3.5 w-3.5 text-slate-400" /> {c.category}
                          </p>
                          <p className="text-[10px] font-black text-indigo-600 dark:text-indigo-400 mt-0.5 tabular-nums">
                            Year: {c.year}
                          </p>
                        </td>
                        <td className="p-3.5 max-w-[220px]">
                          <p className="text-xs font-medium text-slate-600 dark:text-slate-300 line-clamp-2">
                            {c.note || '—'}
                          </p>
                        </td>
                        <td className="p-3.5">
                          <div className="flex items-center justify-end gap-1">
                            <a
                              href={`tel:${normalizePhoneDigits(c.phone)}`}
                              className="h-8 w-8 rounded-lg bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-200 flex items-center justify-center hover:scale-105 transition"
                              title="Call"
                            >
                              <Phone className="h-3.5 w-3.5" />
                            </a>
                            {waUrl && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="h-8 w-8 rounded-lg bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-200 flex items-center justify-center hover:scale-105 transition"
                                title="WhatsApp"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(c)}
                              className="h-8 w-8 rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 flex items-center justify-center hover:scale-105 transition"
                              title="Edit"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === c.id}
                              onClick={() => void handleDelete(c)}
                              className="h-8 w-8 rounded-lg bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-200 flex items-center justify-center hover:scale-105 transition disabled:opacity-50"
                              title="Delete"
                            >
                              {deletingId === c.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                Page {page} of {totalPages} • Showing {(page - 1) * PAGE_SIZE + 1}–
                {Math.min(page * PAGE_SIZE, filteredContacts.length)} of {filteredContacts.length}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-9 px-3 rounded-xl border-2 text-xs font-black gap-1"
                >
                  <ChevronLeft className="h-4 w-4" /> Prev
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-9 px-3 rounded-xl border-2 text-xs font-black gap-1"
                >
                  Next <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* ADD / EDIT CONTACT MODAL */}
      <Dialog open={modalOpen} onOpenChange={(o) => { setModalOpen(o); if (!o) setDuplicateWarning(null); }}>
        <DialogContent className="max-w-xl rounded-[28px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-black uppercase">
              {editing ? 'Edit Phone Contact' : 'Add Phone to Diary'}
            </DialogTitle>
            <DialogDescription className="text-xs font-bold">
              Customer naam, phone, custom color label, category aur year set karein.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            {duplicateWarning && (
              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border-2 border-amber-300 dark:border-amber-700 space-y-2">
                <p className="text-xs font-black text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  Yeh phone number pehle se save hai: {duplicateWarning.name} ({duplicateWarning.year})
                </p>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setDuplicateWarning(null)}
                    className="rounded-lg text-xs font-black"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void handleSave(true)}
                    className="rounded-lg bg-amber-600 text-white text-xs font-black"
                  >
                    Save Anyway
                  </Button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase">Customer Name *</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Ramesh Kumar"
                  className="h-11 rounded-xl border-2"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase">Phone Number *</Label>
                <Input
                  value={form.phone}
                  onChange={(e) => {
                    setDuplicateWarning(null);
                    setForm((f) => ({ ...f, phone: e.target.value }));
                  }}
                  placeholder="e.g. 9876543210"
                  className="h-11 rounded-xl border-2"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase">Alt / WhatsApp</Label>
                <Input
                  value={form.altPhone}
                  onChange={(e) => setForm((f) => ({ ...f, altPhone: e.target.value }))}
                  placeholder="Optional"
                  className="h-10 rounded-xl border-2"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase">Shop / Business</Label>
                <Input
                  value={form.businessName}
                  onChange={(e) => setForm((f) => ({ ...f, businessName: e.target.value }))}
                  placeholder="Optional"
                  className="h-10 rounded-xl border-2"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase">City / Area</Label>
                <Input
                  value={form.city}
                  onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                  placeholder="Optional"
                  className="h-10 rounded-xl border-2"
                />
              </div>
            </div>

            {/* Category & Year */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase">Category</Label>
                <select
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                  className="w-full h-11 rounded-xl border-2 border-slate-200 dark:border-slate-700 px-3 text-xs font-black bg-white dark:bg-[#0b1324]"
                >
                  {PRESET_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                  <option value="__CUSTOM__">+ Custom Category...</option>
                </select>
                {form.category === '__CUSTOM__' && (
                  <Input
                    value={form.customCategory}
                    onChange={(e) => setForm((f) => ({ ...f, customCategory: e.target.value }))}
                    placeholder="Type custom category name"
                    className="h-10 rounded-xl border-2 mt-1.5"
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase">Year (3-Year Diary)</Label>
                <div className="flex items-center gap-1.5">
                  {defaultThreeYears.map((yr) => (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, year: yr }))}
                      className={cn(
                        'flex-1 h-11 rounded-xl border-2 text-xs font-black tabular-nums transition-all',
                        form.year === yr
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                      )}
                    >
                      {yr}
                    </button>
                  ))}
                </div>
                <Input
                  type="number"
                  min={2000}
                  max={2100}
                  value={form.year}
                  onChange={(e) => setForm((f) => ({ ...f, year: Number(e.target.value) || currentYear }))}
                  className="h-9 rounded-xl border-2 text-xs mt-1 tabular-nums"
                  placeholder="Or type any year"
                />
              </div>
            </div>

            {/* Custom Color Label Picker */}
            <div className="space-y-2 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs font-black uppercase">Color Label (Koi bhi label dein)</Label>
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg border text-[11px] font-black',
                    COLOR_STYLES[form.labelColor].pill
                  )}
                >
                  <span className={cn('h-2 w-2 rounded-full', COLOR_STYLES[form.labelColor].dot)} />
                  {form.labelName || 'Label'}
                </span>
              </div>

              <Input
                value={form.labelName}
                onChange={(e) => setForm((f) => ({ ...f, labelName: e.target.value }))}
                placeholder="Type any label name (e.g. VIP, Payment Due, Good Party)"
                className="h-10 rounded-xl border-2 bg-white dark:bg-[#0b1324]"
              />

              <div className="flex flex-wrap gap-1.5">
                {ALL_COLORS.map((col) => {
                  const active = form.labelColor === col;
                  const s = COLOR_STYLES[col];
                  return (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, labelColor: col }))}
                      className={cn(
                        'h-8 w-8 rounded-full flex items-center justify-center transition-transform border-2 border-white dark:border-slate-950 shadow',
                        s.dot,
                        active && 'scale-110 ring-2 ring-offset-2 ring-slate-900 dark:ring-white'
                      )}
                      title={s.label}
                    >
                      {active && <Check className="h-4 w-4 text-white" />}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {PRESET_LABELS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() =>
                      setForm((f) => ({ ...f, labelName: preset.name, labelColor: preset.color }))
                    }
                    className={cn(
                      'px-2 py-0.5 rounded-md border text-[10px] font-black',
                      COLOR_STYLES[preset.color].pill
                    )}
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase">Note / Reminder</Label>
              <Textarea
                rows={2}
                value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                placeholder="Customer ke baare mein koi bhi zaroori baat likhein..."
                className="rounded-xl border-2"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border-2 font-black uppercase text-xs"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={saving}
                onClick={() => void handleSave(false)}
                className="btn-3d-emerald rounded-xl text-white font-black uppercase text-xs border-0 px-6 gap-2"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {editing ? 'Update Contact' : 'Save Contact'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* BULK IMPORT / PASTE MODAL */}
      <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
        <DialogContent className="max-w-xl rounded-[28px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-black uppercase">
              Bulk Import (1,000+ Numbers Ek Saath)
            </DialogTitle>
            <DialogDescription className="text-xs font-bold">
              Excel / CSV file upload karein ya neeche har line mein paste karein: <code className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">Naam, Phone, Label, Category, Year</code>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase">Default Year</Label>
                <Input
                  type="number"
                  value={bulkDefaultYear}
                  onChange={(e) => setBulkDefaultYear(Number(e.target.value) || currentYear)}
                  className="h-9 rounded-xl border-2 text-xs tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase">Default Category</Label>
                <Input
                  value={bulkDefaultCategory}
                  onChange={(e) => setBulkDefaultCategory(e.target.value)}
                  className="h-9 rounded-xl border-2 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase">Default Label</Label>
                <Input
                  value={bulkDefaultLabel}
                  onChange={(e) => setBulkDefaultLabel(e.target.value)}
                  className="h-9 rounded-xl border-2 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase">Label Color</Label>
                <select
                  value={bulkDefaultColor}
                  onChange={(e) => setBulkDefaultColor(e.target.value as LabelColorKey)}
                  className="w-full h-9 rounded-xl border-2 border-slate-200 dark:border-slate-700 px-2 text-xs font-black bg-white dark:bg-[#0b1324]"
                >
                  {ALL_COLORS.map((col) => (
                    <option key={col} value={col}>{COLOR_STYLES[col].label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="p-4 rounded-2xl border-2 border-dashed border-indigo-300 dark:border-indigo-700 bg-indigo-50/50 dark:bg-indigo-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-black uppercase text-indigo-900 dark:text-indigo-200">
                  Upload Excel / CSV File
                </p>
                <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Columns: Name, Phone, Category, Label, Color, Year, Note
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => void handleExcelFileImport(e)}
                className="hidden"
              />
              <Button
                type="button"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                className="btn-3d-primary rounded-xl text-white font-black uppercase text-xs border-0 gap-1.5 shrink-0"
              >
                <Upload className="h-4 w-4" /> Choose File
              </Button>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase">Ya yahan directly paste karein</Label>
              <Textarea
                rows={7}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={'Ramesh Kumar, 9876543210, VIP, Retail Shop, 2026, Regular order\nSuresh Patel, 9811223344, Follow Up, Wholesale, 2025\nAnita Sharma, 9123456789'}
                className="rounded-xl border-2 font-mono text-xs"
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setBulkOpen(false)}
                className="rounded-xl border-2 font-black uppercase text-xs"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={importing || !bulkText.trim()}
                onClick={() => void handleBulkPasteImport()}
                className="btn-3d-emerald rounded-xl text-white font-black uppercase text-xs border-0 px-6 gap-2"
              >
                {importing && <Loader2 className="h-4 w-4 animate-spin" />}
                Import Pasted List
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
