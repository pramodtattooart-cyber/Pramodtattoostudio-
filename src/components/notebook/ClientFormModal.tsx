'use client';

import { useState, useEffect, useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  User,
  Building2,
  CalendarClock,
  MessageSquareText,
  Mic,
  MicOff,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Copy,
} from 'lucide-react';
import {
  ALL_CLIENT_STATUSES,
  BUSINESS_CATEGORIES,
  BUSINESS_TYPES,
  CLIENT_STATUS_CONFIG,
  CONTACT_SOURCES,
  getTodayIsoDate,
  normalizeMobile,
} from './notebook-constants';
import {
  checkDuplicateMobileForVendor,
  createNotebookClient,
  updateNotebookClient,
} from '@/lib/notebook-service';
import type { NotebookClient, NotebookClientFormValues, NotebookClientStatus } from '@/types/notebook';
import { useToast } from '@/hooks/use-toast';

interface ClientFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingClient?: NotebookClient | null;
  vendorProfile: { name: string; email: string; referralId?: string };
  onSaved?: (clientId: string) => void;
}

const getDefaultValues = (staffName: string): NotebookClientFormValues => ({
  fullName: '',
  mobile: '',
  whatsapp: '',
  email: '',
  businessName: '',
  businessCategory: BUSINESS_CATEGORIES[0],
  businessType: BUSINESS_TYPES[0],
  fullAddress: '',
  city: '',
  district: '',
  state: '',
  country: 'India',
  pinCode: '',
  meetingDate: getTodayIsoDate(),
  meetingTime: '11:00',
  contactSource: CONTACT_SOURCES[0],
  assignedStaff: staffName || '',
  nextFollowUpDate: '',
  nextFollowUpTime: '11:00',
  discussedSummary: '',
  clientRequirements: '',
  interestedServices: '',
  budget: '',
  customerFeedback: '',
  specialInstructions: '',
  additionalNotes: '',
  status: 'NEW',
});

