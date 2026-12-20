'use client';

import { useState, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { collection, doc, limit, query, where } from 'firebase/firestore';
import { useCollection, useDoc, useFirestore, useUser } from '@/firebase';
import { useVendorAuth } from '@/hooks/useVendorAuth';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  ArrowLeft,
  Building2,
  Phone,
  MessageCircle,
  Mail,
  MapPin,
  Edit3,
  Mic,
  MessageSquareText,
  CalendarClock,
  FileText,
  History,
  Upload,
  Download,
  Loader2,
  ShieldCheck,
  AlertTriangle,
  Plus,
  PhoneCall,
  Users,
} from 'lucide-react';
import { ClientStatusBadge, VerificationBadge } from '@/components/notebook/StatusBadge';
import { ClientFormModal } from '@/components/notebook/ClientFormModal';
import { VoiceNoteRecorder } from '@/components/notebook/VoiceNoteRecorder';
import { FollowUpPanel } from '@/components/notebook/FollowUpPanel';
import {
  ALL_CLIENT_STATUSES,
  CLIENT_STATUS_CONFIG,
  formatShortDate,
  formatTimestamp,
} from '@/components/notebook/notebook-constants';
import {
  addNotebookClientNote,
  addNotebookDocument,
  updateNotebookClientStatus,
} from '@/lib/notebook-service';
import type {
  NoteCategory,
  NotebookActivityLog,
  NotebookClient,
  NotebookClientNote,
  NotebookClientStatus,
  NotebookDocument,
  NotebookFollowUp,
  NotebookVoiceNote,
} from '@/types/notebook';
import { useToast } from '@/hooks/use-toast';

