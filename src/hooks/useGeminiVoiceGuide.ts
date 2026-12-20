'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type VoiceTone = 'success' | 'error' | 'info';

const VOICE_PREF_KEY = 'jobconnect_gemini_voice_enabled_v1';

export function useGeminiVoiceGuide() {
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isLoadingVoice, setIsLoadingVoice] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [lastSpoken, setLastSpoken] = useState<{ text: string; tone: VoiceTone } | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const cacheRef = useRef<Map<string, string>>(new Map());
  const voiceEnabledRef = useRef(true);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(VOICE_PREF_KEY);
      if (stored === 'false') {
        setVoiceEnabled(false);
        voiceEnabledRef.current = false;
      }
    } catch {
      // ignore storage access issues
    }
  }, []);

  const stop = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      } catch {
        // ignore audio stop errors
      }
      audioRef.current = null;
    }
    setIsLoadingVoice(false);
    setIsSpeaking(false);
  }, []);

  const toggleVoice = useCallback(() => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      voiceEnabledRef.current = next;
      try {
        localStorage.setItem(VOICE_PREF_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      if (!next) {
        stop();
      }
      return next;
    });
  }, [stop]);

  const playDataUri = useCallback((dataUri: string) => {
    const audio = new Audio(dataUri);
    audioRef.current = audio;

    audio.onplay = () => {
      setIsSpeaking(true);
      setIsLoadingVoice(false);
    };
    audio.onended = () => {
      setIsSpeaking(false);
      if (audioRef.current === audio) {
        audioRef.current = null;
      }
    };
    audio.onerror = () => {
      setIsSpeaking(false);
      setIsLoadingVoice(false);
      if (audioRef.current === audio) {
        audioRef.current = null;
      }
    };

    audio.play().catch(() => {
      setIsSpeaking(false);
      setIsLoadingVoice(false);
    });
  }, []);

  const speak = useCallback(
    async (text: string, tone: VoiceTone = 'info', forcePlay = false) => {
      const cleanText = text.replace(/\s+/g, ' ').trim().slice(0, 350);
      if (!cleanText) return;
      if (!voiceEnabledRef.current && !forcePlay) return;

      stop();
      setVoiceError(null);
      setLastSpoken({ text: cleanText, tone });

      const cacheKey = `${tone}::${cleanText}`;
      const cachedUri = cacheRef.current.get(cacheKey);
      if (cachedUri) {
        playDataUri(cachedUri);
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setIsLoadingVoice(true);

      try {
        const response = await fetch('/api/voice-guide', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: cleanText, tone }),
          signal: controller.signal,
        });

        if (!response.ok) {
          const errBody = await response.json().catch(() => ({}));
          setVoiceError(errBody?.error || 'Voice guidance unavailable right now.');
          setIsLoadingVoice(false);
          return;
        }

        const data = (await response.json()) as { audioBase64?: string; mimeType?: string };
        if (controller.signal.aborted) return;

        if (!data.audioBase64) {
          setVoiceError('No audio returned by voice service.');
          setIsLoadingVoice(false);
          return;
        }

        const mimeType = data.mimeType || 'audio/wav';
        const dataUri = `data:${mimeType};base64,${data.audioBase64}`;
        cacheRef.current.set(cacheKey, dataUri);
        playDataUri(dataUri);
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setVoiceError('Unable to reach voice service.');
        setIsLoadingVoice(false);
      }
    },
    [playDataUri, stop]
  );

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  return {
    voiceEnabled,
    toggleVoice,
    isLoadingVoice,
    isSpeaking,
    voiceError,
    lastSpoken,
    speak,
    stop,
  };
}