export function ClientFormModal({
  open,
  onOpenChange,
  editingClient,
  vendorProfile,
  onSaved,
}: ClientFormModalProps) {
  const { toast } = useToast();
  const [form, setForm] = useState<NotebookClientFormValues>(() => getDefaultValues(vendorProfile.name));
  const [activeSection, setActiveSection] = useState<'personal' | 'business' | 'meeting' | 'conversation'>('personal');
  const [submitting, setSubmitting] = useState(false);
  const [duplicateClient, setDuplicateClient] = useState<NotebookClient | null>(null);
  const [checkingDuplicate, setCheckingDuplicate] = useState(false);

  // Quick inline Hindi/English dictation inside Conversation Details
  const [dictatingField, setDictatingField] = useState<keyof NotebookClientFormValues | null>(null);
  const [dictationLang, setDictationLang] = useState<'hi-IN' | 'en-IN'>('hi-IN');
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    if (!open) {
      stopDictation();
      return;
    }
    if (editingClient) {
      setForm({
        fullName: editingClient.fullName || '',
        mobile: editingClient.mobile || '',
        whatsapp: editingClient.whatsapp || '',
        email: editingClient.email || '',
        businessName: editingClient.businessName || '',
        businessCategory: editingClient.businessCategory || BUSINESS_CATEGORIES[0],
        businessType: editingClient.businessType || BUSINESS_TYPES[0],
        fullAddress: editingClient.fullAddress || '',
        city: editingClient.city || '',
        district: editingClient.district || '',
        state: editingClient.state || '',
        country: editingClient.country || 'India',
        pinCode: editingClient.pinCode || '',
        meetingDate: editingClient.meetingDate || '',
        meetingTime: editingClient.meetingTime || '',
        contactSource: editingClient.contactSource || CONTACT_SOURCES[0],
        assignedStaff: editingClient.assignedStaff || vendorProfile.name || '',
        nextFollowUpDate: editingClient.nextFollowUpDate || '',
        nextFollowUpTime: editingClient.nextFollowUpTime || '',
        discussedSummary: editingClient.discussedSummary || '',
        clientRequirements: editingClient.clientRequirements || '',
        interestedServices: editingClient.interestedServices || '',
        budget: editingClient.budget || '',
        customerFeedback: editingClient.customerFeedback || '',
        specialInstructions: editingClient.specialInstructions || '',
        additionalNotes: editingClient.additionalNotes || '',
        status: editingClient.status || 'NEW',
      });
    } else {
      setForm(getDefaultValues(vendorProfile.name));
    }
    setActiveSection('personal');
    setDuplicateClient(null);
  }, [open, editingClient, vendorProfile.name]);

  // Live duplicate mobile check (debounced)
  useEffect(() => {
    if (!open) return;
    const norm = normalizeMobile(form.mobile);
    if (norm.length < 10) {
      setDuplicateClient(null);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      setCheckingDuplicate(true);
      try {
        const dup = await checkDuplicateMobileForVendor(norm, editingClient?.id);
        if (active) setDuplicateClient(dup);
      } catch {
        if (active) setDuplicateClient(null);
      } finally {
        if (active) setCheckingDuplicate(false);
      }
    }, 450);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [form.mobile, open, editingClient?.id]);

  const stopDictation = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setDictatingField(null);
  };

  const toggleDictation = (field: keyof NotebookClientFormValues) => {
    if (dictatingField === field) {
      stopDictation();
      return;
    }
    stopDictation();
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      toast({
        variant: 'destructive',
        title: 'Voice Input Not Supported',
        description: 'Please use Chrome or Edge browser for Hindi/English speech-to-text.',
      });
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = dictationLang;
    recognition.continuous = true;
    recognition.interimResults = false;

    recognition.onresult = (event: any) => {
      let appended = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          appended += event.results[i][0].transcript + ' ';
        }
      }
      if (appended.trim()) {
        setForm((prev) => ({
          ...prev,
          [field]: prev[field] ? `${prev[field]} ${appended.trim()}` : appended.trim(),
        }));
      }
    };

    recognition.onerror = () => {
      stopDictation();
    };
    recognition.onend = () => {
      setDictatingField(null);
    };

    recognitionRef.current = recognition;
    setDictatingField(field);
    recognition.start();
  };

  const updateField = <K extends keyof NotebookClientFormValues>(
    key: K,
    value: NotebookClientFormValues[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    stopDictation();

    if (!form.fullName.trim() || !form.mobile.trim() || !form.businessName.trim()) {
      toast({
        variant: 'destructive',
        title: 'Required Details Missing',
        description: 'Full Name, Mobile Number, and Business Name are required.',
      });
      setActiveSection(!form.fullName.trim() || !form.mobile.trim() ? 'personal' : 'business');
      return;
    }

    if (duplicateClient) {
      toast({
        variant: 'destructive',
        title: 'Duplicate Mobile Detected',
        description: `Mobile ${duplicateClient.mobile} is already registered to "${duplicateClient.fullName}" (${duplicateClient.businessName}).`,
      });
      setActiveSection('personal');
      return;
    }

    setSubmitting(true);
    try {
      if (editingClient) {
        await updateNotebookClient(editingClient.id, form, vendorProfile.name, editingClient.status);
        toast({
          title: 'Client Record Updated',
          description: `${form.fullName} (${form.businessName}) saved successfully.`,
        });
        onSaved?.(editingClient.id);
      } else {
        const newId = await createNotebookClient(form, vendorProfile);
        toast({
          title: 'New Client Added to Notebook',
          description: `${form.fullName} (${form.businessName}) has been recorded with live CRM tracking.`,
        });
        onSaved?.(newId);
      }
      onOpenChange(false);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Could Not Save Client',
        description: err?.message || 'Please check the form inputs and try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const sections = [
    { id: 'personal', label: '1. Personal', icon: User },
    { id: 'business', label: '2. Business', icon: Building2 },
    { id: 'meeting', label: '3. Meeting', icon: CalendarClock },
    { id: 'conversation', label: '4. Conversation', icon: MessageSquareText },
  ] as const;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto p-0 rounded-3xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0b1324]">
        <DialogHeader className="p-6 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 text-white rounded-t-3xl">
          <DialogTitle className="text-xl sm:text-2xl font-black uppercase tracking-tight">
            {editingClient ? `Edit Client: ${editingClient.fullName}` : 'Add New Client to Business Notebook'}
          </DialogTitle>
          <DialogDescription className="text-blue-100 font-bold text-xs sm:text-sm">
            Complete Personal, Business, Meeting &amp; Conversation CRM Record (Duplicate mobile protected)
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-6">
          {/* Section Switcher Tabs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {sections.map((sec) => {
              const Icon = sec.icon;
              const active = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSection(sec.id)}
                  className={`flex items-center justify-center gap-2 px-3 py-3 rounded-2xl text-xs font-black uppercase tracking-wider transition-all ${
                    active
                      ? 'sidebar-3d-box-active text-white'
                      : 'sidebar-3d-box text-slate-800 dark:text-slate-100'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{sec.label}</span>
                </button>
              );
            })}
          </div>

          {/* SECTION 1: PERSONAL DETAILS */}
          {activeSection === 'personal' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">
                    Full Name *
                  </Label>
                  <Input
                    required
                    value={form.fullName}
                    onChange={(e) => updateField('fullName', e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    className="h-12 rounded-xl border-2"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200 flex items-center justify-between">
                    <span>Mobile Number *</span>
                    {checkingDuplicate && (
                      <span className="text-[10px] text-indigo-600 flex items-center gap-1">
                        <Loader2 className="h-3 w-3 animate-spin" /> Checking...
                      </span>
                    )}
                  </Label>
                  <Input
                    required
                    value={form.mobile}
                    onChange={(e) => updateField('mobile', e.target.value)}
                    placeholder="10-digit mobile number"
                    className="h-12 rounded-xl border-2"
                  />
                  {duplicateClient && (
                    <div className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200 text-xs font-bold">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>
                        Duplicate found: <strong>{duplicateClient.fullName}</strong> ({duplicateClient.businessName}) already uses this number.
                      </span>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">
                      WhatsApp Number
                    </Label>
                    <button
                      type="button"
                      onClick={() => updateField('whatsapp', form.mobile)}
                      className="text-[10px] font-black uppercase text-emerald-600 hover:underline flex items-center gap-1"
                    >
                      <Copy className="h-3 w-3" /> Same as Mobile
                    </button>
                  </div>
                  <Input
                    value={form.whatsapp}
                    onChange={(e) => updateField('whatsapp', e.target.value)}
                    placeholder="WhatsApp number"
                    className="h-12 rounded-xl border-2"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">
                    Email Address
                  </Label>
                  <Input
                    type="email"
                    value={form.email}
                    onChange={(e) => updateField('email', e.target.value)}
                    placeholder="client@business.com"
                    className="h-12 rounded-xl border-2"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">
                  Client Status
                </Label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {ALL_CLIENT_STATUSES.map((st) => {
                    const cfg = CLIENT_STATUS_CONFIG[st];
                    const selected = form.status === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => updateField('status', st as NotebookClientStatus)}
                        className={`px-3 py-2.5 rounded-xl text-[11px] font-black uppercase border-2 transition-all flex items-center justify-center gap-1.5 ${
                          selected
                            ? `${cfg.badgeClass} ring-2 ring-offset-2 ring-indigo-500 scale-[1.02]`
                            : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                        }`}
                      >
                        {cfg.showTick && <CheckCircle2 className="h-3.5 w-3.5" />}
                        <span>{cfg.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 2: BUSINESS DETAILS */}
          {activeSection === 'business' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">
                  Business / Shop Name *
                </Label>
                <Input
                  required
                  value={form.businessName}
                  onChange={(e) => updateField('businessName', e.target.value)}
                  placeholder="e.g. Sharma Electronics & Billing Mart"
                  className="h-12 rounded-xl border-2"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">
                  Business Category
                </Label>
                <select
                  value={form.businessCategory}
                  onChange={(e) => updateField('businessCategory', e.target.value)}
                  className="w-full h-12 rounded-xl border-2 border-slate-200 dark:border-slate-700 px-3 text-sm bg-white dark:bg-[#0b1324]"
                >
                  {BUSINESS_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">
                  Business Type
                </Label>
                <select
                  value={form.businessType}
                  onChange={(e) => updateField('businessType', e.target.value)}
                  className="w-full h-12 rounded-xl border-2 border-slate-200 dark:border-slate-700 px-3 text-sm bg-white dark:bg-[#0b1324]"
                >
                  {BUSINESS_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">
                  Full Business Address
                </Label>
                <Textarea
                  rows={2}
                  value={form.fullAddress}
                  onChange={(e) => updateField('fullAddress', e.target.value)}
                  placeholder="Shop No., Market, Street, Landmark..."
                  className="rounded-xl border-2"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">City</Label>
                <Input
                  value={form.city}
                  onChange={(e) => updateField('city', e.target.value)}
                  placeholder="City"
                  className="h-11 rounded-xl border-2"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">District</Label>
                <Input
                  value={form.district}
                  onChange={(e) => updateField('district', e.target.value)}
                  placeholder="District"
                  className="h-11 rounded-xl border-2"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">State</Label>
                <Input
                  value={form.state}
                  onChange={(e) => updateField('state', e.target.value)}
                  placeholder="State"
                  className="h-11 rounded-xl border-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">Country</Label>
                  <Input
                    value={form.country}
                    onChange={(e) => updateField('country', e.target.value)}
                    placeholder="India"
                    className="h-11 rounded-xl border-2"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">PIN Code</Label>
                  <Input
                    value={form.pinCode}
                    onChange={(e) => updateField('pinCode', e.target.value)}
                    placeholder="e.g. 110001"
                    className="h-11 rounded-xl border-2"
                  />
                </div>
              </div>
            </div>
          )}

          {/* SECTION 3: MEETING DETAILS */}
          {activeSection === 'meeting' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">
                  Meeting Date
                </Label>
                <Input
                  type="date"
                  value={form.meetingDate}
                  onChange={(e) => updateField('meetingDate', e.target.value)}
                  className="h-12 rounded-xl border-2"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">
                  Meeting Time
                </Label>
                <Input
                  type="time"
                  value={form.meetingTime}
                  onChange={(e) => updateField('meetingTime', e.target.value)}
                  className="h-12 rounded-xl border-2"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">
                  Contact Source
                </Label>
                <select
                  value={form.contactSource}
                  onChange={(e) => updateField('contactSource', e.target.value)}
                  className="w-full h-12 rounded-xl border-2 border-slate-200 dark:border-slate-700 px-3 text-sm bg-white dark:bg-[#0b1324]"
                >
                  {CONTACT_SOURCES.map((src) => (
                    <option key={src} value={src}>
                      {src}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">
                  Assigned Staff
                </Label>
                <Input
                  value={form.assignedStaff}
                  onChange={(e) => updateField('assignedStaff', e.target.value)}
                  placeholder="Field agent / staff name"
                  className="h-12 rounded-xl border-2"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-purple-700 dark:text-purple-300">
                  Next Follow-up Date
                </Label>
                <Input
                  type="date"
                  value={form.nextFollowUpDate}
                  onChange={(e) => updateField('nextFollowUpDate', e.target.value)}
                  className="h-12 rounded-xl border-2 border-purple-300 dark:border-purple-700"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-purple-700 dark:text-purple-300">
                  Next Follow-up Time
                </Label>
                <Input
                  type="time"
                  value={form.nextFollowUpTime}
                  onChange={(e) => updateField('nextFollowUpTime', e.target.value)}
                  className="h-12 rounded-xl border-2 border-purple-300 dark:border-purple-700"
                />
              </div>
            </div>
          )}

          {/* SECTION 4: CONVERSATION DETAILS */}
          {activeSection === 'conversation' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800">
                <span className="text-xs font-black text-indigo-900 dark:text-indigo-200">
                  Speak-to-Text Language (बोलकर नोट्स लिखें):
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDictationLang('hi-IN')}
                    className={`px-3 py-1 rounded-xl text-xs font-black ${
                      dictationLang === 'hi-IN'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border'
                    }`}
                  >
                    हिंदी (Hindi)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDictationLang('en-IN')}
                    className={`px-3 py-1 rounded-xl text-xs font-black ${
                      dictationLang === 'en-IN'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border'
                    }`}
                  >
                    English (India)
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">
                    What was discussed? (क्या बात हुई?)
                  </Label>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => toggleDictation('discussedSummary')}
                    className={`h-8 px-3 rounded-xl text-[11px] font-black uppercase gap-1.5 ${
                      dictatingField === 'discussedSummary'
                        ? 'bg-rose-600 hover:bg-rose-700 text-white'
                        : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                    }`}
                  >
                    {dictatingField === 'discussedSummary' ? (
                      <>
                        <MicOff className="h-3.5 w-3.5" /> Stop Speaking
                      </>
                    ) : (
                      <>
                        <Mic className="h-3.5 w-3.5" /> Speak Notes
                      </>
                    )}
                  </Button>
                </div>
                <Textarea
                  rows={3}
                  value={form.discussedSummary}
                  onChange={(e) => updateField('discussedSummary', e.target.value)}
                  placeholder='उदाहरण: "आज राहुल शर्मा से बात हुई। इन्हें बिलिंग सॉफ्टवेयर चाहिए। कल दोबारा कॉल करना है।"'
                  className="rounded-xl border-2"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">
                    Client Requirements
                  </Label>
                  <Textarea
                    rows={2}
                    value={form.clientRequirements}
                    onChange={(e) => updateField('clientRequirements', e.target.value)}
                    placeholder="Specific features, software, or onboarding needs..."
                    className="rounded-xl border-2"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">
                    Products or Services Interested In
                  </Label>
                  <Input
                    value={form.interestedServices}
                    onChange={(e) => updateField('interestedServices', e.target.value)}
                    placeholder="e.g. Billing Software, Dukaango Listing, Website"
                    className="h-12 rounded-xl border-2"
                  />
                  <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200 pt-1 block">
                    Estimated Budget
                  </Label>
                  <Input
                    value={form.budget}
                    onChange={(e) => updateField('budget', e.target.value)}
                    placeholder="e.g. ₹15,000 - ₹25,000"
                    className="h-11 rounded-xl border-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">
                    Customer Feedback
                  </Label>
                  <Textarea
                    rows={2}
                    value={form.customerFeedback}
                    onChange={(e) => updateField('customerFeedback', e.target.value)}
                    placeholder="Client response, interest level, objections..."
                    className="rounded-xl border-2"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">
                    Special Instructions
                  </Label>
                  <Textarea
                    rows={2}
                    value={form.specialInstructions}
                    onChange={(e) => updateField('specialInstructions', e.target.value)}
                    placeholder="Best call time, decision maker notes..."
                    className="rounded-xl border-2"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">
                  Additional Notes
                </Label>
                <Textarea
                  rows={2}
                  value={form.additionalNotes}
                  onChange={(e) => updateField('additionalNotes', e.target.value)}
                  placeholder="Any extra reference notes..."
                  className="rounded-xl border-2"
                />
              </div>
            </div>
          )}

          {/* Footer Navigation & Save */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t-2 border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              {activeSection !== 'personal' && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const idx = sections.findIndex((s) => s.id === activeSection);
                    if (idx > 0) setActiveSection(sections[idx - 1].id);
                  }}
                  className="h-11 px-5 rounded-xl font-black uppercase text-xs border-2"
                >
                  Previous
                </Button>
              )}
              {activeSection !== 'conversation' && (
                <Button
                  type="button"
                  onClick={() => {
                    const idx = sections.findIndex((s) => s.id === activeSection);
                    if (idx < sections.length - 1) setActiveSection(sections[idx + 1].id);
                  }}
                  className="h-11 px-5 rounded-xl font-black uppercase text-xs bg-slate-900 text-white hover:bg-black"
                >
                  Next Section →
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                className="h-11 px-5 rounded-xl font-black uppercase text-xs border-2"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting || Boolean(duplicateClient)}
                className="btn-3d-emerald h-11 px-7 rounded-xl text-white font-black uppercase text-xs border-0"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Saving...
                  </>
                ) : editingClient ? (
                  'Save Client Changes'
                ) : (
                  'Save Client Record'
                )}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