export default function ClientProfilePage() {
  const params = useParams();
  const router = useRouter();
  const clientId = String(params?.id || '');
  const { user } = useUser();
  const db = useFirestore();
  const { currentUser } = useVendorAuth();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<
    'notes' | 'voice' | 'calls' | 'followups' | 'documents' | 'history'
  >('notes');
  const [editOpen, setEditOpen] = useState(false);

  // Quick Note / Call / Meeting input state
  const [quickNoteType, setQuickNoteType] = useState<NoteCategory>('conversation');
  const [quickNoteText, setQuickNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  // Status update state
  const [statusReason, setStatusReason] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Document upload state
  const [docCategory, setDocCategory] = useState<
    'ID Proof' | 'Business Proof' | 'Proposal' | 'Audio' | 'Other'
  >('Business Proof');
  const [uploadingDoc, setUploadingDoc] = useState(false);

  // Live Firestore document & related collections (strictly ownerUid == user.uid)
  const clientRef = useMemo(
    () => (db && clientId ? doc(db, 'notebook_clients', clientId) : null),
    [db, clientId]
  );
  const { data: client, loading: clientLoading } = useDoc<NotebookClient>(clientRef);

  const notesQuery = useMemo(
    () =>
      db && user && clientId
        ? query(
            collection(db, 'notebook_client_notes'),
            where('ownerUid', '==', user.uid),
            where('clientId', '==', clientId),
            limit(200)
          )
        : null,
    [db, user, clientId]
  );
  const { data: rawNotes } = useCollection<NotebookClientNote>(notesQuery);

  const voiceQuery = useMemo(
    () =>
      db && user && clientId
        ? query(
            collection(db, 'notebook_voice_notes'),
            where('ownerUid', '==', user.uid),
            where('clientId', '==', clientId),
            limit(100)
          )
        : null,
    [db, user, clientId]
  );
  const { data: rawVoices } = useCollection<NotebookVoiceNote>(voiceQuery);

  const followUpsQuery = useMemo(
    () =>
      db && user && clientId
        ? query(
            collection(db, 'notebook_followups'),
            where('ownerUid', '==', user.uid),
            where('clientId', '==', clientId),
            limit(100)
          )
        : null,
    [db, user, clientId]
  );
  const { data: rawFollowUps } = useCollection<NotebookFollowUp>(followUpsQuery);

  const docsQuery = useMemo(
    () =>
      db && user && clientId
        ? query(
            collection(db, 'notebook_documents'),
            where('ownerUid', '==', user.uid),
            where('clientId', '==', clientId),
            limit(100)
          )
        : null,
    [db, user, clientId]
  );
  const { data: rawDocs } = useCollection<NotebookDocument>(docsQuery);

  const activityQuery = useMemo(
    () =>
      db && user && clientId
        ? query(
            collection(db, 'notebook_activity_logs'),
            where('ownerUid', '==', user.uid),
            where('clientId', '==', clientId),
            limit(200)
          )
        : null,
    [db, user, clientId]
  );
  const { data: rawActivity } = useCollection<NotebookActivityLog>(activityQuery);

  const sortByCreatedDesc = <T extends { createdAt?: any }>(list: T[] | null | undefined) =>
    [...(list || [])].sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));

  const notes = useMemo(() => sortByCreatedDesc(rawNotes), [rawNotes]);
  const voiceNotes = useMemo(() => sortByCreatedDesc(rawVoices), [rawVoices]);
  const followUps = useMemo(() => rawFollowUps || [], [rawFollowUps]);
  const documents = useMemo(() => sortByCreatedDesc(rawDocs), [rawDocs]);
  const activityLogs = useMemo(() => sortByCreatedDesc(rawActivity), [rawActivity]);

  const callAndMeetingNotes = useMemo(
    () => notes.filter((n) => n.noteType === 'call' || n.noteType === 'meeting'),
    [notes]
  );
  const statusHistoryNotes = useMemo(
    () => notes.filter((n) => n.noteType === 'status_change'),
    [notes]
  );

  const actorName = currentUser?.ownerName || user?.displayName || 'Agent';

  const handleStatusChange = async (nextStatus: NotebookClientStatus) => {
    if (!client || client.status === nextStatus) return;
    setUpdatingStatus(true);
    try {
      await updateNotebookClientStatus({
        client,
        newStatus: nextStatus,
        actorName,
        reason: statusReason.trim() || undefined,
      });
      setStatusReason('');
      toast({
        title: 'Client Status Updated',
        description: `Updated to ${CLIENT_STATUS_CONFIG[nextStatus].label} and logged in history.`,
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Update Failed', description: err?.message });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleAddQuickNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!client || !quickNoteText.trim()) return;
    setSavingNote(true);
    try {
      await addNotebookClientNote({
        client,
        noteType: quickNoteType,
        content: quickNoteText.trim(),
        actorName,
      });
      setQuickNoteText('');
      toast({ title: 'Note Appended to History', description: 'All previous notes remain preserved.' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Could Not Save Note', description: err?.message });
    } finally {
      setSavingNote(false);
    }
  };

  const handleDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !client) return;
    setUploadingDoc(true);
    try {
      await addNotebookDocument({
        client,
        file,
        category: docCategory,
        actorName,
      });
      toast({ title: 'Document Uploaded', description: `${file.name} attached to client profile.` });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Upload Failed', description: err?.message });
    } finally {
      setUploadingDoc(false);
    }
  };

  if (clientLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[55vh] gap-4">
        <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
        <p className="text-xs font-black uppercase text-slate-500">Loading Client Profile...</p>
      </div>
    );
  }

  if (!client) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-4">
        <AlertTriangle className="h-12 w-12 text-amber-500 mx-auto" />
        <h2 className="text-xl font-black uppercase">Client Record Not Found</h2>
        <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
          This client record does not exist or belongs to another vendor account.
        </p>
        <Button onClick={() => router.push('/candidate/notebook')} className="btn-3d-primary rounded-2xl text-white font-black uppercase text-xs border-0">
          <ArrowLeft className="h-4 w-4 mr-2" /> Back to Business Notebook
        </Button>
      </div>
    );
  }

  const waDigits = (client.whatsapp || client.mobile || '').replace(/\D/g, '');
  const vendorProfile = {
    name: actorName,
    email: currentUser?.email || user?.email || '',
    referralId: currentUser?.referralId || '',
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-16">
      {/* Top Breadcrumb & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          asChild
          variant="outline"
          className="sidebar-3d-box h-11 px-4 rounded-2xl font-black uppercase text-xs gap-2"
        >
          <Link href="/candidate/notebook">
            <ArrowLeft className="h-4 w-4" /> Back to Notebook
          </Link>
        </Button>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            asChild
            className="btn-3d-emerald h-11 px-4 rounded-2xl text-white font-black uppercase text-xs border-0 gap-1.5"
          >
            <a href={`tel:${client.mobile}`}>
              <Phone className="h-4 w-4" /> Call
            </a>
          </Button>
          {waDigits.length >= 10 && (
            <Button
              asChild
              className="btn-3d-primary h-11 px-4 rounded-2xl text-white font-black uppercase text-xs border-0 gap-1.5"
            >
              <a
                href={`https://wa.me/${waDigits.length === 10 ? '91' + waDigits : waDigits}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle className="h-4 w-4" /> WhatsApp
              </a>
            </Button>
          )}
          <Button
            type="button"
            onClick={() => setEditOpen(true)}
            className="btn-3d-dark h-11 px-5 rounded-2xl text-white font-black uppercase text-xs border-0 gap-1.5"
          >
            <Edit3 className="h-4 w-4" /> Edit Full Record
          </Button>
        </div>
      </div>

      {/* CLIENT HEADER 3D CARD */}
      <div className="rounded-[32px] p-6 sm:p-8 bg-gradient-to-r from-[#0f172a] via-[#1e3a8a] to-[#4338ca] text-white shadow-[0_8px_0_0_#020617,0_20px_40px_-10px_rgba(15,23,42,0.5)] border-2 border-indigo-400/30 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <ClientStatusBadge status={client.status} />
              <VerificationBadge state={client.clientVerificationStatus || 'PENDING'} prefix="Client Verification" />
              <VerificationBadge state={client.notebookVerificationStatus || 'PENDING'} prefix="Notebook Verification" />
            </div>
            <h1 className="text-2xl sm:text-4xl font-black uppercase tracking-tight">
              {client.fullName}
            </h1>
            <p className="text-sky-200 font-extrabold text-sm sm:text-base flex items-center gap-2">
              <Building2 className="h-4 w-4 shrink-0" />
              {client.businessName}
              {client.businessCategory ? ` · ${client.businessCategory}` : ''}
              {client.businessType ? ` (${client.businessType})` : ''}
            </p>
          </div>

          {/* Instant Status Change Panel */}
          <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-4 space-y-2.5 min-w-[260px]">
            <p className="text-[10px] font-black uppercase tracking-widest text-sky-200">
              Instant Status Switcher
            </p>
            <select
              disabled={updatingStatus}
              value={client.status}
              onChange={(e) => handleStatusChange(e.target.value as NotebookClientStatus)}
              className="w-full h-11 rounded-xl bg-slate-950 text-white border-2 border-sky-400/50 px-3 text-xs font-black uppercase"
            >
              {ALL_CLIENT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {CLIENT_STATUS_CONFIG[st].label} ({CLIENT_STATUS_CONFIG[st].hindiLabel})
                </option>
              ))}
            </select>
            <input
              type="text"
              value={statusReason}
              onChange={(e) => setStatusReason(e.target.value)}
              placeholder="Optional note before changing status..."
              className="w-full h-9 rounded-xl bg-slate-950/80 text-white placeholder:text-slate-400 border border-white/20 px-3 text-xs font-bold"
            />
          </div>
        </div>

        {/* Admin Verification Remarks Banner if present */}
        {client.verificationRemarks && (
          <div className="p-3.5 rounded-2xl bg-amber-400/20 border border-amber-300/50 text-amber-100 text-xs font-bold flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-amber-300" />
            <div>
              <p className="font-black uppercase text-[10px] text-amber-200">
                Admin Verification Remark {client.verifiedBy ? `(${client.verifiedBy})` : ''}
              </p>
              <p className="mt-0.5">{client.verificationRemarks}</p>
            </div>
          </div>
        )}
      </div>

      {/* COMPLETE PERSONAL, BUSINESS & MEETING INFO GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="box-3d-blue rounded-[26px] p-5 space-y-3">
          <h3 className="text-xs font-black uppercase tracking-widest text-blue-900 dark:text-blue-200">
            Personal &amp; Contact Details
          </h3>
          <div className="space-y-2 text-xs font-extrabold text-blue-950 dark:text-blue-100">
            <p className="flex items-center gap-2"><Phone className="h-3.5 w-3.5" /> Mobile: {client.mobile}</p>
            <p className="flex items-center gap-2"><MessageCircle className="h-3.5 w-3.5" /> WhatsApp: {client.whatsapp || '—'}</p>
            <p className="flex items-center gap-2"><Mail className="h-3.5 w-3.5" /> Email: {client.email || '—'}</p>
            <p>Contact Source: {client.contactSource || '—'}</p>
            <p>Assigned Staff: {client.assignedStaff || '—'}</p>
          </div>
        </div>

        <div className="box-3d-emerald rounded-[26px] p-5 space-y-3">
          <h3 className="text-xs font-black uppercase tracking-widest text-emerald-900 dark:text-emerald-200">
            Business &amp; Location Details
          </h3>
          <div className="space-y-2 text-xs font-extrabold text-emerald-950 dark:text-emerald-100">
            <p className="flex items-start gap-2">
              <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>{client.fullAddress || 'Address not provided'}</span>
            </p>
            <p>
              {[client.city, client.district, client.state, client.country]
                .filter(Boolean)
                .join(', ') || '—'}
            </p>
            <p>PIN Code: {client.pinCode || '—'}</p>
            <p>Interested In: {client.interestedServices || '—'}</p>
            <p>Budget: {client.budget || '—'}</p>
          </div>
        </div>

        <div className="box-3d-violet rounded-[26px] p-5 space-y-3">
          <h3 className="text-xs font-black uppercase tracking-widest text-violet-900 dark:text-violet-200">
            Meeting &amp; Requirement Summary
          </h3>
          <div className="space-y-2 text-xs font-extrabold text-violet-950 dark:text-violet-100">
            <p>Meeting: {formatShortDate(client.meetingDate)} {client.meetingTime || ''}</p>
            <p>Next Follow-up: {formatShortDate(client.nextFollowUpDate)} {client.nextFollowUpTime || ''}</p>
            <p>Requirements: {client.clientRequirements || '—'}</p>
            <p>Feedback: {client.customerFeedback || '—'}</p>
            <p>Special Instructions: {client.specialInstructions || '—'}</p>
          </div>
        </div>
      </div>

      {/* PROFILE TIMELINE TABS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {[
          { id: 'notes', label: `All Notes (${notes.length})`, icon: MessageSquareText },
          { id: 'voice', label: `Voice (${voiceNotes.length})`, icon: Mic },
          { id: 'calls', label: `Calls & Meets (${callAndMeetingNotes.length})`, icon: PhoneCall },
          { id: 'followups', label: `Follow-ups (${followUps.length})`, icon: CalendarClock },
          { id: 'documents', label: `Documents (${documents.length})`, icon: FileText },
          { id: 'history', label: `Audit (${activityLogs.length})`, icon: History },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as any)}
              className={`px-3 py-3 rounded-2xl text-xs font-black uppercase flex items-center justify-center gap-1.5 transition-all ${
                active
                  ? 'sidebar-3d-box-active text-white'
                  : 'sidebar-3d-box text-slate-900 dark:text-white'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: ALL CONVERSATION NOTES (UNLIMITED APPEND-ONLY) */}
      {activeTab === 'notes' && (
        <div className="space-y-5">
          <form onSubmit={handleAddQuickNote} className="box-3d-global rounded-[26px] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label className="text-xs font-black uppercase text-slate-800 dark:text-slate-100">
                Add New Note (Previous notes are permanently preserved)
              </Label>
              <select
                value={quickNoteType}
                onChange={(e) => setQuickNoteType(e.target.value as NoteCategory)}
                className="h-9 rounded-xl border-2 px-3 text-xs font-black uppercase bg-white dark:bg-[#0b1324]"
              >
                <option value="conversation">Conversation Note</option>
                <option value="call">Call Log</option>
                <option value="meeting">Meeting Note</option>
                <option value="general">General Note</option>
              </select>
            </div>
            <Textarea
              rows={3}
              required
              value={quickNoteText}
              onChange={(e) => setQuickNoteText(e.target.value)}
              placeholder="Write new client conversation details, requirements, or follow-up outcome..."
              className="rounded-2xl border-2"
            />
            <div className="flex justify-end">
              <Button
                type="submit"
                disabled={savingNote || !quickNoteText.trim()}
                className="btn-3d-emerald h-11 px-6 rounded-xl text-white font-black uppercase text-xs border-0 gap-1.5"
              >
                {savingNote ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Append Note
              </Button>
            </div>
          </form>

          <div className="space-y-3">
            {notes.length === 0 ? (
              <div className="box-3d-global rounded-2xl p-8 text-center text-sm font-bold text-slate-500">
                No conversation notes recorded yet. Add your first note above or record a voice note.
              </div>
            ) : (
              notes.map((n) => (
                <div key={n.id} className="box-3d-global rounded-2xl p-4 sm:p-5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 text-[10px] font-black uppercase">
                      {n.noteType.replace('_', ' ')}
                    </span>
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      {n.createdByName} · {formatTimestamp(n.createdAt)}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100 whitespace-pre-wrap">
                    {n.content}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 2: VOICE NOTES (HINDI & ENGLISH SPEECH-TO-TEXT + AUDIO) */}
      {activeTab === 'voice' && (
        <div className="space-y-5">
          <VoiceNoteRecorder
            clients={[client]}
            lockedClient={client}
            actorName={actorName}
          />

          <div className="space-y-3">
            <h3 className="text-sm font-black uppercase text-slate-700 dark:text-slate-200">
              Saved Voice Note History ({voiceNotes.length})
            </h3>
            {voiceNotes.length === 0 ? (
              <div className="box-3d-global rounded-2xl p-8 text-center text-sm font-bold text-slate-500">
                No voice notes saved yet for {client.fullName}.
              </div>
            ) : (
              voiceNotes.map((v) => (
                <div key={v.id} className="box-3d-violet rounded-2xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-3 py-1 rounded-xl bg-violet-700 text-white text-[10px] font-black uppercase">
                      {v.language === 'hi-IN' ? 'हिंदी Voice Note' : 'English Voice Note'}
                      {v.durationSec ? ` · ${v.durationSec}s` : ''}
                    </span>
                    <span className="text-[11px] font-extrabold text-violet-900 dark:text-violet-200">
                      {v.createdByName} · {formatTimestamp(v.createdAt)}
                    </span>
                  </div>
                  <p className="text-sm sm:text-base font-extrabold text-violet-950 dark:text-violet-100 whitespace-pre-wrap">
                    {v.transcript}
                  </p>
                  {v.audioUrl && (
                    <audio controls src={v.audioUrl} className="w-full max-w-md h-9" />
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CALL & MEETING HISTORY */}
      {activeTab === 'calls' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() => {
                setQuickNoteType('call');
                setActiveTab('notes');
              }}
              className="btn-3d-emerald rounded-xl text-white font-black uppercase text-xs border-0 gap-1.5"
            >
              <PhoneCall className="h-4 w-4" /> Log New Call
            </Button>
            <Button
              type="button"
              onClick={() => {
                setQuickNoteType('meeting');
                setActiveTab('notes');
              }}
              className="btn-3d-primary rounded-xl text-white font-black uppercase text-xs border-0 gap-1.5"
            >
              <Users className="h-4 w-4" /> Log New Meeting
            </Button>
          </div>
          {callAndMeetingNotes.length === 0 ? (
            <div className="box-3d-global rounded-2xl p-8 text-center text-sm font-bold text-slate-500">
              No call or meeting logs yet. Use the buttons above to log calls or meetings.
            </div>
          ) : (
            callAndMeetingNotes.map((n) => (
              <div key={n.id} className="box-3d-global rounded-2xl p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-black uppercase">
                    {n.noteType}
                  </span>
                  <span className="text-[11px] font-bold text-slate-500">{formatTimestamp(n.createdAt)}</span>
                </div>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{n.content}</p>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 4: FOLLOW-UP HISTORY */}
      {activeTab === 'followups' && (
        <FollowUpPanel
          followUps={followUps}
          clients={[client]}
          lockedClient={client}
          actorName={actorName}
        />
      )}

      {/* TAB 5: DOCUMENT ATTACHMENTS */}
      {activeTab === 'documents' && (
        <div className="space-y-5">
          <div className="box-3d-global rounded-[26px] p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-black uppercase text-slate-900 dark:text-white">
                Attach Client Documents
              </p>
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                Allowed: PDF, JPG, PNG, WEBP, DOC/DOCX, Audio (Max 5 MB)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value as any)}
                className="h-11 rounded-xl border-2 px-3 text-xs font-black uppercase bg-white dark:bg-[#0b1324]"
              >
                <option value="Business Proof">Business Proof</option>
                <option value="ID Proof">ID Proof</option>
                <option value="Proposal">Proposal / Quote</option>
                <option value="Audio">Audio File</option>
                <option value="Other">Other</option>
              </select>
              <label className="btn-3d-primary h-11 px-5 rounded-xl text-white font-black uppercase text-xs inline-flex items-center gap-2 cursor-pointer">
                {uploadingDoc ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Uploading...
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" /> Upload File
                  </>
                )}
                <input
                  type="file"
                  disabled={uploadingDoc}
                  accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,audio/*"
                  onChange={handleDocumentUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {documents.length === 0 ? (
            <div className="box-3d-global rounded-2xl p-8 text-center text-sm font-bold text-slate-500">
              No documents uploaded for {client.fullName} yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {documents.map((d) => (
                <div
                  key={d.id}
                  className="box-3d-global rounded-2xl p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-black text-slate-900 dark:text-white truncate">
                      {d.fileName}
                    </p>
                    <p className="text-[11px] font-bold text-slate-500">
                      {d.category} · {(d.fileSize / 1024).toFixed(1)} KB · {formatTimestamp(d.createdAt)}
                    </p>
                  </div>
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="h-9 px-3 rounded-xl font-black uppercase text-[10px] border-2 shrink-0 gap-1"
                  >
                    <a href={d.fileUrl} target="_blank" rel="noopener noreferrer">
                      <Download className="h-3.5 w-3.5" /> Open
                    </a>
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: STATUS CHANGE & COMPLETE ACTIVITY HISTORY */}
      {activeTab === 'history' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="space-y-3">
            <h3 className="text-sm font-black uppercase text-slate-700 dark:text-slate-200">
              Status Change History ({statusHistoryNotes.length})
            </h3>
            {statusHistoryNotes.length === 0 ? (
              <div className="box-3d-global rounded-2xl p-6 text-xs font-bold text-slate-500">
                No status changes yet.
              </div>
            ) : (
              statusHistoryNotes.map((s) => (
                <div key={s.id} className="box-3d-global rounded-2xl p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                    <span>{s.createdByName}</span>
                    <span>{formatTimestamp(s.createdAt)}</span>
                  </div>
                  <p className="text-xs font-black text-slate-900 dark:text-white">{s.content}</p>
                </div>
              ))
            )}
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-black uppercase text-slate-700 dark:text-slate-200">
              Complete Activity Audit Trail ({activityLogs.length})
            </h3>
            {activityLogs.length === 0 ? (
              <div className="box-3d-global rounded-2xl p-6 text-xs font-bold text-slate-500">
                No activity logged yet.
              </div>
            ) : (
              activityLogs.map((log) => (
                <div key={log.id} className="box-3d-global rounded-2xl p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase ${
                        log.actorRole === 'admin'
                          ? 'bg-rose-600 text-white'
                          : 'bg-indigo-600 text-white'
                      }`}
                    >
                      {log.action.replace(/_/g, ' ')}
                    </span>
                    <span className="text-[11px] font-bold text-slate-500">
                      {formatTimestamp(log.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200">{log.details}</p>
                  <p className="text-[10px] font-bold text-slate-500">
                    By {log.actorName} ({log.actorRole.toUpperCase()})
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* EDIT CLIENT MODAL */}
      <ClientFormModal
        open={editOpen}
        onOpenChange={setEditOpen}
        editingClient={client}
        vendorProfile={vendorProfile}
      />
    </div>
  );
}
