'use client';

import { useState, useMemo, useRef } from 'react';
import Link from 'next/link';
import { collection, limit, query, where } from 'firebase/firestore';
import { useCollection, useFirestore, useUser } from '@/firebase';
import { useVendorAuth } from '@/hooks/useVendorAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Users,
  UserPlus,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  XCircle,
  CalendarClock,
  ShieldCheck,
  Mic,
  Search,
  Phone,
  MessageCircle,
  Edit3,
  Eye,
  BookOpen,
  Clock,
  Building2,
  MapPin,
  Loader2,
  BellRing,
  Filter,
} from 'lucide-react';
import { ClientStatusBadge, VerificationBadge } from '@/components/notebook/StatusBadge';
import { ClientFormModal } from '@/components/notebook/ClientFormModal';
import { VoiceNoteRecorder } from '@/components/notebook/VoiceNoteRecorder';
import { FollowUpPanel } from '@/components/notebook/FollowUpPanel';
import { PhonebookNotebook } from '@/components/notebook/PhonebookNotebook';
import {
  ALL_CLIENT_STATUSES,
  CLIENT_STATUS_CONFIG,
  formatShortDate,
  getTodayIsoDate,
} from '@/components/notebook/notebook-constants';
import { updateNotebookClientStatus } from '@/lib/notebook-service';
import type { NotebookClient, NotebookClientStatus, NotebookFollowUp } from '@/types/notebook';
import { useToast } from '@/hooks/use-toast';

type QuickFilterMode =
  | 'ALL'
  | NotebookClientStatus
  | 'FOLLOW_UP_PENDING'
  | 'VERIFIED'
  | 'PENDING_VERIFICATION';

