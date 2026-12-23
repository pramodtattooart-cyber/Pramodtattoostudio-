'use client';

import { useState, useMemo } from 'react';
import { collection, limit, query, where } from 'firebase/firestore';
import { useCollection, useFirestore, useUser } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  BookCheck,
  Search,
  FileSpreadsheet,
  FileText,
  ShieldCheck,
  Clock,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Eye,
  Loader2,
  Users,
  Building2,
  Phone,
  History,
  Mic,
  Download,
} from 'lucide-react';
import { ClientStatusBadge, VerificationBadge } from '@/components/notebook/StatusBadge';
import { PhonebookNotebook } from '@/components/notebook/PhonebookNotebook';
import {
  ALL_CLIENT_STATUSES,
  CLIENT_STATUS_CONFIG,
  formatShortDate,
  formatTimestamp,
} from '@/components/notebook/notebook-constants';
import { submitAdminNotebookVerification } from '@/lib/notebook-service';
import type {
  NotebookActivityLog,
  NotebookClient,
  NotebookClientNote,
  NotebookDocument,
  NotebookVoiceNote,
  VerificationState,
} from '@/types/notebook';
import { useToast } from '@/hooks/use-toast';

export default function AdminNotebookManagementPage() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const [activeView, setActiveView] = useState<'crm' | 'phonebook'>('phonebook');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [verificationFilter, setVerificationFilter] = useState<string>('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Inspection & Verification Modal State
  const [selectedClient, setSelectedClient] = useState<NotebookClient | null>(null);
  const [clientVerifyInput, setClientVerifyInput] = useState<VerificationState>('PENDING');
  const [notebookVerifyInput, setNotebookVerifyInput] = useState<VerificationState>('PENDING');
  const [remarksInput, setRemarksInput] = useState('');
  const [savingVerification, setSavingVerification] = useState(false);
  const [exporting, setExporting] = useState<'excel' | 'pdf' | null>(null);

  // Admin-wide live query across all vendors
  const allClientsQuery = useMemo(
    () => (db ? query(collection(db, 'notebook_clients'), limit(500)) : null),
    [db]
  );
  const { data: rawClients, loading } = useCollection<NotebookClient>(allClientsQuery);

  // Selected client detail streams (only active while inspecting a client)
  const selectedNotesQuery = useMemo(
    () =>
      db && selectedClient
        ? query(
            collection(db, 'notebook_client_notes'),
            where('clientId', '==', selectedClient.id),
            limit(100)
          )
        : null,
    [db, selectedClient]
  );
  const { data: selectedNotes } = useCollection<NotebookClientNote>(selectedNotesQuery);

  const selectedVoicesQuery = useMemo(
    () =>
      db && selectedClient
        ? query(
            collection(db, 'notebook_voice_notes'),
            where('clientId', '==', selectedClient.id),
            limit(50)
          )
        : null,
    [db, selectedClient]
  );
  const { data: selectedVoices } = useCollection<NotebookVoiceNote>(selectedVoicesQuery);

  const selectedDocsQuery = useMemo(
    () =>
      db && selectedClient
        ? query(
            collection(db, 'notebook_documents'),
            where('clientId', '==', selectedClient.id),
            limit(50)
          )
        : null,
    [db, selectedClient]
  );
  const { data: selectedDocs } = useCollection<NotebookDocument>(selectedDocsQuery);

  const selectedActivityQuery = useMemo(
    () =>
      db && selectedClient
        ? query(
            collection(db, 'notebook_activity_logs'),
            where('clientId', '==', selectedClient.id),
            limit(150)
          )
        : null,
    [db, selectedClient]
  );
  const { data: selectedActivity } = useCollection<NotebookActivityLog>(selectedActivityQuery);

  const clients = useMemo(() => {
    const arr = [...(rawClients || [])];
    arr.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    return arr;
  }, [rawClients]);

  const kpis = useMemo(() => {
    let verifiedBoth = 0;
    let pendingVerify = 0;
    let correctionReq = 0;
    let activeClients = 0;
    for (const c of clients) {
      if (c.status === 'ACTIVE') activeClients++;
      if (c.clientVerificationStatus === 'VERIFIED' && c.notebookVerificationStatus === 'VERIFIED') {
        verifiedBoth++;
      } else if (
        c.clientVerificationStatus === 'CORRECTION_REQUIRED' ||
        c.notebookVerificationStatus === 'CORRECTION_REQUIRED'
      ) {
        correctionReq++;
      } else {
        pendingVerify++;
      }
    }
    return {
      total: clients.length,
      verifiedBoth,
      pendingVerify,
      correctionReq,
      activeClients,
    };
  }, [clients]);

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clients.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;

      if (verificationFilter === 'VERIFIED_BOTH') {
        if (!(c.clientVerificationStatus === 'VERIFIED' && c.notebookVerificationStatus === 'VERIFIED')) {
          return false;
        }
      } else if (verificationFilter === 'PENDING') {
        if (c.clientVerificationStatus !== 'PENDING' && c.notebookVerificationStatus !== 'PENDING') {
          return false;
        }
      } else if (verificationFilter === 'CORRECTION_REQUIRED') {
        if (
          c.clientVerificationStatus !== 'CORRECTION_REQUIRED' &&
          c.notebookVerificationStatus !== 'CORRECTION_REQUIRED'
        ) {
          return false;
        }
      } else if (verificationFilter === 'REJECTED') {
        if (c.clientVerificationStatus !== 'REJECTED' && c.notebookVerificationStatus !== 'REJECTED') {
          return false;
        }
      }

      if (fromDate || toDate) {
        const createdIso = c.createdAt?.toDate
          ? c.createdAt.toDate().toISOString().slice(0, 10)
          : c.meetingDate || '';
        if (fromDate && createdIso && createdIso < fromDate) return false;
        if (toDate && createdIso && createdIso > toDate) return false;
      }

      if (!q) return true;
      return (
        (c.fullName || '').toLowerCase().includes(q) ||
        (c.mobile || '').toLowerCase().includes(q) ||
        (c.businessName || '').toLowerCase().includes(q) ||
        (c.ownerName || '').toLowerCase().includes(q) ||
        (c.ownerEmail || '').toLowerCase().includes(q) ||
        (c.city || '').toLowerCase().includes(q)
      );
    });
  }, [clients, searchQuery, statusFilter, verificationFilter, fromDate, toDate]);

  const openInspector = (client: NotebookClient) => {
    setSelectedClient(client);
    setClientVerifyInput(client.clientVerificationStatus || 'PENDING');
    setNotebookVerifyInput(client.notebookVerificationStatus || 'PENDING');
    setRemarksInput(client.verificationRemarks || '');
  };

  const handleSaveVerification = async (
    overrideClient?: VerificationState,
    overrideNotebook?: VerificationState,
    target: 'client' | 'notebook' | 'both' = 'both'
  ) => {
    if (!selectedClient) return;
    const nextClientVer = overrideClient || clientVerifyInput;
    const nextNotebookVer = overrideNotebook || notebookVerifyInput;

    setSavingVerification(true);
    try {
      await submitAdminNotebookVerification({
        client: selectedClient,
        clientVerificationStatus: nextClientVer,
        notebookVerificationStatus: nextNotebookVer,
        verificationTarget: target,
        remarks: remarksInput,
        adminName: user?.displayName || user?.email || 'Admin',
      });
      setSelectedClient({
        ...selectedClient,
        clientVerificationStatus: nextClientVer,
        notebookVerificationStatus: nextNotebookVer,
        verificationRemarks: remarksInput,
      });
      setClientVerifyInput(nextClientVer);
      setNotebookVerifyInput(nextNotebookVer);
      toast({
        title: 'Verification Saved',
        description: `Client: ${nextClientVer} · Notebook: ${nextNotebookVer}`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Verification Update Failed',
        description: err?.message || 'Could not update verification status.',
      });
    } finally {
      setSavingVerification(false);
    }
  };

  // Real Excel (.xlsx) Export
  const handleExportExcel = async () => {
    if (filteredClients.length === 0) {
      toast({ variant: 'destructive', title: 'No records to export' });
      return;
    }
    setExporting('excel');
    try {
      const XLSX = await import('xlsx');
      const rows = filteredClients.map((c, idx) => ({
        '#': idx + 1,
        'Client Name': c.fullName,
        Mobile: c.mobile,
        WhatsApp: c.whatsapp || '',
        Email: c.email || '',
        'Business Name': c.businessName,
        Category: c.businessCategory,
        Type: c.businessType,
        Address: c.fullAddress || '',
        City: c.city || '',
        District: c.district || '',
        State: c.state || '',
        'PIN Code': c.pinCode || '',
        'Client Status': c.status,
        'Client Verification': c.clientVerificationStatus || 'PENDING',
        'Notebook Verification': c.notebookVerificationStatus || 'PENDING',
        'Vendor / Agent': c.ownerName,
        'Vendor Email': c.ownerEmail,
        'Meeting Date': c.meetingDate || '',
        'Next Follow-up': c.nextFollowUpDate || '',
        Budget: c.budget || '',
        'Admin Remarks': c.verificationRemarks || '',
      }));

      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Notebook_CRM_Report');
      XLSX.writeFile(wb, `Dukaango_Notebook_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
      toast({ title: 'Excel Report Downloaded', description: `Exported ${rows.length} client records.` });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Excel Export Failed', description: err?.message });
    } finally {
      setExporting(null);
    }
  };

  // Real PDF (.pdf) Export
  const handleExportPdf = async () => {
    if (filteredClients.length === 0) {
      toast({ variant: 'destructive', title: 'No records to export' });
      return;
    }
    setExporting('pdf');
    try {
      const { default: jsPDF } = await import('jspdf');
      const { default: autoTable } = await import('jspdf-autotable');

      const docPdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
      docPdf.setFontSize(16);
      docPdf.text('Dukaango Advanced Business Notebook — Admin CRM Report', 40, 42);
      docPdf.setFontSize(10);
      docPdf.text(
        `Generated: ${new Date().toLocaleString('en-IN')}  |  Total Records: ${filteredClients.length}`,
        40,
        60
      );

      autoTable(docPdf, {
        startY: 74,
        head: [
          [
            '#',
            'Client',
            'Mobile',
            'Business',
            'City/State',
            'Vendor',
            'Status',
            'Client Verify',
            'Notebook Verify',
            'Follow-up',
          ],
        ],
        body: filteredClients.map((c, idx) => [
          idx + 1,
          c.fullName,
          c.mobile,
          c.businessName,
          [c.city, c.state].filter(Boolean).join(', ') || '—',
          c.ownerName || c.ownerEmail,
          c.status,
          c.clientVerificationStatus || 'PENDING',
          c.notebookVerificationStatus || 'PENDING',
          c.nextFollowUpDate || '—',
        ]),
        styles: { fontSize: 8, cellPadding: 5 },
        headStyles: { fillColor: [30, 58, 138], textColor: 255, fontStyle: 'bold' },
      });

      docPdf.save(`Dukaango_Notebook_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
      toast({ title: 'PDF Report Downloaded', description: `Exported ${filteredClients.length} client records.` });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'PDF Export Failed', description: err?.message });
    } finally {
      setExporting(null);
    }
  };

  const sortedActivity = useMemo(
    () =>
      [...(selectedActivity || [])].sort(
        (a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)
      ),
    [selectedActivity]
  );

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-16">
      {/* ADMIN NOTEBOOK HEADER */}
      <div className="rounded-[32px] p-6 sm:p-8 bg-gradient-to-r from-[#0f172a] via-[#1e3a8a] to-[#7c3aed] text-white shadow-[0_8px_0_0_#020617,0_20px_40px_-10px_rgba(30,58,138,0.45)] border-2 border-indigo-400/30">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-white/15 border border-white/25 text-[10px] font-black uppercase tracking-widest">
              <BookCheck className="h-3.5 w-3.5" /> Dukaango Admin Control
            </span>
            <h1 className="text-2xl sm:text-4xl font-black uppercase tracking-tight">
              Notebook Management &amp; Verification
            </h1>
            <p className="text-indigo-100 font-bold text-xs sm:text-sm max-w-2xl">
              Audit all vendor client notebooks, manage separate Client &amp; Notebook Verification statuses, request corrections, inspect activity trails, and export Excel / PDF reports.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              type="button"
              disabled={exporting !== null}
              onClick={handleExportExcel}
              className="btn-3d-emerald h-11 px-5 rounded-2xl text-white font-black uppercase text-xs border-0 gap-2"
            >
              {exporting === 'excel' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-4 w-4" />
              )}
              Export Excel
            </Button>
            <Button
              type="button"
              disabled={exporting !== null}
              onClick={handleExportPdf}
              className="btn-3d-crimson h-11 px-5 rounded-2xl text-white font-black uppercase text-xs border-0 gap-2"
            >
              {exporting === 'pdf' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileText className="h-4 w-4" />
              )}
              Export PDF
            </Button>
          </div>
        </div>
      </div>

      {/* VIEW SWITCHER: PHONEBOOK NOTEBOOK (1,000+) & CLIENT CRM */}
      <div className="box-3d-global rounded-[24px] p-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveView('phonebook')}
          className={`flex-1 min-w-[200px] h-12 px-5 rounded-2xl font-black uppercase text-xs flex items-center justify-center gap-2 transition-all ${
            activeView === 'phonebook'
              ? 'btn-3d-emerald text-white shadow'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-2 border-slate-200 dark:border-slate-700'
          }`}
        >
          <Phone className="h-4 w-4" /> Phonebook Notebook (1,000+)
        </button>
        <button
          type="button"
          onClick={() => setActiveView('crm')}
          className={`flex-1 min-w-[200px] h-12 px-5 rounded-2xl font-black uppercase text-xs flex items-center justify-center gap-2 transition-all ${
            activeView === 'crm'
              ? 'btn-3d-primary text-white shadow'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-2 border-slate-200 dark:border-slate-700'
          }`}
        >
          <BookCheck className="h-4 w-4" /> Client CRM &amp; Verification ({kpis.total})
        </button>
      </div>

      {activeView === 'phonebook' ? (
        <PhonebookNotebook
          mode="admin"
          ownerName={user?.displayName || user?.email || 'Admin'}
        />
      ) : (
        <>
      {/* COLORFUL 3D ADMIN KPI CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="box-3d-blue rounded-2xl p-4 space-y-1">
          <p className="text-[10px] font-black uppercase text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5" /> Total Entries
          </p>
          <p className="text-3xl font-black tabular-nums text-blue-950 dark:text-white">{kpis.total}</p>
        </div>
        <div className="box-3d-emerald rounded-2xl p-4 space-y-1">
          <p className="text-[10px] font-black uppercase text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" /> Fully Verified
          </p>
          <p className="text-3xl font-black tabular-nums text-emerald-950 dark:text-white">{kpis.verifiedBoth}</p>
        </div>
        <div className="box-3d-amber rounded-2xl p-4 space-y-1">
          <p className="text-[10px] font-black uppercase text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" /> Pending Verify
          </p>
          <p className="text-3xl font-black tabular-nums text-amber-950 dark:text-white">{kpis.pendingVerify}</p>
        </div>
        <div className="box-3d-rose rounded-2xl p-4 space-y-1">
          <p className="text-[10px] font-black uppercase text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5" /> Corrections
          </p>
          <p className="text-3xl font-black tabular-nums text-rose-950 dark:text-white">{kpis.correctionReq}</p>
        </div>
        <div className="box-3d-violet rounded-2xl p-4 space-y-1 col-span-2 lg:col-span-1">
          <p className="text-[10px] font-black uppercase text-violet-900 dark:text-violet-200 flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" /> Active Clients
          </p>
          <p className="text-3xl font-black tabular-nums text-violet-950 dark:text-white">{kpis.activeClients}</p>
        </div>
      </div>

      {/* SEARCH & MULTI-FILTER BAR */}
      <div className="box-3d-global rounded-[26px] p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search vendor, client name, business, or mobile..."
              className="h-11 pl-10 rounded-xl border-2"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-11 rounded-xl border-2 px-3 text-xs font-black uppercase bg-white dark:bg-[#0b1324]"
          >
            <option value="ALL">All Statuses</option>
            {ALL_CLIENT_STATUSES.map((st) => (
              <option key={st} value={st}>
                {CLIENT_STATUS_CONFIG[st].label}
              </option>
            ))}
          </select>

          <select
            value={verificationFilter}
            onChange={(e) => setVerificationFilter(e.target.value)}
            className="h-11 rounded-xl border-2 px-3 text-xs font-black uppercase bg-white dark:bg-[#0b1324]"
          >
            <option value="ALL">All Verifications</option>
            <option value="PENDING">Pending Verification</option>
            <option value="VERIFIED_BOTH">Fully Verified</option>
            <option value="CORRECTION_REQUIRED">Correction Required</option>
            <option value="REJECTED">Rejected</option>
          </select>

          <div className="grid grid-cols-2 gap-2">
            <Input
              type="date"
              aria-label="From date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="h-11 rounded-xl border-2 text-xs px-2"
            />
            <Input
              type="date"
              aria-label="To date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="h-11 rounded-xl border-2 text-xs px-2"
            />
          </div>
        </div>
      </div>

      {/* ALL VENDOR NOTEBOOK ENTRIES TABLE */}
      <div className="box-3d-global rounded-[28px] overflow-hidden">
        {loading ? (
          <div className="p-12 flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
            <p className="text-xs font-black uppercase text-slate-500">Loading all vendor notebook records...</p>
          </div>
        ) : filteredClients.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <BookCheck className="h-10 w-10 text-slate-400 mx-auto" />
            <p className="text-base font-black uppercase text-slate-800 dark:text-white">
              No Notebook Records Found
            </p>
            <p className="text-xs font-bold text-slate-500">
              Vendor client entries will appear here live as agents add records in their Business Notebook.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-900 border-b-2 border-slate-200 dark:border-slate-800 text-[11px] font-black uppercase text-slate-700 dark:text-slate-200">
                  <th className="p-4">Client &amp; Business</th>
                  <th className="p-4">Vendor / Agent</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Client Verification</th>
                  <th className="p-4">Notebook Verification</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-bold">
                {filteredClients.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/50 transition-colors">
                    <td className="p-4">
                      <p className="font-black text-sm text-slate-950 dark:text-white">{c.fullName}</p>
                      <p className="text-indigo-700 dark:text-indigo-300 font-extrabold flex items-center gap-1 mt-0.5">
                        <Building2 className="h-3.5 w-3.5" /> {c.businessName}
                      </p>
                      <p className="text-slate-500 flex items-center gap-1 mt-0.5">
                        <Phone className="h-3 w-3" /> {c.mobile} {c.city ? `· ${c.city}` : ''}
                      </p>
                    </td>
                    <td className="p-4">
                      <p className="font-black text-slate-900 dark:text-slate-100">{c.ownerName || 'Agent'}</p>
                      <p className="text-[11px] text-slate-500">{c.ownerEmail}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">{formatTimestamp(c.createdAt)}</p>
                    </td>
                    <td className="p-4">
                      <ClientStatusBadge status={c.status} size="sm" />
                    </td>
                    <td className="p-4">
                      <VerificationBadge state={c.clientVerificationStatus || 'PENDING'} />
                    </td>
                    <td className="p-4">
                      <VerificationBadge state={c.notebookVerificationStatus || 'PENDING'} />
                    </td>
                    <td className="p-4 text-right">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => openInspector(c)}
                        className="btn-3d-primary h-9 px-4 rounded-xl text-white font-black uppercase text-[10px] border-0 gap-1.5"
                      >
                        <Eye className="h-3.5 w-3.5" /> Inspect &amp; Verify
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ADMIN CLIENT INSPECTION & SEPARATE VERIFICATION MODAL */}
      <Dialog open={Boolean(selectedClient)} onOpenChange={(o) => !o && setSelectedClient(null)}>
        <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl border-2 p-0 bg-white dark:bg-[#0b1324]">
          {selectedClient && (
            <>
              <DialogHeader className="p-6 bg-gradient-to-r from-slate-900 via-indigo-900 to-blue-900 text-white rounded-t-3xl">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <ClientStatusBadge status={selectedClient.status} size="sm" />
                  <VerificationBadge state={selectedClient.clientVerificationStatus || 'PENDING'} prefix="Client" />
                  <VerificationBadge state={selectedClient.notebookVerificationStatus || 'PENDING'} prefix="Notebook" />
                </div>
                <DialogTitle className="text-xl sm:text-2xl font-black uppercase">
                  {selectedClient.fullName} — {selectedClient.businessName}
                </DialogTitle>
                <DialogDescription className="text-sky-200 font-bold text-xs">
                  Submitted by Vendor: {selectedClient.ownerName} ({selectedClient.ownerEmail}) · Mobile: {selectedClient.mobile}
                </DialogDescription>
              </DialogHeader>

              <div className="p-6 space-y-6">
                {/* Complete Details Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-bold">
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 space-y-1.5">
                    <p className="text-[11px] font-black uppercase text-indigo-600 dark:text-indigo-400">
                      Personal &amp; Business Details
                    </p>
                    <p>Mobile: {selectedClient.mobile} · WhatsApp: {selectedClient.whatsapp || '—'}</p>
                    <p>Email: {selectedClient.email || '—'}</p>
                    <p>Category: {selectedClient.businessCategory} ({selectedClient.businessType})</p>
                    <p>Address: {selectedClient.fullAddress || '—'}</p>
                    <p>
                      Location:{' '}
                      {[selectedClient.city, selectedClient.district, selectedClient.state, selectedClient.country, selectedClient.pinCode]
                        .filter(Boolean)
                        .join(', ') || '—'}
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 space-y-1.5">
                    <p className="text-[11px] font-black uppercase text-purple-600 dark:text-purple-400">
                      Meeting &amp; Conversation Summary
                    </p>
                    <p>Meeting: {formatShortDate(selectedClient.meetingDate)} {selectedClient.meetingTime || ''}</p>
                    <p>Source: {selectedClient.contactSource} · Staff: {selectedClient.assignedStaff || '—'}</p>
                    <p>Next Follow-up: {formatShortDate(selectedClient.nextFollowUpDate)} {selectedClient.nextFollowUpTime || ''}</p>
                    <p>Services: {selectedClient.interestedServices || '—'} · Budget: {selectedClient.budget || '—'}</p>
                    <p>Discussion: {selectedClient.discussedSummary || '—'}</p>
                    <p>Requirements: {selectedClient.clientRequirements || '—'}</p>
                  </div>
                </div>

                {/* SEPARATE VERIFICATION CONTROLS */}
                <div className="box-3d-blue rounded-2xl p-5 space-y-4">
                  <h3 className="text-sm font-black uppercase text-blue-950 dark:text-blue-100 flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-blue-600" /> Separate Verification Controls
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-black uppercase">1. Client Details Verification</Label>
                      <select
                        value={clientVerifyInput}
                        onChange={(e) => setClientVerifyInput(e.target.value as VerificationState)}
                        className="w-full h-11 rounded-xl border-2 px-3 text-xs font-black uppercase bg-white dark:bg-[#0b1324]"
                      >
                        <option value="PENDING">PENDING</option>
                        <option value="VERIFIED">VERIFIED</option>
                        <option value="CORRECTION_REQUIRED">CORRECTION REQUIRED</option>
                        <option value="REJECTED">REJECTED</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-black uppercase">2. Notebook Record Verification</Label>
                      <select
                        value={notebookVerifyInput}
                        onChange={(e) => setNotebookVerifyInput(e.target.value as VerificationState)}
                        className="w-full h-11 rounded-xl border-2 px-3 text-xs font-black uppercase bg-white dark:bg-[#0b1324]"
                      >
                        <option value="PENDING">PENDING</option>
                        <option value="VERIFIED">VERIFIED</option>
                        <option value="CORRECTION_REQUIRED">CORRECTION REQUIRED</option>
                        <option value="REJECTED">REJECTED</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-black uppercase">Admin Remarks / Correction Instructions</Label>
                    <Textarea
                      rows={2}
                      value={remarksInput}
                      onChange={(e) => setRemarksInput(e.target.value)}
                      placeholder="Add verification note or specify exact corrections needed from vendor..."
                      className="rounded-xl border-2 bg-white dark:bg-[#0b1324]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <Button
                      type="button"
                      disabled={savingVerification}
                      onClick={() => handleSaveVerification('VERIFIED', 'VERIFIED', 'both')}
                      className="btn-3d-emerald h-10 px-4 rounded-xl text-white font-black uppercase text-xs border-0 gap-1.5"
                    >
                      <CheckCircle2 className="h-4 w-4" /> Approve &amp; Verify Both
                    </Button>
                    <Button
                      type="button"
                      disabled={savingVerification}
                      onClick={() => handleSaveVerification('CORRECTION_REQUIRED', 'CORRECTION_REQUIRED', 'both')}
                      className="h-10 px-4 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-black uppercase text-xs gap-1.5"
                    >
                      <AlertTriangle className="h-4 w-4" /> Request Correction
                    </Button>
                    <Button
                      type="button"
                      disabled={savingVerification}
                      onClick={() => handleSaveVerification('REJECTED', 'REJECTED', 'both')}
                      className="btn-3d-crimson h-10 px-4 rounded-xl text-white font-black uppercase text-xs border-0 gap-1.5"
                    >
                      <XCircle className="h-4 w-4" /> Reject Entry
                    </Button>
                    <Button
                      type="button"
                      disabled={savingVerification}
                      onClick={() => handleSaveVerification(clientVerifyInput, notebookVerifyInput, 'both')}
                      className="btn-3d-primary h-10 px-4 rounded-xl text-white font-black uppercase text-xs border-0 ml-auto"
                    >
                      {savingVerification ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save Custom Status'}
                    </Button>
                  </div>
                </div>

                {/* Notes, Voice Notes, Documents & Complete Activity History */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-black uppercase text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <Mic className="h-4 w-4 text-violet-600" /> Voice &amp; Conversation Notes ({(selectedNotes?.length || 0) + (selectedVoices?.length || 0)})
                    </h4>
                    <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                      {(selectedVoices || []).map((v) => (
                        <div key={v.id} className="p-3 rounded-xl bg-violet-50 dark:bg-violet-950/50 border border-violet-200 dark:border-violet-800 text-xs space-y-1.5">
                          <span className="font-black text-[10px] uppercase text-violet-700 dark:text-violet-300">
                            Voice ({v.language}) · {formatTimestamp(v.createdAt)}
                          </span>
                          <p className="font-bold text-slate-900 dark:text-slate-100">{v.transcript}</p>
                          {v.audioUrl && <audio controls src={v.audioUrl} className="w-full h-8" />}
                        </div>
                      ))}
                      {(selectedNotes || []).map((n) => (
                        <div key={n.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                          <span className="font-black text-[10px] uppercase text-indigo-600">
                            {n.noteType} · {formatTimestamp(n.createdAt)}
                          </span>
                          <p className="font-bold text-slate-800 dark:text-slate-200">{n.content}</p>
                        </div>
                      ))}
                      {(selectedDocs || []).map((d) => (
                        <div key={d.id} className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs flex items-center justify-between gap-2">
                          <span className="font-black truncate">{d.fileName}</span>
                          <a href={d.fileUrl} target="_blank" rel="noopener noreferrer" className="text-emerald-700 dark:text-emerald-300 font-black inline-flex items-center gap-1 shrink-0">
                            <Download className="h-3.5 w-3.5" /> Open
                          </a>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <h4 className="text-xs font-black uppercase text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <History className="h-4 w-4 text-indigo-600" /> Complete Activity History ({sortedActivity.length})
                    </h4>
                    <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                      {sortedActivity.length === 0 ? (
                        <p className="text-xs font-bold text-slate-500 p-3">No activity logs recorded yet.</p>
                      ) : (
                        sortedActivity.map((log) => (
                          <div key={log.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="font-black text-[10px] uppercase text-indigo-700 dark:text-indigo-300">
                                {log.action.replace(/_/g, ' ')}
                              </span>
                              <span className="text-[10px] text-slate-500">{formatTimestamp(log.createdAt)}</span>
                            </div>
                            <p className="font-bold text-slate-800 dark:text-slate-200">{log.details}</p>
                            <p className="text-[10px] text-slate-500">
                              {log.actorName} ({log.actorRole.toUpperCase()})
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
        </>
      )}
    </div>
  );
}
