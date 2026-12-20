'use client';

import { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Mic,
  Square,
  Keyboard,
  Volume2,
  Upload,
  Save,
  Loader2,
  Trash2,
  Languages,
  CheckCircle2,
} from 'lucide-react';
import { addNotebookClientNote, addNotebookVoiceNote } from '@/lib/notebook-service';
import type { NoteCategory, NotebookClient } from '@/types/notebook';
import { useToast } from '@/hooks/use-toast';

interface VoiceNoteRecorderProps {
  clients: NotebookClient[];
  lockedClient?: NotebookClient;
  actorName: string;
  onSaved?: () => void;
}

export function VoiceNoteRecorder({
  clients,
  lockedClient,
  actorName,
  onSaved,
}: VoiceNoteRecorderProps) {
  const { toast } = useToast();
  const [mode, setMode] = useState<'voice' | 'type'>('voice');
  const [selectedClientId, setSelectedClientId] = useState<string>(lockedClient?.id || clients[0]?.id || '');
  const [language, setLanguage] = useState<'hi-IN' | 'en-IN'>('hi-IN');
  const [noteCategory, setNoteCategory] = useState<NoteCategory>('conversation');

  const [transcript, setTranscript] = useState('');
  const [interimText, setInterimText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (lockedClient) {
      setSelectedClientId(lockedClient.id);
    } else if (!selectedClientId && clients.length > 0) {
      setSelectedClientId(clients[0].id);
    }
  }, [lockedClient, clients, selectedClientId]);

  useEffect(() => {
    return () => {
      stopAllRecording();
      if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopAllRecording = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
    setInterimText('');
  };

  const startVoiceRecording = async () => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      toast({
        variant: 'destructive',
        title: 'Speech Recognition Unavailable',
        description: 'Your browser does not support Web Speech API. Use Chrome/Edge or switch to Type Notes.',
      });
      return;
    }

    setSeconds(0);
    setInterimText('');
    setIsRecording(true);

    timerRef.current = setInterval(() => {
      setSeconds((s) => s + 1);
    }, 1000);

    // 1. Live Hindi / English Speech-to-Text
    const recognition = new SpeechRec();
    recognition.lang = language;
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event: any) => {
      let finalSegment = '';
      let interimSegment = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const text = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalSegment += text + ' ';
        } else {
          interimSegment += text;
        }
      }
      if (finalSegment.trim()) {
        setTranscript((prev) => (prev ? `${prev.trim()} ${finalSegment.trim()}` : finalSegment.trim()));
      }
      setInterimText(interimSegment);
    };

    recognition.onerror = (ev: any) => {
      if (ev?.error === 'not-allowed') {
        toast({
          variant: 'destructive',
          title: 'Microphone Permission Blocked',
          description: 'Please allow microphone access in your browser to record voice notes.',
        });
        stopAllRecording();
      }
    };

    recognition.onend = () => {
      setInterimText('');
    };

    recognitionRef.current = recognition;
    recognition.start();

    // 2. Optional simultaneous audio recording attachment
    try {
      if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioChunksRef.current = [];
        const recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
        };
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          if (audioChunksRef.current.length > 0) {
            const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
            const file = new File([blob], `voice_note_${Date.now()}.webm`, {
              type: blob.type || 'audio/webm',
            });
            setAudioFile(file);
            if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
            setAudioPreviewUrl(URL.createObjectURL(blob));
          }
        };
        mediaRecorderRef.current = recorder;
        recorder.start();
      }
    } catch {
      // Speech-to-text continues even if raw audio capture is declined
    }
  };

  const handleManualAudioPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    if (!picked.type.startsWith('audio/')) {
      toast({
        variant: 'destructive',
        title: 'Invalid Audio File',
        description: 'Please attach an MP3, WAV, M4A, OGG, or WEBM audio file.',
      });
      return;
    }
    if (picked.size > 5 * 1024 * 1024) {
      toast({
        variant: 'destructive',
        title: 'File Too Large',
        description: 'Maximum audio attachment size is 5 MB.',
      });
      return;
    }
    setAudioFile(picked);
    if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    setAudioPreviewUrl(URL.createObjectURL(picked));
  };

  const clearAudio = () => {
    setAudioFile(null);
    if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    setAudioPreviewUrl('');
  };

  const handleSave = async () => {
    stopAllRecording();
    const targetClient = lockedClient || clients.find((c) => c.id === selectedClientId);
    if (!targetClient) {
      toast({
        variant: 'destructive',
        title: 'Select a Client First',
        description: 'Please add or select a client before saving your note.',
      });
      return;
    }
    const finalContent = transcript.trim();
    if (!finalContent) {
      toast({
        variant: 'destructive',
        title: 'Empty Note',
        description: 'Speak or type your note before saving.',
      });
      return;
    }

    setSaving(true);
    try {
      if (mode === 'voice') {
        await addNotebookVoiceNote({
          client: targetClient,
          transcript: finalContent,
          language,
          durationSec: seconds,
          audioFile,
          actorName,
        });
        toast({
          title: 'Voice Note Saved to Client History',
          description: `Saved ${language === 'hi-IN' ? 'Hindi' : 'English'} note for ${targetClient.fullName}.`,
        });
      } else {
        await addNotebookClientNote({
          client: targetClient,
          noteType: noteCategory,
          content: finalContent,
          language,
          actorName,
        });
        toast({
          title: 'Note Added to Client History',
          description: `Appended ${noteCategory} note for ${targetClient.fullName}.`,
        });
      }
      setTranscript('');
      setSeconds(0);
      clearAudio();
      onSaved?.();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: err?.message || 'Could not save note. Please retry.',
      });
    } finally {
      setSaving(false);
    }
  };

  const formatTimer = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div className="box-3d-global rounded-[28px] p-5 sm:p-6 space-y-5">
      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              stopAllRecording();
              setMode('voice');
            }}
            className={`px-4 py-2.5 rounded-2xl text-xs font-black uppercase flex items-center gap-2 transition-all ${
              mode === 'voice'
                ? 'sidebar-3d-box-active text-white'
                : 'sidebar-3d-box text-slate-800 dark:text-slate-100'
            }`}
          >
            <Mic className="h-4 w-4" /> Record / Speak Notes
          </button>
          <button
            type="button"
            onClick={() => {
              stopAllRecording();
              setMode('type');
            }}
            className={`px-4 py-2.5 rounded-2xl text-xs font-black uppercase flex items-center gap-2 transition-all ${
              mode === 'type'
                ? 'sidebar-3d-box-active text-white'
                : 'sidebar-3d-box text-slate-800 dark:text-slate-100'
            }`}
          >
            <Keyboard className="h-4 w-4" /> Type Notes
          </button>
        </div>

        {/* Language Toggle */}
        <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-900 p-1 rounded-2xl border border-slate-200 dark:border-slate-700">
          <Languages className="h-4 w-4 text-indigo-600 ml-2" />
          <button
            type="button"
            onClick={() => setLanguage('hi-IN')}
            className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${
              language === 'hi-IN'
                ? 'bg-indigo-600 text-white shadow'
                : 'text-slate-700 dark:text-slate-300'
            }`}
          >
            हिंदी (Hindi)
          </button>
          <button
            type="button"
            onClick={() => setLanguage('en-IN')}
            className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${
              language === 'en-IN'
                ? 'bg-indigo-600 text-white shadow'
                : 'text-slate-700 dark:text-slate-300'
            }`}
          >
            English
          </button>
        </div>
      </div>

      {/* Client Selector (when not locked on a profile page) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {!lockedClient && (
          <div className="space-y-1.5">
            <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">
              Select Client *
            </Label>
            <select
              value={selectedClientId}
              onChange={(e) => setSelectedClientId(e.target.value)}
              className="w-full h-12 rounded-xl border-2 border-slate-200 dark:border-slate-700 px-3 text-sm bg-white dark:bg-[#0b1324]"
            >
              {clients.length === 0 ? (
                <option value="">No clients yet — add a client first</option>
              ) : (
                clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} — {c.businessName} ({c.mobile})
                  </option>
                ))
              )}
            </select>
          </div>
        )}

        {mode === 'type' && (
          <div className="space-y-1.5">
            <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">
              Note Category
            </Label>
            <select
              value={noteCategory}
              onChange={(e) => setNoteCategory(e.target.value as NoteCategory)}
              className="w-full h-12 rounded-xl border-2 border-slate-200 dark:border-slate-700 px-3 text-sm bg-white dark:bg-[#0b1324]"
            >
              <option value="conversation">Conversation Note</option>
              <option value="call">Call History Log</option>
              <option value="meeting">Meeting Summary</option>
              <option value="general">General / Follow-up Note</option>
            </select>
          </div>
        )}
      </div>

      {/* Voice Recording Bar */}
      {mode === 'voice' && (
        <div className="box-3d-violet rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={isRecording ? stopAllRecording : startVoiceRecording}
              className={`h-16 w-16 rounded-2xl flex items-center justify-center text-white shrink-0 transition-all ${
                isRecording
                  ? 'btn-3d-crimson scale-105'
                  : 'btn-3d-primary'
              }`}
              aria-label={isRecording ? 'Stop recording' : 'Start speaking'}
            >
              {isRecording ? <Square className="h-7 w-7 fill-white" /> : <Mic className="h-7 w-7" />}
            </button>
            <div>
              <p className="text-sm sm:text-base font-black text-violet-950 dark:text-violet-100">
                {isRecording
                  ? `Listening in ${language === 'hi-IN' ? 'Hindi (हिंदी)' : 'English'}... ${formatTimer(seconds)}`
                  : 'Tap Mic & Speak in Hindi or English'}
              </p>
              <p className="text-xs font-bold text-violet-800 dark:text-violet-200">
                Example: &ldquo;आज राहुल शर्मा से बात हुई। इन्हें बिलिंग सॉफ्टवेयर चाहिए। कल दोबारा कॉल करना है।&rdquo;
              </p>
            </div>
          </div>

          <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 border-violet-300 dark:border-violet-700 text-xs font-black text-violet-900 dark:text-violet-100 hover:bg-violet-50 shrink-0">
            <Upload className="h-4 w-4" />
            <span>Attach Audio</span>
            <input type="file" accept="audio/*" onChange={handleManualAudioPick} className="hidden" />
          </label>
        </div>
      )}

      {/* Live interim speech preview */}
      {interimText && (
        <div className="px-4 py-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-xs font-bold text-blue-900 dark:text-blue-200 flex items-center gap-2">
          <Volume2 className="h-4 w-4 shrink-0" />
          <span>Hearing: {interimText}</span>
        </div>
      )}

      {/* Editable Transcript / Typed Text Area */}
      <div className="space-y-1.5">
        <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">
          {mode === 'voice'
            ? 'Auto-Converted Editable Text (Save करने से पहले एडिट कर सकते हैं)'
            : 'Write Client Note'}
        </Label>
        <Textarea
          rows={4}
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          placeholder={
            language === 'hi-IN'
              ? 'आज राहुल शर्मा से बात हुई। इन्हें बिलिंग सॉफ्टवेयर चाहिए। कल दोबारा कॉल करना है।'
              : 'Spoke with client today regarding software requirements and follow-up schedule...'
          }
          className="rounded-2xl border-2 text-sm sm:text-base leading-relaxed"
        />
      </div>

      {/* Audio Preview if recorded or attached */}
      {audioFile && audioPreviewUrl && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-300 dark:border-emerald-800">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-black text-emerald-900 dark:text-emerald-200 truncate">
                Audio Attached: {audioFile.name}
              </p>
              <audio controls src={audioPreviewUrl} className="mt-1.5 h-8 w-full max-w-sm" />
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={clearAudio}
            className="text-rose-600 hover:bg-rose-100 rounded-xl font-black text-xs"
          >
            <Trash2 className="h-4 w-4 mr-1" /> Remove
          </Button>
        </div>
      )}

      {/* Save Action */}
      <div className="flex justify-end">
        <Button
          type="button"
          onClick={handleSave}
          disabled={saving || !transcript.trim() || (!lockedClient && !selectedClientId)}
          className="btn-3d-emerald h-12 px-7 rounded-2xl text-white font-black uppercase text-xs border-0 gap-2"
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Saving to History...
            </>
          ) : (
            <>
              <Save className="h-4 w-4" /> Save Note to Client History
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