export default function BusinessNotebookPage() {
  const { user } = useUser();
  const db = useFirestore();
  const { currentUser } = useVendorAuth();
  const { toast } = useToast();
  const listSectionRef = useRef<HTMLDivElement>(null);

  const [activeTab, setActiveTab] = useState<'clients' | 'phonebook' | 'voice' | 'followups'>('clients');
  const [statusFilter, setStatusFilter] = useState<QuickFilterMode>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<NotebookClient | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);

  const today = getTodayIsoDate();

  // Strict vendor-isolated live Firestore queries (ownerUid == user.uid)
  const clientsQuery = useMemo(
    () =>
      db && user
        ? query(
            collection(db, 'notebook_clients'),
            where('ownerUid', '==', user.uid),
            limit(300)
          )
        : null,
    [db, user]
  );
  const { data: rawClients, loading: clientsLoading } = useCollection<NotebookClient>(clientsQuery);

  const followUpsQuery = useMemo(
    () =>
      db && user
        ? query(
            collection(db, 'notebook_followups'),
            where('ownerUid', '==', user.uid),
            limit(300)
          )
        : null,
    [db, user]
  );
  const { data: rawFollowUps } = useCollection<NotebookFollowUp>(followUpsQuery);

  const clients = useMemo(() => {
    const arr = [...(rawClients || [])];
    arr.sort((a, b) => {
      const ta = a.updatedAt?.seconds || a.createdAt?.seconds || 0;
      const tb = b.updatedAt?.seconds || b.createdAt?.seconds || 0;
      return tb - ta;
    });
    return arr;
  }, [rawClients]);

  const followUps = useMemo(() => rawFollowUps || [], [rawFollowUps]);

  const pendingFollowUpClientIds = useMemo(() => {
    const set = new Set<string>();
    for (const f of followUps) {
      if (f.status === 'PENDING') set.add(f.clientId);
    }
    return set;
  }, [followUps]);

  const todayFollowUpsCount = useMemo(
    () => followUps.filter((f) => f.status === 'PENDING' && f.dueDate === today).length,
    [followUps, today]
  );

  const overdueFollowUpsCount = useMemo(
    () => followUps.filter((f) => f.status === 'PENDING' && f.dueDate < today).length,
    [followUps, today]
  );

  // Live Dashboard 3D KPI Statistics
  const stats = useMemo(() => {
    let newCount = 0;
    let interestedCount = 0;
    let processingCount = 0;
    let activeCount = 0;
    let notInterestedCount = 0;
    let followUpPendingCount = 0;
    let verifiedCount = 0;
    let pendingVerificationCount = 0;

    for (const c of clients) {
      if (c.status === 'NEW') newCount++;
      if (c.status === 'INTERESTED') interestedCount++;
      if (c.status === 'PROCESSING') processingCount++;
      if (c.status === 'ACTIVE') activeCount++;
      if (c.status === 'NOT_INTERESTED') notInterestedCount++;
      if (c.status === 'FOLLOW_UP' || pendingFollowUpClientIds.has(c.id)) {
        followUpPendingCount++;
      }
      if (c.clientVerificationStatus === 'VERIFIED' && c.notebookVerificationStatus === 'VERIFIED') {
        verifiedCount++;
      } else if (
        c.clientVerificationStatus === 'PENDING' ||
        c.notebookVerificationStatus === 'PENDING' ||
        c.clientVerificationStatus === 'CORRECTION_REQUIRED' ||
        c.notebookVerificationStatus === 'CORRECTION_REQUIRED'
      ) {
        pendingVerificationCount++;
      }
    }

    return {
      total: clients.length,
      newCount,
      interestedCount,
      processingCount,
      activeCount,
      notInterestedCount,
      followUpPendingCount,
      verifiedCount,
      pendingVerificationCount,
    };
  }, [clients, pendingFollowUpClientIds]);

  // Filtered clients list
  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clients.filter((c) => {
      if (statusFilter === 'FOLLOW_UP_PENDING') {
        if (c.status !== 'FOLLOW_UP' && !pendingFollowUpClientIds.has(c.id)) return false;
      } else if (statusFilter === 'VERIFIED') {
        if (!(c.clientVerificationStatus === 'VERIFIED' && c.notebookVerificationStatus === 'VERIFIED')) {
          return false;
        }
      } else if (statusFilter === 'PENDING_VERIFICATION') {
        if (c.clientVerificationStatus === 'VERIFIED' && c.notebookVerificationStatus === 'VERIFIED') {
          return false;
        }
      } else if (statusFilter !== 'ALL') {
        if (c.status !== statusFilter) return false;
      }

      if (!q) return true;
      return (
        (c.fullName || '').toLowerCase().includes(q) ||
        (c.businessName || '').toLowerCase().includes(q) ||
        (c.mobile || '').toLowerCase().includes(q) ||
        (c.city || '').toLowerCase().includes(q) ||
        (c.businessCategory || '').toLowerCase().includes(q)
      );
    });
  }, [clients, statusFilter, searchQuery, pendingFollowUpClientIds]);

  const handleStatCardClick = (filterKey: QuickFilterMode) => {
    setStatusFilter(filterKey);
    setActiveTab('clients');
    setTimeout(() => {
      listSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleQuickStatusChange = async (client: NotebookClient, nextStatus: NotebookClientStatus) => {
    if (client.status === nextStatus) return;
    setUpdatingStatusId(client.id);
    try {
      await updateNotebookClientStatus({
        client,
        newStatus: nextStatus,
        actorName: currentUser?.ownerName || user?.displayName || 'Agent',
      });
      toast({
        title: 'Status Updated',
        description: `${client.fullName} → ${CLIENT_STATUS_CONFIG[nextStatus].label}`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Status Update Failed',
        description: err?.message,
      });
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const vendorProfile = {
    name: currentUser?.ownerName || user?.displayName || 'Verified Agent',
    email: currentUser?.email || user?.email || '',
    referralId: currentUser?.referralId || '',
  };

  const statCards: {
    key: QuickFilterMode;
    label: string;
    value: number;
    icon: React.ComponentType<{ className?: string }>;
    cardClass: string;
    iconBg: string;
    textColor: string;
  }[] = [
    {
      key: 'ALL',
      label: 'Total Clients',
      value: stats.total,
      icon: Users,
      cardClass: 'box-3d-blue',
      iconBg: 'bg-gradient-to-br from-blue-500 to-indigo-700 shadow-[0_4px_0_0_#1e3a8a]',
      textColor: 'text-blue-950 dark:text-blue-100',
    },
    {
      key: 'NEW',
      label: 'New Clients',
      value: stats.newCount,
      icon: UserPlus,
      cardClass: 'box-3d-global',
      iconBg: 'bg-gradient-to-br from-sky-500 to-cyan-700 shadow-[0_4px_0_0_#0e7490]',
      textColor: 'text-slate-950 dark:text-white',
    },
    {
      key: 'INTERESTED',
      label: 'Interested Clients',
      value: stats.interestedCount,
      icon: Sparkles,
      cardClass: 'box-3d-violet',
      iconBg: 'bg-gradient-to-br from-violet-500 to-purple-700 shadow-[0_4px_0_0_#4c1d95]',
      textColor: 'text-violet-950 dark:text-violet-100',
    },
    {
      key: 'PROCESSING',
      label: 'Processing Clients',
      value: stats.processingCount,
      icon: RefreshCw,
      cardClass: 'box-3d-amber',
      iconBg: 'bg-gradient-to-br from-amber-500 to-orange-600 shadow-[0_4px_0_0_#9a3412]',
      textColor: 'text-amber-950 dark:text-amber-100',
    },
    {
      key: 'ACTIVE',
      label: 'Active Clients',
      value: stats.activeCount,
      icon: CheckCircle2,
      cardClass: 'box-3d-emerald',
      iconBg: 'bg-gradient-to-br from-emerald-500 to-green-700 shadow-[0_4px_0_0_#064e3b]',
      textColor: 'text-emerald-950 dark:text-emerald-100',
    },
    {
      key: 'NOT_INTERESTED',
      label: 'Not Interested',
      value: stats.notInterestedCount,
      icon: XCircle,
      cardClass: 'box-3d-rose',
      iconBg: 'bg-gradient-to-br from-rose-500 to-red-700 shadow-[0_4px_0_0_#881337]',
      textColor: 'text-rose-950 dark:text-rose-100',
    },
    {
      key: 'FOLLOW_UP_PENDING',
      label: 'Follow-up Pending',
      value: stats.followUpPendingCount,
      icon: CalendarClock,
      cardClass: 'box-3d-violet',
      iconBg: 'bg-gradient-to-br from-fuchsia-500 to-purple-700 shadow-[0_4px_0_0_#581c87]',
      textColor: 'text-purple-950 dark:text-purple-100',
    },
    {
      key: 'VERIFIED',
      label: 'Verified Clients',
      value: stats.verifiedCount,
      icon: ShieldCheck,
      cardClass: 'box-3d-emerald',
      iconBg: 'bg-gradient-to-br from-teal-500 to-emerald-700 shadow-[0_4px_0_0_#115e59]',
      textColor: 'text-emerald-950 dark:text-emerald-100',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-16">
      {/* PREMIUM 3D HEADER BANNER */}
      <div className="rounded-[32px] p-6 sm:p-8 bg-gradient-to-r from-[#1e3a8a] via-[#4f46e5] to-[#0284c7] text-white shadow-[0_8px_0_0_#1e1b4b,0_20px_40px_-10px_rgba(37,99,235,0.45)] border-2 border-blue-400/40">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-xl bg-white/15 border border-white/25 text-[11px] font-black uppercase tracking-widest">
              <BookOpen className="h-3.5 w-3.5" /> Dukaango Business Notebook CRM
            </div>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight uppercase">
              Smart Client Notebook &amp; Voice CRM
            </h1>
            <p className="text-blue-100 font-bold text-xs sm:text-sm max-w-2xl">
              अपने हर क्लाइंट की पूरी जानकारी, हिंदी/अंग्रेज़ी वॉइस नोट्स, फॉलो-अप रिमाइंडर और वेरिफिकेशन स्टेटस एक ही 3D डैशबोर्ड में सुरक्षित रखें।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Button
              type="button"
              onClick={() => {
                setEditingClient(null);
                setFormOpen(true);
              }}
              className="btn-3d-emerald h-12 px-6 rounded-2xl text-white font-black uppercase text-xs border-0 gap-2"
            >
              <UserPlus className="h-4 w-4" /> Add New Client
            </Button>
            <Button
              type="button"
              onClick={() => setActiveTab('phonebook')}
              className="btn-3d-primary h-12 px-5 rounded-2xl text-white font-black uppercase text-xs border-0 gap-2"
            >
              <Phone className="h-4 w-4" /> Phonebook (1,000+)
            </Button>
            <Button
              type="button"
              onClick={() => setActiveTab('voice')}
              className="btn-3d-crimson h-12 px-5 rounded-2xl text-white font-black uppercase text-xs border-0 gap-2"
            >
              <Mic className="h-4 w-4" /> Voice Notebook
            </Button>
          </div>
        </div>
      </div>

      {/* LIVE OVERDUE / TODAY REMINDER ALERT STRIP */}
      {(todayFollowUpsCount > 0 || overdueFollowUpsCount > 0) && (
        <div className="box-3d-amber rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-amber-600 text-white flex items-center justify-center shrink-0 shadow">
              <BellRing className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-black uppercase text-amber-950 dark:text-amber-100">
                Follow-up Reminder Alert
              </p>
              <p className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                {todayFollowUpsCount} due today · {overdueFollowUpsCount} overdue follow-ups pending
              </p>
            </div>
          </div>
          <Button
            type="button"
            onClick={() => setActiveTab('followups')}
            className="btn-3d-primary h-10 px-5 rounded-xl text-white font-black uppercase text-xs border-0"
          >
            Open Follow-ups
          </Button>
        </div>
      )}

      {/* 8 COLORFUL 3D STATISTIC CARDS (CLICK TO FILTER) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-5">
        {statCards.map((card) => {
          const Icon = card.icon;
          const isSelected = activeTab === 'clients' && statusFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => handleStatCardClick(card.key)}
              className={`${card.cardClass} rounded-[26px] p-4 sm:p-5 text-left flex flex-col justify-between gap-4 cursor-pointer ${
                isSelected ? 'ring-4 ring-indigo-500 scale-[1.02]' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className={`h-12 w-12 rounded-2xl flex items-center justify-center text-white shrink-0 ${card.iconBg}`}>
                  <Icon className="h-6 w-6" />
                </div>
                <span className="text-[10px] font-black uppercase tracking-wider opacity-70">
                  View →
                </span>
              </div>
              <div>
                <p className={`text-3xl sm:text-4xl font-black tabular-nums leading-none ${card.textColor}`}>
                  {card.value}
                </p>
                <p className={`text-xs font-black uppercase tracking-wide mt-2 ${card.textColor}`}>
                  {card.label}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* 5 QUICK ACTION 3D BUTTONS */}
      <div className="box-3d-global rounded-[26px] p-4 sm:p-5">
        <p className="text-[11px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 mb-3">
          Quick Actions
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => {
              setEditingClient(null);
              setFormOpen(true);
            }}
            className="btn-3d-emerald rounded-2xl px-4 py-3.5 text-white font-black uppercase text-xs flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <UserPlus className="h-4 w-4 shrink-0" />
            <span className="truncate">Add New Client</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('voice')}
            className={`rounded-2xl px-4 py-3.5 font-black uppercase text-xs flex items-center justify-center gap-2 whitespace-nowrap ${
              activeTab === 'voice'
                ? 'btn-3d-crimson text-white ring-2 ring-rose-300'
                : 'sidebar-3d-box text-slate-900 dark:text-white'
            }`}
          >
            <Mic className="h-4 w-4 shrink-0" />
            <span className="truncate">Voice Notebook</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter('ALL');
              setActiveTab('clients');
            }}
            className={`rounded-2xl px-4 py-3.5 font-black uppercase text-xs flex items-center justify-center gap-2 whitespace-nowrap ${
              activeTab === 'clients' && statusFilter === 'ALL'
                ? 'btn-3d-primary text-white'
                : 'sidebar-3d-box text-slate-900 dark:text-white'
            }`}
          >
            <Users className="h-4 w-4 shrink-0" />
            <span className="truncate">View All ({stats.total})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('followups')}
            className={`rounded-2xl px-4 py-3.5 font-black uppercase text-xs flex items-center justify-center gap-2 whitespace-nowrap ${
              activeTab === 'followups'
                ? 'sidebar-3d-box-active text-white'
                : 'sidebar-3d-box text-slate-900 dark:text-white'
            }`}
          >
            <CalendarClock className="h-4 w-4 shrink-0" />
            <span className="truncate">Today&apos;s Follow-ups ({todayFollowUpsCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('phonebook')}
            className={`rounded-2xl px-4 py-3.5 font-black uppercase text-xs flex items-center justify-center gap-2 whitespace-nowrap col-span-2 sm:col-span-1 ${
              activeTab === 'phonebook'
                ? 'btn-3d-emerald text-white ring-2 ring-emerald-300'
                : 'sidebar-3d-box text-slate-900 dark:text-white'
            }`}
          >
            <Phone className="h-4 w-4 shrink-0" />
            <span className="truncate">Phonebook (1,000+)</span>
          </button>
        </div>
      </div>

      {/* MAIN WORKSPACE CONTENT */}
      <div ref={listSectionRef} className="space-y-5">
        {activeTab === 'phonebook' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black uppercase text-slate-950 dark:text-white flex items-center gap-2">
                <Phone className="h-5 w-5 text-emerald-600" /> Customer Phonebook Notebook
              </h2>
              <Button
                type="button"
                variant="outline"
                onClick={() => setActiveTab('clients')}
                className="rounded-xl font-black uppercase text-xs border-2"
              >
                Back to Client List
              </Button>
            </div>
            <PhonebookNotebook mode="owner" ownerName={vendorProfile.name} />
          </div>
        )}

        {activeTab === 'voice' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black uppercase text-slate-950 dark:text-white flex items-center gap-2">
                <Mic className="h-5 w-5 text-indigo-600" /> Hindi &amp; English Voice Notebook
              </h2>
              <Button
                type="button"
                variant="outline"
                onClick={() => setActiveTab('clients')}
                className="rounded-xl font-black uppercase text-xs border-2"
              >
                Back to Client List
              </Button>
            </div>
            <VoiceNoteRecorder
              clients={clients}
              actorName={vendorProfile.name}
            />
          </div>
        )}

        {activeTab === 'followups' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black uppercase text-slate-950 dark:text-white flex items-center gap-2">
                <CalendarClock className="h-5 w-5 text-purple-600" /> Follow-up Management
              </h2>
              <Button
                type="button"
                variant="outline"
                onClick={() => setActiveTab('clients')}
                className="rounded-xl font-black uppercase text-xs border-2"
              >
                Back to Client List
              </Button>
            </div>
            <FollowUpPanel
              followUps={followUps}
              clients={clients}
              actorName={vendorProfile.name}
            />
          </div>
        )}

        {activeTab === 'clients' && (
          <div className="space-y-4">
            {/* Search & Filter Toolbar */}
            <div className="box-3d-global rounded-[26px] p-4 sm:p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search className="h-4 w-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search client name, business, mobile, city..."
                    className="h-12 pl-11 rounded-2xl border-2"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Filter className="h-4 w-4 text-slate-500 hidden sm:block" />
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as QuickFilterMode)}
                    className="h-12 rounded-2xl border-2 border-slate-200 dark:border-slate-700 px-3.5 text-xs font-black uppercase bg-white dark:bg-[#0b1324]"
                  >
                    <option value="ALL">All Clients ({stats.total})</option>
                    {ALL_CLIENT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {CLIENT_STATUS_CONFIG[st].label}
                      </option>
                    ))}
                    <option value="FOLLOW_UP_PENDING">Follow-up Pending ({stats.followUpPendingCount})</option>
                    <option value="VERIFIED">Verified Clients ({stats.verifiedCount})</option>
                    <option value="PENDING_VERIFICATION">Pending Verification ({stats.pendingVerificationCount})</option>
                  </select>
                </div>
              </div>

              {/* Active Filter Indicator */}
              {statusFilter !== 'ALL' && (
                <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-xs font-black text-indigo-900 dark:text-indigo-200">
                  <span>
                    Showing filter: <strong className="uppercase">{statusFilter.replace(/_/g, ' ')}</strong> ({filteredClients.length} records)
                  </span>
                  <button
                    type="button"
                    onClick={() => setStatusFilter('ALL')}
                    className="underline hover:text-indigo-600"
                  >
                    Reset Filter
                  </button>
                </div>
              )}
            </div>

            {/* Client Records Grid */}
            {clientsLoading ? (
              <div className="box-3d-global rounded-3xl p-12 flex flex-col items-center justify-center gap-3">
                <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
                <p className="text-xs font-black uppercase text-slate-500">Loading your Business Notebook...</p>
              </div>
            ) : filteredClients.length === 0 ? (
              <div className="box-3d-global rounded-3xl p-12 text-center space-y-4">
                <BookOpen className="h-12 w-12 text-indigo-500 mx-auto" />
                <div className="space-y-1">
                  <p className="text-lg font-black uppercase text-slate-900 dark:text-white">
                    {clients.length === 0 ? 'Your Business Notebook is Empty' : 'No Matching Clients Found'}
                  </p>
                  <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
                    {clients.length === 0
                      ? 'Add your first client with complete business details, voice notes, and follow-up reminders.'
                      : 'Try clearing your search or switching the status filter.'}
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={() => {
                    setEditingClient(null);
                    setFormOpen(true);
                  }}
                  className="btn-3d-emerald h-12 px-7 rounded-2xl text-white font-black uppercase text-xs border-0 gap-2"
                >
                  <UserPlus className="h-4 w-4" /> Add First Client
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {filteredClients.map((client) => {
                  const waDigits = (client.whatsapp || client.mobile || '').replace(/\D/g, '');
                  return (
                    <div
                      key={client.id}
                      className="box-3d-global rounded-[26px] p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <Link
                              href={`/candidate/notebook/${client.id}`}
                              className="text-lg font-black text-slate-950 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors block truncate"
                            >
                              {client.fullName}
                            </Link>
                            <p className="text-xs font-extrabold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5 mt-0.5 truncate">
                              <Building2 className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">{client.businessName}</span>
                              {client.businessCategory ? ` · ${client.businessCategory}` : ''}
                            </p>
                          </div>
                          <ClientStatusBadge status={client.status} />
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-200">
                          <a href={`tel:${client.mobile}`} className="inline-flex items-center gap-1 hover:text-indigo-600">
                            <Phone className="h-3.5 w-3.5 text-emerald-600" /> {client.mobile}
                          </a>
                          {(client.city || client.state) && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 text-rose-500" />
                              {[client.city, client.state].filter(Boolean).join(', ')}
                            </span>
                          )}
                          {client.nextFollowUpDate && (
                            <span className="inline-flex items-center gap-1 text-purple-700 dark:text-purple-300">
                              <CalendarClock className="h-3.5 w-3.5" />
                              Next: {formatShortDate(client.nextFollowUpDate)}
                            </span>
                          )}
                        </div>

                        {client.discussedSummary && (
                          <p className="text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/70 p-3 rounded-xl border border-slate-200 dark:border-slate-700 line-clamp-2">
                            {client.discussedSummary}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          <VerificationBadge state={client.clientVerificationStatus || 'PENDING'} prefix="Client" />
                          <VerificationBadge state={client.notebookVerificationStatus || 'PENDING'} prefix="Notebook" />
                          {client.budget && (
                            <span className="text-[11px] font-black text-emerald-700 dark:text-emerald-300 ml-auto">
                              Budget: {client.budget}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Quick Inline Controls */}
                      <div className="pt-3 border-t-2 border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <select
                            aria-label="Update client status"
                            disabled={updatingStatusId === client.id}
                            value={client.status}
                            onChange={(e) =>
                              handleQuickStatusChange(client, e.target.value as NotebookClientStatus)
                            }
                            className="h-9 rounded-xl border-2 border-slate-200 dark:border-slate-700 px-2.5 text-[11px] font-black uppercase bg-white dark:bg-[#0b1324]"
                          >
                            {ALL_CLIENT_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {CLIENT_STATUS_CONFIG[st].label}
                              </option>
                            ))}
                          </select>

                          {waDigits.length >= 10 && (
                            <a
                              href={`https://wa.me/${waDigits.length === 10 ? '91' + waDigits : waDigits}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="h-9 w-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shadow-sm"
                              title="WhatsApp Client"
                            >
                              <MessageCircle className="h-4 w-4" />
                            </a>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setEditingClient(client);
                              setFormOpen(true);
                            }}
                            className="h-9 px-3 rounded-xl font-black uppercase text-[10px] border-2 gap-1"
                          >
                            <Edit3 className="h-3.5 w-3.5" /> Edit
                          </Button>
                          <Button
                            asChild
                            size="sm"
                            className="btn-3d-primary h-9 px-3.5 rounded-xl text-white font-black uppercase text-[10px] border-0 gap-1"
                          >
                            <Link href={`/candidate/notebook/${client.id}`}>
                              <Eye className="h-3.5 w-3.5" /> Full Profile
                            </Link>
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ADD / EDIT CLIENT MODAL */}
      <ClientFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        editingClient={editingClient}
        vendorProfile={vendorProfile}
      />
    </div>
  );
}
