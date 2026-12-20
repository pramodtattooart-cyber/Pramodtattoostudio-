import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { primaryAuth } from '@/lib/firebase-admin-auth';

const CLIENT_STATUSES = [
  'NEW',
  'INTERESTED',
  'PROCESSING',
  'ACTIVE',
  'NOT_INTERESTED',
  'FOLLOW_UP',
  'ON_HOLD',
  'REJECTED',
] as const;

const clientPayloadSchema = z.object({
  fullName: z.string().trim().min(2, 'Full Name must be at least 2 characters').max(160),
  mobile: z
    .string()
    .trim()
    .min(6, 'Enter a valid mobile number')
    .max(24)
    .refine((v) => v.replace(/\D/g, '').length >= 8, 'Mobile number must have at least 8 digits'),
  whatsapp: z.string().trim().max(24).optional().default(''),
  email: z
    .string()
    .trim()
    .max(160)
    .optional()
    .default('')
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Invalid email format'),
  businessName: z.string().trim().min(2, 'Business Name is required').max(200),
  businessCategory: z.string().trim().max(120).optional().default('Other Business'),
  businessType: z.string().trim().max(120).optional().default('Local Shop / Retail'),
  fullAddress: z.string().trim().max(500).optional().default(''),
  city: z.string().trim().max(100).optional().default(''),
  district: z.string().trim().max(100).optional().default(''),
  state: z.string().trim().max(100).optional().default(''),
  country: z.string().trim().max(100).optional().default('India'),
  pinCode: z
    .string()
    .trim()
    .max(16)
    .optional()
    .default('')
    .refine((v) => !v || /^[0-9A-Za-z\s\-]{4,12}$/.test(v), 'Invalid PIN code'),
  meetingDate: z.string().trim().max(32).optional().default(''),
  meetingTime: z.string().trim().max(32).optional().default(''),
  contactSource: z.string().trim().max(100).optional().default('Field Visit (Direct)'),
  assignedStaff: z.string().trim().max(120).optional().default(''),
  nextFollowUpDate: z.string().trim().max(32).optional().default(''),
  nextFollowUpTime: z.string().trim().max(32).optional().default(''),
  discussedSummary: z.string().trim().max(3000).optional().default(''),
  clientRequirements: z.string().trim().max(3000).optional().default(''),
  interestedServices: z.string().trim().max(1000).optional().default(''),
  budget: z.string().trim().max(120).optional().default(''),
  customerFeedback: z.string().trim().max(2000).optional().default(''),
  specialInstructions: z.string().trim().max(2000).optional().default(''),
  additionalNotes: z.string().trim().max(3000).optional().default(''),
  status: z.enum(CLIENT_STATUSES).default('NEW'),
});

const notePayloadSchema = z.object({
  clientId: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_\-]+$/),
  noteType: z.enum(['conversation', 'call', 'meeting', 'status_change', 'general']),
  content: z.string().trim().min(1, 'Note cannot be empty').max(5000),
  language: z.enum(['hi-IN', 'en-IN', 'mixed']).optional().default('mixed'),
});

const voicePayloadSchema = z.object({
  clientId: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_\-]+$/),
  transcript: z.string().trim().min(1, 'Voice transcript cannot be empty').max(5000),
  language: z.enum(['hi-IN', 'en-IN']).default('hi-IN'),
  durationSec: z.number().min(0).max(3600).optional().default(0),
});

const followUpPayloadSchema = z.object({
  clientId: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_\-]+$/),
  dueDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  dueTime: z.string().trim().max(16).optional().default(''),
  meetingType: z.enum(['Call', 'In-Person', 'WhatsApp', 'Video Meeting']).default('Call'),
  reminderNote: z.string().trim().min(1, 'Reminder note is required').max(1500),
});

const ALLOWED_UPLOAD_MIME_PREFIXES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'audio/webm',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/ogg',
  'audio/wav',
  'audio/x-m4a',
];

const documentMetaSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  fileType: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .refine(
      (mime) => ALLOWED_UPLOAD_MIME_PREFIXES.some((allowed) => mime.toLowerCase().startsWith(allowed)),
      'Unsupported file type. Allowed: PDF, JPG, PNG, WEBP, DOC/DOCX, or Audio files.'
    ),
  fileSize: z.number().int().min(1).max(5 * 1024 * 1024, 'Maximum file size is 5 MB'),
});

function sanitizePlainText(input: string): string {
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
}

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!token) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    // Verify Firebase ID token on server — never trust vendor_id / ownerUid from client payload
    const decoded = await primaryAuth().verifyIdToken(token);
    const verifiedOwnerUid = decoded.uid;
    const verifiedEmail = decoded.email || '';

    const body = await req.json();
    const kind = String(body?.kind || '');
    const payload = body?.payload;

    if (kind === 'client') {
      const parsed = clientPayloadSchema.safeParse(payload);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || 'Invalid client data', issues: parsed.error.issues },
          { status: 400 }
        );
      }

      const d = parsed.data;
      const digits = d.mobile.replace(/\D/g, '');
      const normalizedMobile = digits.length > 10 && digits.startsWith('91') ? digits.slice(-10) : digits.slice(-10);

      const sanitized = Object.fromEntries(
        Object.entries(d).map(([k, v]) => [k, typeof v === 'string' ? sanitizePlainText(v) : v])
      );

      return NextResponse.json({
        ok: true,
        ownerUid: verifiedOwnerUid,
        ownerEmail: verifiedEmail,
        normalizedMobile,
        sanitized,
      });
    }

    if (kind === 'note') {
      const parsed = notePayloadSchema.safeParse(payload);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || 'Invalid note payload' },
          { status: 400 }
        );
      }
      return NextResponse.json({
        ok: true,
        ownerUid: verifiedOwnerUid,
        sanitized: {
          ...parsed.data,
          content: sanitizePlainText(parsed.data.content),
        },
      });
    }

    if (kind === 'voice') {
      const parsed = voicePayloadSchema.safeParse(payload);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || 'Invalid voice note payload' },
          { status: 400 }
        );
      }
      return NextResponse.json({
        ok: true,
        ownerUid: verifiedOwnerUid,
        sanitized: {
          ...parsed.data,
          transcript: sanitizePlainText(parsed.data.transcript),
        },
      });
    }

    if (kind === 'followup') {
      const parsed = followUpPayloadSchema.safeParse(payload);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || 'Invalid follow-up payload' },
          { status: 400 }
        );
      }
      return NextResponse.json({
        ok: true,
        ownerUid: verifiedOwnerUid,
        sanitized: {
          ...parsed.data,
          reminderNote: sanitizePlainText(parsed.data.reminderNote),
        },
      });
    }

    if (kind === 'document') {
      const parsed = documentMetaSchema.safeParse(payload);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || 'Invalid file upload metadata' },
          { status: 400 }
        );
      }
      const safeFileName = parsed.data.fileName.replace(/[^a-zA-Z0-9._\-\s]/g, '_').slice(0, 180);
      return NextResponse.json({
        ok: true,
        ownerUid: verifiedOwnerUid,
        sanitized: {
          ...parsed.data,
          fileName: safeFileName,
        },
      });
    }

    return NextResponse.json({ error: 'Unknown validation kind' }, { status: 400 });
  } catch (err: any) {
    const isAuthError = String(err?.code || '').startsWith('auth/');
    return NextResponse.json(
      { error: isAuthError ? 'Invalid or expired auth session' : 'Server validation failed' },
      { status: isAuthError ? 401 : 500 }
    );
  }
}
