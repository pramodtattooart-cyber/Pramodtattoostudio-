'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { collection, doc, addDoc, query, where, limit } from 'firebase/firestore';
import { useFirestore, useUser, useDoc, useCollection } from '@/firebase';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import {
  Headphones,
  Send,
  PhoneCall,
  Mail,
  Clock,
  CheckCircle2,
  MessageSquare,
  HelpCircle,
  Loader2,
  ShieldCheck,
  FileText,
  Sparkles,
  LogIn,
} from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

const TICKET_CATEGORIES = [
  'Payment & Payout',
  'Job & Training',
  'KYC & Verification',
  'Refer ID & Vendors',
  'Technical Issue',
  'Other',
];

export default function HelpCenterPage() {
  const db = useFirestore();
  const { user, loading: authLoading } = useUser();
  const { toast } = useToast();

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('Payment & Payout');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const contactRef = useMemo(() => (db ? doc(db, 'site_settings', 'contact_support') : null), [db]);
  const { data: contactConfig } = useDoc<{
    supportPhone?: string;
    supportEmail?: string;
    supportHours?: string;
  }>(contactRef);

  const policyRef = useMemo(() => (db ? doc(db, 'site_settings', 'policies') : null), [db]);
  const { data: policyConfig } = useDoc<{ helpFaq?: string }>(policyRef);

  const profileRef = useMemo(() => (db && user ? doc(db, 'candidates', user.uid) : null), [db, user]);
  const { data: profile } = useDoc<any>(profileRef);

  const myTicketsQuery = useMemo(
    () => (db && user ? query(collection(db, 'help_requests'), where('userUid', '==', user.uid), limit(50)) : null),
    [db, user]
  );
  const { data: rawTickets, loading: ticketsLoading } = useCollection<any>(myTicketsQuery);

  const myTickets = useMemo(() => {
    if (!rawTickets) return [];
    return [...rawTickets].sort(
      (a, b) => Date.parse(String(b.createdAt || '')) - Date.parse(String(a.createdAt || ''))
    );
  }, [rawTickets]);

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !user) {
      toast({
        title: 'लॉगिन ज़रूरी है',
        description: 'सपोर्ट टिकट भेजने के लिए कृपया पहले लॉगिन करें।',
        variant: 'destructive',
      });
      return;
    }

    const cleanSubject = subject.trim();
    const cleanMessage = message.trim();
    if (!cleanSubject || !cleanMessage) {
      toast({
        title: 'कृपया विवरण भरें',
        description: 'सब्जेक्ट और मैसेज दोनों लिखना जरूरी है।',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);
    const nowIso = new Date().toISOString();
    try {
      await addDoc(collection(db, 'help_requests'), {
        userUid: user.uid,
        userName: profile?.name || user.displayName || 'Registered Agent',
        userEmail: user.email || profile?.email || '',
        userPhone: profile?.phone || '',
        userRole: profile?.role || 'agent',
        referId: profile?.referralId || profile?.candidateId || '',
        category,
        subject: cleanSubject,
        message: cleanMessage,
        status: 'New',
        adminReply: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      setSubject('');
      setMessage('');
      toast({
        title: 'सपोर्ट टिकट लाइव सबमिट हो गया!',
        description: 'आपका सवाल एडमिन हेल्प डेस्क पर पहुंच गया है। रिप्लाई यहीं लाइव दिखेगा।',
      });
    } catch (err) {
      console.error('Failed to create help request:', err);
      toast({
        title: 'सबमिट नहीं हो सका',
        description: 'कृपया दोबारा प्रयास करें।',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const faqLines = useMemo(() => {
    const raw = (policyConfig?.helpFaq || '').trim();
    if (!raw) {
      return [
        '1. पेमेंट या विड्रॉल में दिक्कत आए तो अपना UTR / Transaction ID टिकट में जरूर लिखें।',
        '2. ट्रेनिंग और KYC अप्रूवल स्टेटस आपके डैशबोर्ड पर लाइव अपडेट होता है।',
        '3. Refer ID से जुड़े किसी भी वेंडर सिंक सवाल के लिए Refer ID & Vendors कैटेगरी चुनें।',
      ];
    }
    return raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
  }, [policyConfig?.helpFaq]);

  const phone = (contactConfig?.supportPhone || '').trim();
  const email = (contactConfig?.supportEmail || '').trim();
  const hours = (contactConfig?.supportHours || '').trim();

  return (
    <div className="space-y-8 pb-16 max-w-7xl mx-auto animate-in fade-in duration-500">
      <div className="box-3d-sky rounded-[36px] p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-sky-600 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-widest shadow-sm">
              LIVE CLOUD HELP DESK
            </Badge>
            <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-200 px-3 py-1 rounded-full font-black text-[10px] uppercase">
              24x7 Real-Time Sync
            </Badge>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black text-slate-950 uppercase tracking-tight leading-none">
            Help &amp; Support Center
          </h1>
          <p className="text-slate-700 font-bold text-sm sm:text-base max-w-2xl">
            हेल्प सेंटर — सीधे सपोर्ट टीम को टिकट भेजें और लाइव रिप्लाई पाएं।
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 shrink-0">
          {phone && (
            <a
              href={`tel:${phone.replace(/[^\d+]/g, '')}`}
              className="flex items-center gap-3 p-4 rounded-2xl bg-white border-2 border-emerald-200 shadow-sm hover:-translate-y-0.5 transition"
            >
              <div className="h-11 w-11 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <PhoneCall className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase text-emerald-700">Live Helpline</p>
                <p className="text-sm font-black text-slate-950">{phone}</p>
              </div>
            </a>
          )}
          {email && (
            <a
              href={`mailto:${email}`}
              className="flex items-center gap-3 p-4 rounded-2xl bg-white border-2 border-sky-200 shadow-sm hover:-translate-y-0.5 transition"
            >
              <div className="h-11 w-11 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                <Mail className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase text-sky-700">Support Email</p>
                <p className="text-sm font-black text-slate-950 truncate">{email}</p>
              </div>
            </a>
          )}
          {hours && (
            <div className="sm:col-span-2 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/90 border border-sky-200 text-xs font-extrabold text-slate-700">
              <Clock className="h-4 w-4 text-indigo-600 shrink-0" />
              <span>Support Hours: {hours}</span>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-6">
          <Card className="box-3d-lavender rounded-[32px] border-2 bg-white overflow-hidden">
            <CardHeader className="bg-gradient-to-r from-indigo-50 via-sky-50 to-purple-50 p-6 sm:p-8 border-b-2 border-white">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-indigo-600 to-sky-500 text-white flex items-center justify-center shadow-lg border-2 border-white">
                  <Headphones className="h-6 w-6" />
                </div>
                <div>
                  <CardTitle className="text-xl sm:text-2xl font-black text-slate-950 uppercase">
                    Raise Support Ticket
                  </CardTitle>
                  <CardDescription className="text-xs sm:text-sm font-bold text-slate-600">
                    अपनी समस्या लिखें — तुरंत लाइव सपोर्ट टिकट बन जाएगा
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-6 sm:p-8 bg-white">
              {authLoading ? (
                <div className="py-12 flex items-center justify-center">
                  <Loader2 className="h-8 w-8 animate-spin text-sky-600" />
                </div>
              ) : !user ? (
                <div className="p-8 rounded-3xl bg-sky-50 border-2 border-sky-200 text-center space-y-4">
                  <LogIn className="h-10 w-10 text-sky-600 mx-auto" />
                  <h3 className="text-xl font-black text-slate-950">टिकट भेजने के लिए लॉगिन करें</h3>
                  <p className="text-sm font-bold text-slate-600">
                    लॉगिन करने के बाद आप अपने सभी सपोर्ट टिकट और रिप्लाई लाइव ट्रैक कर सकते हैं।
                  </p>
                  <Button asChild className="btn-3d-primary h-12 px-8 rounded-2xl text-white font-black uppercase text-xs">
                    <Link href="/login">Sign In / लॉगिन करें</Link>
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleSubmitTicket} className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-xs font-black uppercase tracking-wider text-slate-700">
                        Issue Category *
                      </Label>
                      <Select value={category} onValueChange={setCategory}>
                        <SelectTrigger className="h-13 rounded-2xl border-2 border-sky-200 bg-sky-50/40 font-black text-slate-900">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {TICKET_CATEGORIES.map((cat) => (
                            <SelectItem key={cat} value={cat} className="font-bold">
                              {cat}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label className="text-xs font-black uppercase tracking-wider text-slate-700">
                        Your Account / Refer ID
                      </Label>
                      <Input
                        readOnly
                        value={
                          profile?.referralId
                            ? `${profile.name || user.displayName || 'Agent'} (${profile.referralId})`
                            : user.email || user.uid
                        }
                        className="h-13 rounded-2xl border-2 border-slate-200 bg-slate-50 font-bold text-slate-700"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-black uppercase tracking-wider text-slate-700">
                      Subject / विषय *
                    </Label>
                    <Input
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="उदाहरण: ट्रेनिंग फीस पेमेंट या विड्रॉल अपडेट के बारे में"
                      maxLength={140}
                      required
                      className="h-13 rounded-2xl border-2 border-sky-200 bg-white font-bold text-slate-950"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-black uppercase tracking-wider text-slate-700">
                      Full Details / पूरा विवरण *
                    </Label>
                    <Textarea
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="कृपया अपनी समस्या विस्तार से लिखें (यदि पेमेंट से जुड़ा हो तो Transaction ID / UTR लिखें)..."
                      rows={5}
                      maxLength={2000}
                      required
                      className="rounded-2xl border-2 border-sky-200 bg-white font-semibold text-slate-900 text-base"
                    />
                  </div>

                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    className="btn-3d-primary w-full h-14 rounded-2xl text-white font-black uppercase tracking-wider text-sm"
                  >
                    {isSubmitting ? (
                      <Loader2 className="h-5 w-5 animate-spin mr-2" />
                    ) : (
                      <Send className="h-5 w-5 mr-2" />
                    )}
                    {isSubmitting ? 'Submitting Live Ticket...' : 'Submit Live Support Ticket'}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>

          {user && (
            <Card className="box-3d-emerald rounded-[32px] border-2 bg-white overflow-hidden">
              <CardHeader className="bg-gradient-to-r from-emerald-50 via-teal-50 to-sky-50 p-6 sm:p-8 border-b-2 border-white flex flex-row items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-xl font-black text-slate-950 uppercase flex items-center gap-2">
                    <MessageSquare className="h-5 w-5 text-emerald-600" /> My Support Tickets
                  </CardTitle>
                  <CardDescription className="text-xs font-bold text-slate-600 mt-1">
                    सपोर्ट टीम का रिप्लाई और स्टेटस यहां रियल-टाइम में अपडेट होगा
                  </CardDescription>
                </div>
                <Badge className="bg-emerald-600 text-white font-black px-3.5 py-1 rounded-full">
                  {myTickets.length} Total
                </Badge>
              </CardHeader>
              <CardContent className="p-6 space-y-4 bg-white">
                {ticketsLoading ? (
                  <div className="py-10 text-center">
                    <Loader2 className="h-8 w-8 animate-spin text-emerald-600 mx-auto" />
                  </div>
                ) : myTickets.length === 0 ? (
                  <div className="p-10 text-center rounded-2xl bg-slate-50 border-2 border-dashed border-slate-200 space-y-2">
                    <HelpCircle className="h-10 w-10 text-slate-400 mx-auto" />
                    <p className="font-black text-slate-700 text-sm uppercase">अभी कोई सपोर्ट टिकट नहीं है</p>
                    <p className="text-xs font-bold text-slate-500">
                      ऊपर फॉर्म भरकर अपना पहला सपोर्ट टिकट भेजें।
                    </p>
                  </div>
                ) : (
                  myTickets.map((ticket: any) => {
                    const isResolved = ticket.status === 'Resolved';
                    const isInProgress = ticket.status === 'In Progress';
                    return (
                      <div
                        key={ticket.id}
                        className="p-5 rounded-2xl border-2 border-slate-200 bg-gradient-to-br from-white to-sky-50/40 space-y-3 shadow-sm"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2 mb-1">
                              <Badge className="bg-sky-100 text-sky-800 border-none font-black text-[10px] uppercase">
                                {ticket.category || 'Support'}
                              </Badge>
                              <span className="text-[11px] font-bold text-slate-500">
                                {ticket.createdAt
                                  ? format(new Date(ticket.createdAt), 'dd MMM yyyy • hh:mm a')
                                  : ''}
                              </span>
                            </div>
                            <h4 className="text-base font-black text-slate-950">{ticket.subject}</h4>
                          </div>
                          <Badge
                            className={cn(
                              'rounded-full px-3 py-1 font-black text-[10px] uppercase border-none',
                              isResolved
                                ? 'bg-emerald-100 text-emerald-800'
                                : isInProgress
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-blue-100 text-blue-800'
                            )}
                          >
                            {ticket.status || 'New'}
                          </Badge>
                        </div>

                        <p className="text-sm font-semibold text-slate-700 whitespace-pre-wrap leading-relaxed">
                          {ticket.message}
                        </p>

                        {ticket.adminReply ? (
                          <div className="p-4 rounded-2xl bg-emerald-50 border-2 border-emerald-200 space-y-1.5">
                            <div className="flex items-center gap-2 text-xs font-black uppercase text-emerald-800">
                              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                              <span>Support Desk Reply</span>
                              {ticket.repliedAt && (
                                <span className="text-[10px] font-bold text-emerald-700 ml-auto">
                                  {format(new Date(ticket.repliedAt), 'dd MMM, hh:mm a')}
                                </span>
                              )}
                            </div>
                            <p className="text-sm font-bold text-emerald-950 whitespace-pre-wrap">
                              {ticket.adminReply}
                            </p>
                          </div>
                        ) : (
                          <p className="text-xs font-bold text-amber-700 flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5" /> सपोर्ट टीम के रिप्लाई का इंतजार है...
                          </p>
                        )}
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          )}
        </div>

        <div className="lg:col-span-5 space-y-6">
          <Card className="box-3d-orange rounded-[32px] border-2 bg-white overflow-hidden">
            <CardHeader className="bg-gradient-to-r from-amber-50 via-orange-50 to-rose-50 p-6 sm:p-8 border-b-2 border-white">
              <CardTitle className="text-xl font-black text-slate-950 uppercase flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-orange-600" /> Help Guide &amp; FAQs
              </CardTitle>
              <CardDescription className="text-xs font-bold text-slate-600">
                जरूरी जानकारी और सामान्य सवाल
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 space-y-3 bg-white">
              {faqLines.map((line, i) => (
                <div
                  key={i}
                  className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 text-sm font-bold text-slate-800 leading-relaxed"
                >
                  {line}
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="box-3d-sky rounded-[32px] border-2 bg-white p-6 space-y-4">
            <h3 className="text-lg font-black text-slate-950 uppercase">Official Live Policies</h3>
            <div className="grid gap-3">
              <Link
                href="/terms"
                className="flex items-center justify-between p-4 rounded-2xl bg-sky-50 hover:bg-sky-100 border-2 border-sky-200 transition"
              >
                <span className="flex items-center gap-3 font-black text-sm text-sky-950">
                  <FileText className="h-5 w-5 text-sky-600" /> Terms &amp; Conditions
                </span>
                <span className="text-xs font-black text-sky-700 uppercase">View Live →</span>
              </Link>
              <Link
                href="/privacy"
                className="flex items-center justify-between p-4 rounded-2xl bg-emerald-50 hover:bg-emerald-100 border-2 border-emerald-200 transition"
              >
                <span className="flex items-center gap-3 font-black text-sm text-emerald-950">
                  <ShieldCheck className="h-5 w-5 text-emerald-600" /> Privacy Policy
                </span>
                <span className="text-xs font-black text-emerald-700 uppercase">View Live →</span>
              </Link>
              <Link
                href="/returns"
                className="flex items-center justify-between p-4 rounded-2xl bg-orange-50 hover:bg-orange-100 border-2 border-orange-200 transition"
              >
                <span className="flex items-center gap-3 font-black text-sm text-orange-950">
                  <HelpCircle className="h-5 w-5 text-orange-600" /> Return &amp; Refund Policy
                </span>
                <span className="text-xs font-black text-orange-700 uppercase">View Live →</span>
              </Link>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
