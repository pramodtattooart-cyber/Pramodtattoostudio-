'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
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
  CalendarClock,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Plus,
  Phone,
  ArrowUpRight,
  BellRing,
  Loader2,
  CalendarDays,
} from 'lucide-react';
import { formatShortDate, getTodayIsoDate } from './notebook-constants';
import { addNotebookFollowUp, updateNotebookFollowUpStatus } from '@/lib/notebook-service';
import type { NotebookClient, NotebookFollowUp } from '@/types/notebook';
import { useToast } from '@/hooks/use-toast';

interface FollowUpPanelProps {
  followUps: NotebookFollowUp[];
  clients: NotebookClient[];
  lockedClient?: NotebookClient;
  actorName: string;
  initialBucket?: 'today' | 'upcoming' | 'overdue' | 'completed';
}

export function FollowUpPanel({
  followUps,
  clients,
  lockedClient,
  actorName,
  initialBucket = 'today',
}: FollowUpPanelProps) {
  const { toast } = useToast();
  const today = getTodayIsoDate();

  const [bucket, setBucket] = useState<'today' | 'upcoming' | 'overdue' | 'completed'>(initialBucket);
  const [modalOpen, setModalOpen] = useState(false);
  const [clientId, setClientId] = useState(lockedClient?.id || clients[0]?.id || '');
  const [dueDate, setDueDate] = useState(today);
  const [dueTime, setDueTime] = useState('11:00');
  const [meetingType, setMeetingType] = useState<'Call' | 'In-Person' | 'WhatsApp' | 'Video Meeting'>('Call');
  const [reminderNote, setReminderNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const categorized = useMemo(() => {
    const todayList: NotebookFollowUp[] = [];
    const upcomingList: NotebookFollowUp[] = [];
    const overdueList: NotebookFollowUp[] = [];
    const completedList: NotebookFollowUp[] = [];

    for (const f of followUps) {
      if (f.status === 'COMPLETED') {
        completedList.push(f);
      } else if (f.status === 'PENDING') {
        if (f.dueDate === today) todayList.push(f);
        else if (f.dueDate < today) overdueList.push(f);
        else upcomingList.push(f);
      }
    }

    todayList.sort((a, b) => (a.dueTime || '').localeCompare(b.dueTime || ''));
    upcomingList.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    overdueList.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

    return {
      today: todayList,
      upcoming: upcomingList,
      overdue: overdueList,
      completed: completedList,
    };
  }, [followUps, today]);

  const activeItems = categorized[bucket];

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetClient = lockedClient || clients.find((c) => c.id === clientId);
    if (!targetClient) {
      toast({ variant: 'destructive', title: 'Select a client first' });
      return;
    }
    if (!dueDate || !reminderNote.trim()) {
      toast({ variant: 'destructive', title: 'Date and reminder note are required' });
      return;
    }

    setSaving(true);
    try {
      await addNotebookFollowUp({
        client: targetClient,
        dueDate,
        dueTime,
        meetingType,
        reminderNote,
        actorName,
      });
      toast({
        title: 'Follow-up Reminder Scheduled',
        description: `${targetClient.fullName} — ${formatShortDate(dueDate)} at ${dueTime || '11:00'}.`,
      });
      setReminderNote('');
      setModalOpen(false);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Failed to Schedule', description: err?.message });
    } finally {
      setSaving(false);
    }
  };

  const handleMarkComplete = async (item: NotebookFollowUp) => {
    setUpdatingId(item.id);
    try {
      await updateNotebookFollowUpStatus({
        followUpId: item.id,
        clientId: item.clientId,
        clientName: item.clientName,
        status: 'COMPLETED',
        actorName,
      });
      toast({ title: 'Follow-up Marked Completed', description: item.clientName });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Update Failed', description: err?.message });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleRescheduleTomorrow = async (item: NotebookFollowUp) => {
    setUpdatingId(item.id);
    try {
      const next = new Date();
      next.setDate(next.getDate() + 1);
      const nextIso = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
      await updateNotebookFollowUpStatus({
        followUpId: item.id,
        clientId: item.clientId,
        clientName: item.clientName,
        status: 'PENDING',
        dueDate: nextIso,
        dueTime: item.dueTime || '11:00',
        actorName,
      });
      toast({ title: 'Rescheduled for Tomorrow', description: `${item.clientName} → ${formatShortDate(nextIso)}` });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Reschedule Failed', description: err?.message });
    } finally {
      setUpdatingId(null);
    }
  };

  const tabs = [
    { id: 'today', label: "Today's", count: categorized.today.length, color: 'box-3d-blue' },
    { id: 'overdue', label: 'Overdue', count: categorized.overdue.length, color: 'box-3d-rose' },
    { id: 'upcoming', label: 'Upcoming', count: categorized.upcoming.length, color: 'box-3d-violet' },
    { id: 'completed', label: 'Completed', count: categorized.completed.length, color: 'box-3d-emerald' },
  ] as const;

  return (
    <div className="space-y-5">
      {/* Live Overdue / Today Alert Banner */}
      {(categorized.overdue.length > 0 || categorized.today.length > 0) && (
        <div className="box-3d-amber rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-amber-600 text-white flex items-center justify-center shrink-0 shadow-md">
              <BellRing className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-black text-amber-950 dark:text-amber-100 uppercase">
                Active Follow-up Reminders
              </p>
              <p className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                {categorized.today.length} due today · {categorized.overdue.length} overdue reminders need attention
              </p>
            </div>
          </div>
          <Button
            type="button"
            onClick={() => {
              setClientId(lockedClient?.id || clients[0]?.id || '');
              setModalOpen(true);
            }}
            className="btn-3d-primary h-10 px-5 rounded-xl text-white font-black uppercase text-xs border-0 gap-1.5"
          >
            <Plus className="h-4 w-4" /> Schedule Follow-up
          </Button>
        </div>
      )}

      {/* Bucket Selector Cards */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1">
          {tabs.map((t) => {
            const active = bucket === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setBucket(t.id)}
                className={`${t.color} rounded-2xl p-4 text-left transition-all ${
                  active ? 'ring-4 ring-indigo-500/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
                }`}
              >
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  {t.label}
                </p>
                <p className="text-2xl sm:text-3xl font-black tabular-nums text-slate-950 dark:text-white mt-1">
                  {t.count}
                </p>
              </button>
            );
          })}
        </div>
        {categorized.overdue.length === 0 && categorized.today.length === 0 && (
          <Button
            type="button"
            onClick={() => {
              setClientId(lockedClient?.id || clients[0]?.id || '');
              setModalOpen(true);
            }}
            className="btn-3d-primary h-12 px-5 rounded-2xl text-white font-black uppercase text-xs border-0 gap-2"
          >
            <Plus className="h-4 w-4" /> New Reminder
          </Button>
        )}
      </div>

      {/* Follow-up Cards List */}
      {activeItems.length === 0 ? (
        <div className="box-3d-global rounded-3xl p-10 text-center space-y-3">
          <CalendarDays className="h-10 w-10 text-slate-400 mx-auto" />
          <p className="text-sm font-black uppercase text-slate-700 dark:text-slate-200">
            No {bucket} follow-ups right now
          </p>
          <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
            Schedule a meeting or call reminder to stay on top of client conversations.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {activeItems.map((item) => {
            const isOverdue = item.status === 'PENDING' && item.dueDate < today;
            const isDone = item.status === 'COMPLETED';
            return (
              <div
                key={item.id}
                className="box-3d-global rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-base font-black text-slate-950 dark:text-white truncate">
                        {item.clientName}
                      </p>
                      {item.businessName && (
                        <p className="text-xs font-bold text-slate-600 dark:text-slate-300 truncate">
                          {item.businessName}
                        </p>
                      )}
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-xl text-[10px] font-black uppercase shrink-0 ${
                        isDone
                          ? 'bg-emerald-600 text-white'
                          : isOverdue
                          ? 'bg-rose-600 text-white'
                          : 'bg-indigo-600 text-white'
                      }`}
                    >
                      {item.meetingType}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs font-extrabold text-slate-700 dark:text-slate-200">
                    <span className="inline-flex items-center gap-1">
                      {isOverdue ? (
                        <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
                      ) : (
                        <Clock className="h-3.5 w-3.5 text-indigo-600" />
                      )}
                      {formatShortDate(item.dueDate)} {item.dueTime ? `· ${item.dueTime}` : ''}
                    </span>
                    {item.mobile && (
                      <a
                        href={`tel:${item.mobile}`}
                        className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline"
                      >
                        <Phone className="h-3.5 w-3.5" /> {item.mobile}
                      </a>
                    )}
                  </div>

                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900/70 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                    {item.reminderNote}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {!lockedClient && (
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="h-9 rounded-xl font-black uppercase text-[10px] border-2 gap-1"
                    >
                      <Link href={`/candidate/notebook/${item.clientId}`}>
                        Open Profile <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  )}

                  {!isDone && (
                    <div className="flex items-center gap-2 ml-auto">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={updatingId === item.id}
                        onClick={() => handleRescheduleTomorrow(item)}
                        className="h-9 rounded-xl font-black uppercase text-[10px] border-2"
                      >
                        +1 Day
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={updatingId === item.id}
                        onClick={() => handleMarkComplete(item)}
                        className="btn-3d-emerald h-9 px-3.5 rounded-xl text-white font-black uppercase text-[10px] border-0 gap-1"
                      >
                        {updatingId === item.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        Done
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Schedule Follow-up Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg rounded-3xl border-2">
          <DialogHeader>
            <DialogTitle className="text-lg font-black uppercase flex items-center gap-2">
              <CalendarClock className="h-5 w-5 text-indigo-600" /> Schedule Follow-up Reminder
            </DialogTitle>
            <DialogDescription className="font-bold text-xs">
              Set the next meeting/call date and reminder note.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSchedule} className="space-y-4">
            {!lockedClient && (
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase">Client *</Label>
                <select
                  required
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  className="w-full h-11 rounded-xl border-2 px-3 text-sm bg-white dark:bg-[#0b1324]"
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} — {c.businessName}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase">Follow-up Date *</Label>
                <Input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="h-11 rounded-xl border-2"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase">Time</Label>
                <Input
                  type="time"
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className="h-11 rounded-xl border-2"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase">Follow-up Mode</Label>
              <select
                value={meetingType}
                onChange={(e) => setMeetingType(e.target.value as any)}
                className="w-full h-11 rounded-xl border-2 px-3 text-sm bg-white dark:bg-[#0b1324]"
              >
                <option value="Call">Phone Call</option>
                <option value="In-Person">In-Person Meeting</option>
                <option value="WhatsApp">WhatsApp Follow-up</option>
                <option value="Video Meeting">Video Meeting</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase">Reminder Note *</Label>
              <Textarea
                required
                rows={3}
                value={reminderNote}
                onChange={(e) => setReminderNote(e.target.value)}
                placeholder="e.g. Demo billing software and confirm onboarding plan"
                className="rounded-xl border-2"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)} className="rounded-xl font-black uppercase text-xs">
                Cancel
              </Button>
              <Button type="submit" disabled={saving} className="btn-3d-primary rounded-xl text-white font-black uppercase text-xs border-0">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save Reminder'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
