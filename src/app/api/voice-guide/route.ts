import { NextRequest, NextResponse } from 'next/server';
import { audioAi } from '@/lib/gemini-server';

export const runtime = 'nodejs';

type VoiceTone = 'success' | 'error' | 'info';

const ALLOWED_TONES = new Set<VoiceTone>(['success', 'error', 'info']);
const MAX_TEXT_LENGTH = 360;

// In-memory LRU cache to replay frequent step/validation Hindi prompts instantly
const MAX_CACHE_ENTRIES = 48;
const ttsCache = new Map<string, { audioBase64: string; mimeType: string }>();

// Lightweight per-IP sliding window rate limiter (max 30 requests/minute)
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;
const ipHits = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const prev = ipHits.get(ip) || [];
  const recent = prev.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    ipHits.set(ip, recent);
    return true;
  }
  recent.push(now);
  ipHits.set(ip, recent);
  if (ipHits.size > 500) {
    const firstKey = ipHits.keys().next().value;
    if (firstKey) ipHits.delete(firstKey);
  }
  return false;
}

function getSpeechStyle(tone: VoiceTone): string {
  if (tone === 'success') {
    return 'Warm, encouraging, clear Indian Hindi assistant announcing step completion and guiding to the next step';
  }
  if (tone === 'error') {
    return 'Polite, calm, clear Indian Hindi assistant gently pointing out a form error and how to fix it';
  }
  return 'Clear, friendly Indian Hindi assistant guiding an applicant through a job form';
}

export async function POST(request: NextRequest) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY is not configured on the server.' },
        { status: 503 }
      );
    }

    const clientIp =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip') ||
      'local';

    if (isRateLimited(clientIp)) {
      return NextResponse.json(
        { error: 'Too many voice requests. Please wait a moment and try again.' },
        { status: 429 }
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
    }

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
    }

    const rawText = (body as { text?: unknown }).text;
    const rawTone = (body as { tone?: unknown }).tone;

    if (typeof rawText !== 'string') {
      return NextResponse.json({ error: 'Missing text parameter.' }, { status: 400 });
    }

    // Sanitize control chars and enforce length ceiling
    const cleanText = rawText
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleanText) {
      return NextResponse.json({ error: 'Text cannot be empty.' }, { status: 400 });
    }
    if (cleanText.length > MAX_TEXT_LENGTH) {
      return NextResponse.json(
        { error: `Text exceeds maximum length of ${MAX_TEXT_LENGTH} characters.` },
        { status: 400 }
      );
    }

    const tone: VoiceTone =
      typeof rawTone === 'string' && ALLOWED_TONES.has(rawTone as VoiceTone)
        ? (rawTone as VoiceTone)
        : 'info';

    const cacheKey = `${tone}::${cleanText}`;
    const cached = ttsCache.get(cacheKey);
    if (cached) {
      return NextResponse.json(cached, {
        status: 200,
        headers: { 'Cache-Control': 'private, max-age=600' },
      });
    }

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: cleanText,
          annotations: [
            {
              type: 'speech_metadata',
              style: getSpeechStyle(tone),
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: 'hi-IN',
            voice: 'Kore',
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      return NextResponse.json(
        { error: 'Gemini TTS did not return audio data.' },
        { status: 502 }
      );
    }

    const result = {
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
    };

    if (ttsCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = ttsCache.keys().next().value;
      if (oldestKey) ttsCache.delete(oldestKey);
    }
    ttsCache.set(cacheKey, result);

    return NextResponse.json(result, {
      status: 200,
      headers: { 'Cache-Control': 'private, max-age=600' },
    });
  } catch (err: any) {
    console.error('Gemini Voice Guide TTS error:', err);
    const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
    return NextResponse.json(
      { error: err?.message || 'Unable to generate Gemini Voice audio.' },
      { status }
    );
  }
}
