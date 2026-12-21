'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { collection, doc, setDoc, updateDoc, addDoc, query, limit } from 'firebase/firestore';
import { useFirestore, useUser, useDoc, useCollection } from '@/firebase';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import {
  FileText,
  ShieldCheck,
  RotateCcw,
  Headphones,
  Save,
  Loader2,
  Send,
  ExternalLink,
  CheckCircle2,
  Clock,
  PhoneCall,
  Mail,
  Sparkles,
  MessageSquare,
} from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

export default function AdminSiteContentPage() {
  const db = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();

  const policiesRef = useMemo(() => (db ? doc(db, 'site_settings', 'policies') : null), [db]);
  const { data: livePolicies, loading: policiesLoading } = useDoc<any>(policiesRef);

  const contactRef = useMemo(() => (db ? doc(db, 'site_settings', 'contact_support') : null), [db]);
  const { data: liveContact } = useDoc<any>(contactRef);

  const ticketsRef = useMemo(
    () => (db ? query(collection(db, 'help_requests'), limit(150)) : null),
    [db]
  );
  const { data: rawTickets, loading: ticketsLoading } = useCollection<any>(ticketsRef);

  const [terms, setTerms] = useState('');
  const [privacy, setPrivacy] = useState('');
  const [returns, setReturns] = useState('');
  const [helpFaq, setHelpFaq] = useState('');

  const [supportPhone, setSupportPhone] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [supportHours, setSupportHours] = useState('');

  const [savingPolicies, setSavingPolicies] = useState(false);
  const [savingContact, setSavingContact] = useState(false);

  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<string, string>>({});
  const [savingTicketId, setSavingTicketId] = useState<string | null>(null);
  const [ticketFilter, setTicketFilter] = useState<'ALL' | 'New' | 'In Progress' | 'Resolved'>('ALL');

  useEffect(() => {
    if (livePolicies) {
      setTerms(livePolicies.terms || '');
      setPrivacy(livePolicies.privacy || '');
      setReturns(livePolicies.returns || '');
      setHelpFaq(livePolicies.helpFaq || '');
    }
  }, [livePolicies]);

  useEffect(() => {
    if (liveContact) {
      setSupportPhone(liveContact.supportPhone || '');
      setSupportEmail(liveContact.supportEmail || '');
      setSupportHours(liveContact.supportHours || '');
    }
  }, [liveContact]);

  const tickets = useMemo(() => {
    if (!rawTickets) return [];
    const sorted = [...rawTickets].sort(
      (a, b) => Date.parse(String(b.createdAt || '')) - Date.parse(String(a.createdAt || ''))
    );
    if (ticketFilter === 'ALL') return sorted;
    return sorted.filter((t) => (t.status || 'New') === ticketFilter);
  }, [rawTickets, ticketFilter]);

  const ticketStats = useMemo(() => {
    const list = rawTickets || [];
    return {
      total: list.length,
      open: list.filter((t: any) => !t.status || t.status === 'New').length,
      inProgress: list.filter((t: any) => t.status === 'In Progress').length,
      resolved: list.filter((t: any) => t.status === 'Resolved').length,
    };
  }, [rawTickets]);

  const handleSavePolicies = async () => {
    if (!db) return;
    setSavingPolicies(true);
    try {
      await setDoc(
        doc(db, 'site_settings', 'policies'),
        {
          terms: terms.trim(),
          privacy: privacy.trim(),
          returns: returns.trim(),
          helpFaq: helpFaq.trim(),
          updatedAt: new Date().toISOString(),
          updatedBy: user?.email || 'Admin',
        },
        { merge: true }
      );
      toast({
        title: 'सभी पॉलिसी ग्लोबली लाइव हो गईं!',
        description: 'Terms & Conditions, Privacy Policy, Returns और Help Center FAQ सभी यूजर्स के लिए तुरंत अपडेट हो गए हैं।',
      });
    } catch (err) {
      console.error('Failed to save policies:', err);
      toast({ title: 'Save Failed', description: 'Firestore write failed.', variant: 'destructive' });
    } finally {
      setSavingPolicies(false);
    }
  };

  const handleSaveContact = async () => {
    if (!db) return;
    setSavingContact(true);
    try {
      await setDoc(
        doc(db, 'site_settings', 'contact_support'),
        {
          supportPhone: supportPhone.trim(),
          supportEmail: supportEmail.trim(),
          supportHours: supportHours.trim(),
          updatedAt: new Date().toISOString(),
          updatedBy: user?.email || 'Admin',
        },
        { merge: true }
      );
      toast({
        title: 'हेल्प सेंटर कॉन्टैक्ट लाइव अपडेट हो गया!',
        description: 'Support Phone, Email और Timing पूरे प्लेटफॉर्म और Footer पर लाइव हो गए हैं।',
      });
    } catch (err) {
      console.error('Failed to save contact support:', err);
      toast({ title: 'Save Failed', variant: 'destructive' });
    } finally {
      setSavingContact(false);
    }
  };

  const handleReplyTicket = async (ticket: any) => {
    if (!db) return;
    const replyText = (replyDrafts[ticket.id] ?? ticket.adminReply ?? '').trim();
    const nextStatus = statusDrafts[ticket.id] || ticket.status || (replyText ? 'Resolved' : 'In Progress');

    setSavingTicketId(ticket.id);
    const nowIso = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'help_requests', ticket.id), {
        adminReply: replyText,
        status: nextStatus,
        repliedBy: user?.email || 'Admin',
        repliedAt: nowIso,
        updatedAt: nowIso,
      });

      if (ticket.userUid) {
        await addDoc(collection(db, 'notifications'), {
          userId: ticket.userUid,
          title: `Support Reply: ${ticket.subject || 'Help Ticket'}`,
          message: replyText
            ? `Support replied (${nextStatus}): ${replyText.slice(0, 140)}`
            : `Your support ticket status is now ${nextStatus}.`,
          unread: true,
          type: 'support',
          createdAt: nowIso,
        });
      }

      toast({
        title: 'टिकट अपडेट और रिप्लाई लाइव हो गया!',
        description: `${ticket.userName || 'User'} के Help Center में तुरंत दिख गया।`,
      });
    } catch (err) {
      console.error('Failed to update help ticket:', err);
      toast({ title: 'Update Failed', variant: 'destructive' });
    } finally {
      setSavingTicketId(null);
    }
  };

  return (
    <div className="space-y-8 pb-20 max-w-7xl mx-auto animate-in fade-in duration-500">
      <div className="box-3d-sky rounded-[36px] p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <Badge className="bg-sky-600 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-widest">
            GLOBAL LIVE CMS &amp; HELP DESK
          </Badge>
          <h1 className="text-3xl sm:text-5xl font-black text-slate-950 uppercase tracking-tight leading-none">
            Policies &amp; Help Center
          </h1>
          <p className="text-slate-700 font-bold text-sm sm:text-base max-w-2xl">
            यहां जो भी Terms &amp; Conditions, Privacy Policy, Refund Policy या Help Center रिप्लाई सेव करेंगे, वह तुरंत पूरी वेबसाइट पर लाइव दिखेगा।
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 shrink-0">
          <Button asChild variant="outline" className="h-11 rounded-2xl border-2 border-sky-200 bg-white font-black text-xs uppercase text-sky-900">
            <Link href="/terms">
              Live Terms <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-11 rounded-2xl border-2 border-emerald-200 bg-white font-black text-xs uppercase text-emerald-900">
            <Link href="/privacy">
              Live Privacy <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-11 rounded-2xl border-2 border-violet-200 bg-white font-black text-xs uppercase text-violet-900">
            <Link href="/help-center">
              Live Help Center <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="box-3d-sky rounded-3xl p-5 bg-white">
          <p className="text-[11px] font-black uppercase text-sky-700">Total Tickets</p>
          <p className="text-3xl font-black text-slate-950 mt-1">{ticketStats.total}</p>
        </div>
        <div className="box-3d-orange rounded-3xl p-5 bg-white">
          <p className="text-[11px] font-black uppercase text-orange-700">New / Pending</p>
          <p className="text-3xl font-black text-orange-950 mt-1">{ticketStats.open}</p>
        </div>
        <div className="box-3d-lavender rounded-3xl p-5 bg-white">
          <p className="text-[11px] font-black uppercase text-indigo-700">In Progress</p>
          <p className="text-3xl font-black text-indigo-950 mt-1">{ticketStats.inProgress}</p>
        </div>
        <div className="box-3d-emerald rounded-3xl p-5 bg-white">
          <p className="text-[11px] font-black uppercase text-emerald-700">Resolved Live</p>
          <p className="text-3xl font-black text-emerald-950 mt-1">{ticketStats.resolved}</p>
        </div>
      </div>

      <Tabs defaultValue="policies" className="w-full space-y-6">
        <TabsList className="bg-white border-2 border-sky-200 p-2 rounded-3xl h-auto grid grid-cols-1 sm:grid-cols-3 gap-2 shadow-sm">
          <TabsTrigger
            value="policies"
            className="rounded-2xl py-3.5 font-black uppercase text-xs tracking-wider data-[state=active]:bg-sky-600 data-[state=active]:text-white"
          >
            <FileText className="h-4 w-4 mr-2" /> Terms, Privacy &amp; Refunds
          </TabsTrigger>
          <TabsTrigger
            value="tickets"
            className="rounded-2xl py-3.5 font-black uppercase text-xs tracking-wider data-[state=active]:bg-emerald-600 data-[state=active]:text-white"
          >
            <MessageSquare className="h-4 w-4 mr-2" /> Live Help Requests ({ticketStats.open})
          </TabsTrigger>
          <TabsTrigger
            value="contact"
            className="rounded-2xl py-3.5 font-black uppercase text-xs tracking-wider data-[state=active]:bg-indigo-600 data-[state=active]:text-white"
          >
            <Headphones className="h-4 w-4 mr-2" /> Help Desk Contact &amp; FAQ
          </TabsTrigger>
        </TabsList>

        <TabsContent value="policies" className="space-y-6">
          {policiesLoading ? (
            <div className="py-20 text-center">
              <Loader2 className="h-10 w-10 animate-spin text-sky-600 mx-auto" />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card className="box-3d-sky rounded-[32px] border-2 bg-white overflow-hidden">
                  <CardHeader className="bg-sky-50/80 p-6 border-b-2 border-white">
                    <CardTitle className="text-lg font-black text-slate-950 uppercase flex items-center gap-2">
                      <FileText className="h-5 w-5 text-sky-600" /> Terms &amp; Conditions (नियम एवं शर्तें)
                    </CardTitle>
                    <CardDescription className="text-xs font-bold text-slate-600">
                      Live Page: /terms — सेव करते ही सभी यूजर्स को तुरंत दिखेगा
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-6">
                    <Textarea
                      value={terms}
                      onChange={(e) => setTerms(e.target.value)}
                      rows={10}
                      placeholder="1. Platform Terms...\n2. Agent Payout Rules..."
                      className="rounded-2xl border-2 border-sky-200 bg-white font-semibold text-slate-900 text-sm leading-relaxed"
                    />
                  </CardContent>
                </Card>

                <Card className="box-3d-emerald rounded-[32px] border-2 bg-white overflow-hidden">
                  <CardHeader className="bg-emerald-50/80 p-6 border-b-2 border-white">
                    <CardTitle className="text-lg font-black text-slate-950 uppercase flex items-center gap-2">
                      <ShieldCheck className="h-5 w-5 text-emerald-600" /> Privacy Policy (प्राइवेसी पॉलिसी)
                    </CardTitle>
                    <CardDescription className="text-xs font-bold text-slate-600">
                      Live Page: /privacy — डेटा सेफ्टी और KYC प्राइवेसी पॉलिसी
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-6">
                    <Textarea
                      value={privacy}
                      onChange={(e) => setPrivacy(e.target.value)}
                      rows={10}
                      placeholder="1. Data Protection...\n2. KYC Privacy..."
                      className="rounded-2xl border-2 border-emerald-200 bg-white font-semibold text-slate-900 text-sm leading-relaxed"
                    />
                  </CardContent>
                </Card>
              </div>

              <Card className="box-3d-orange rounded-[32px] border-2 bg-white overflow-hidden">
                <CardHeader className="bg-orange-50/80 p-6 border-b-2 border-white">
                  <CardTitle className="text-lg font-black text-slate-950 uppercase flex items-center gap-2">
                    <RotateCcw className="h-5 w-5 text-orange-600" /> Return &amp; Refund Policy (रिटर्न / रिफंड पॉलिसी)
                  </CardTitle>
                  <CardDescription className="text-xs font-bold text-slate-600">
                    Live Page: /returns — फीस और सब्सक्रिप्शन रिफंड नियम
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-6 space-y-5">
                  <Textarea
                    value={returns}
                    onChange={(e) => setReturns(e.target.value)}
                    rows={7}
                    placeholder="1. Payment Verification...\n2. Refund Timelines..."
                    className="rounded-2xl border-2 border-orange-200 bg-white font-semibold text-slate-900 text-sm leading-relaxed"
                  />
                  <Button
                    onClick={handleSavePolicies}
                    disabled={savingPolicies}
                    className="btn-3d-primary h-14 px-8 rounded-2xl text-white font-black uppercase tracking-wider text-sm"
                  >
                    {savingPolicies ? (
                      <Loader2 className="h-5 w-5 animate-spin mr-2" />
                    ) : (
                      <Save className="h-5 w-5 mr-2" />
                    )}
                    {savingPolicies ? 'Publishing Live to Cloud...' : 'Publish All Policies Live Now'}
                  </Button>
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>

        <TabsContent value="tickets" className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border-2 border-sky-200 shadow-sm">
            <p className="text-xs font-black uppercase text-slate-700 px-2">Filter Live Tickets:</p>
            <div className="flex flex-wrap gap-2">
              {(['ALL', 'New', 'In Progress', 'Resolved'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setTicketFilter(status)}
                  className={cn(
                    'px-4 py-2 rounded-xl text-xs font-black uppercase transition cursor-pointer',
                    ticketFilter === status
                      ? 'bg-sky-600 text-white shadow-md'
                      : 'bg-sky-50 text-sky-900 hover:bg-sky-100'
                  )}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          {ticketsLoading ? (
            <div className="py-16 text-center">
              <Loader2 className="h-10 w-10 animate-spin text-emerald-600 mx-auto" />
            </div>
          ) : tickets.length === 0 ? (
            <Card className="box-3d-sky rounded-[32px] p-12 text-center bg-white space-y-3">
              <Headphones className="h-12 w-12 text-sky-500 mx-auto" />
              <h3 className="text-xl font-black text-slate-900 uppercase">कोई सपोर्ट टिकट नहीं मिला</h3>
              <p className="text-sm font-bold text-slate-600">
                जब कोई Agent या User Help Center से टिकट भेजेगा, तो वह यहां लाइव दिखाई देगा।
              </p>
            </Card>
          ) : (
            <div className="grid gap-5">
              {tickets.map((ticket: any) => {
                const draftReply = replyDrafts[ticket.id] ?? ticket.adminReply ?? '';
                const draftStatus = statusDrafts[ticket.id] ?? ticket.status ?? 'New';
                return (
                  <Card key={ticket.id} className="box-3d-lavender rounded-[28px] border-2 bg-white overflow-hidden">
                    <CardContent className="p-6 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge className="bg-indigo-100 text-indigo-800 border-none font-black text-[10px] uppercase">
                              {ticket.category || 'Support'}
                            </Badge>
                            {ticket.referId && (
                              <Badge className="bg-amber-100 text-amber-900 border-none font-mono font-black text-[10px]">
                                ID: {ticket.referId}
                              </Badge>
                            )}
                            <span className="text-xs font-bold text-slate-500 flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" />
                              {ticket.createdAt
                                ? format(new Date(ticket.createdAt), 'dd MMM yyyy • hh:mm a')
                                : 'Just now'}
                            </span>
                          </div>
                          <h3 className="text-lg font-black text-slate-950">{ticket.subject}</h3>
                          <p className="text-xs font-bold text-slate-600">
                            From: <span className="text-slate-900">{ticket.userName || 'User'}</span> •{' '}
                            {ticket.userEmail || 'No email'} {ticket.userPhone ? `• ${ticket.userPhone}` : ''}
                          </p>
                        </div>

                        <Badge
                          className={cn(
                            'rounded-full px-4 py-1.5 font-black text-[11px] uppercase border-none',
                            ticket.status === 'Resolved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : ticket.status === 'In Progress'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-sky-100 text-sky-800'
                          )}
                        >
                          {ticket.status || 'New'}
                        </Badge>
                      </div>

                      <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-200 text-sm font-semibold text-slate-800 whitespace-pre-wrap">
                        {ticket.message}
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
                        <div className="lg:col-span-7 space-y-1.5">
                          <Label className="text-xs font-black uppercase text-slate-700">
                            Admin Live Reply (एजेंट को तुरंत दिखेगा)
                          </Label>
                          <Textarea
                            value={draftReply}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({ ...prev, [ticket.id]: e.target.value }))
                            }
                            rows={2}
                            placeholder="एजेंट या यूजर को जवाब लिखें..."
                            className="rounded-xl border-2 border-emerald-200 bg-white font-semibold text-sm"
                          />
                        </div>

                        <div className="lg:col-span-2 space-y-1.5">
                          <Label className="text-xs font-black uppercase text-slate-700">Status</Label>
                          <Select
                            value={draftStatus}
                            onValueChange={(val) =>
                              setStatusDrafts((prev) => ({ ...prev, [ticket.id]: val }))
                            }
                          >
                            <SelectTrigger className="h-12 rounded-xl border-2 border-sky-200 bg-white font-black text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="New">New</SelectItem>
                              <SelectItem value="In Progress">In Progress</SelectItem>
                              <SelectItem value="Resolved">Resolved</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="lg:col-span-3">
                          <Button
                            onClick={() => handleReplyTicket(ticket)}
                            disabled={savingTicketId === ticket.id}
                            className="btn-3d-emerald w-full h-12 rounded-xl text-white font-black uppercase text-xs"
                          >
                            {savingTicketId === ticket.id ? (
                              <Loader2 className="h-4 w-4 animate-spin mr-2" />
                            ) : (
                              <Send className="h-4 w-4 mr-2" />
                            )}
                            Send Live Reply
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="contact" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-5 box-3d-emerald rounded-[32px] border-2 bg-white overflow-hidden">
            <CardHeader className="bg-emerald-50/80 p-6 border-b-2 border-white">
              <CardTitle className="text-lg font-black text-slate-950 uppercase flex items-center gap-2">
                <PhoneCall className="h-5 w-5 text-emerald-600" /> Helpline Contact Details
              </CardTitle>
              <CardDescription className="text-xs font-bold text-slate-600">
                Footer और Help Center दोनों जगह लाइव अपडेट होगा
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
                  <PhoneCall className="h-3.5 w-3.5 text-emerald-600" /> Support Phone Number
                </Label>
                <Input
                  value={supportPhone}
                  onChange={(e) => setSupportPhone(e.target.value)}
                  placeholder="+91 98XXX XXXXX"
                  className="h-12 rounded-xl border-2 border-emerald-200 font-bold"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-sky-600" /> Support Email
                </Label>
                <Input
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  placeholder="support@jobconnectpro.in"
                  className="h-12 rounded-xl border-2 border-sky-200 font-bold"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-indigo-600" /> Working Hours
                </Label>
                <Input
                  value={supportHours}
                  onChange={(e) => setSupportHours(e.target.value)}
                  placeholder="Mon–Sat, 9:00 AM – 7:00 PM IST"
                  className="h-12 rounded-xl border-2 border-indigo-200 font-bold"
                />
              </div>
              <Button
                onClick={handleSaveContact}
                disabled={savingContact}
                className="btn-3d-emerald w-full h-12 rounded-xl text-white font-black uppercase text-xs"
              >
                {savingContact ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <CheckCircle2 className="h-4 w-4 mr-2" />}
                Save Live Contact Info
              </Button>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7 box-3d-orange rounded-[32px] border-2 bg-white overflow-hidden">
            <CardHeader className="bg-orange-50/80 p-6 border-b-2 border-white">
              <CardTitle className="text-lg font-black text-slate-950 uppercase flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-orange-600" /> Help Center FAQs &amp; Instructions
              </CardTitle>
              <CardDescription className="text-xs font-bold text-slate-600">
                हर लाइन Help Center पर एक अलग हेल्प कार्ड के रूप में लाइव दिखेगी
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 space-y-4">
              <Textarea
                value={helpFaq}
                onChange={(e) => setHelpFaq(e.target.value)}
                rows={9}
                placeholder="1. विड्रॉल कितने समय में आता है? — एडमिन अप्रूवल के 2–4 घंटे में।\n2. KYC कैसे वेरिफाई करें? — ..."
                className="rounded-2xl border-2 border-orange-200 bg-white font-semibold text-sm leading-relaxed"
              />
              <Button
                onClick={handleSavePolicies}
                disabled={savingPolicies}
                className="btn-3d-primary h-12 px-8 rounded-xl text-white font-black uppercase text-xs"
              >
                {savingPolicies ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                Publish Live FAQ Guide
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
