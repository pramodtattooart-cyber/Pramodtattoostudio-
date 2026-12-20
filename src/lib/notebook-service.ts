'use client';

import {
  addDoc,
  collection,
  doc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, db, storage } from '@/lib/firebase';
import { normalizeMobile } from '@/components/notebook/notebook-constants';
import type {
  FollowUpStatus,
  NoteCategory,
  NotebookClient,
  NotebookClientFormValues,
  NotebookClientStatus,
  VerificationState,
} from '@/types/notebook';

async function getAuthenticatedUser() {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to access your Business Notebook.');
  }
  const idToken = await user.getIdToken();
  return { user, idToken };
}

async function serverValidate<T>(kind: string, payload: unknown): Promise<{ ownerUid: string; ownerEmail?: string; normalizedMobile?: string; sanitized: T }> {
  const { idToken } = await getAuthenticatedUser();
  const res = await fetch('/api/notebook/validate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ kind, payload }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Validation failed on server.');
  }
  return data;
}

export async function checkDuplicateMobileForVendor(
  mobile: string,
  excludeClientId?: string
): Promise<NotebookClient | null> {
  const { user } = await getAuthenticatedUser();
  const norm = normalizeMobile(mobile);
  if (norm.length < 8) return null;

  const q = query(
    collection(db, 'notebook_clients'),
    where('ownerUid', '==', user.uid),
    where('normalizedMobile', '==', norm),
    limit(5)
  );

  const snap = await getDocs(q);
  for (const d of snap.docs) {
    if (excludeClientId && d.id === excludeClientId) continue;
    return { id: d.id, ...(d.data() as any) } as NotebookClient;
  }
  return null;
}

export async function logNotebookActivity(params: {
  clientId: string;
  clientName: string;
  ownerUid?: string;
  actorName: string;
  actorRole: 'vendor' | 'admin';
  action: string;
  details: string;
}) {
  const { user } = await getAuthenticatedUser();
  const targetOwnerUid = params.actorRole === 'admin' && params.ownerUid ? params.ownerUid : user.uid;

  await addDoc(collection(db, 'notebook_activity_logs'), {
    clientId: params.clientId,
    clientName: params.clientName,
    ownerUid: targetOwnerUid,
    actorUid: user.uid,
    actorEmail: user.email || '',
    actorName: params.actorName || user.displayName || user.email || 'User',
    actorRole: params.actorRole,
    action: params.action,
    details: params.details,
    createdAt: serverTimestamp(),
  });
}

export async function createNotebookClient(
  values: NotebookClientFormValues,
  vendorProfile: { name: string; email: string; referralId?: string }
): Promise<string> {
  const validated = await serverValidate<NotebookClientFormValues>('client', values);
  const ownerUid = validated.ownerUid;
  const normMobile = validated.normalizedMobile || normalizeMobile(values.mobile);

  // Enforce duplicate mobile detection within this vendor's records
  const duplicate = await checkDuplicateMobileForVendor(normMobile);
  if (duplicate) {
    throw new Error(
      `Duplicate mobile number! "${duplicate.fullName}" (${duplicate.businessName}) already exists with mobile ${duplicate.mobile}.`
    );
  }

  const sanitized = validated.sanitized;
  const docRef = await addDoc(collection(db, 'notebook_clients'), {
    ...sanitized,
    ownerUid,
    ownerName: vendorProfile.name || 'Vendor',
    ownerEmail: vendorProfile.email || validated.ownerEmail || '',
    ownerReferralId: vendorProfile.referralId || '',
    normalizedMobile: normMobile,
    clientVerificationStatus: 'PENDING' as VerificationState,
    notebookVerificationStatus: 'PENDING' as VerificationState,
    verificationRemarks: '',
    notesCount: sanitized.discussedSummary ? 1 : 0,
    voiceNotesCount: 0,
    documentsCount: 0,
    lastActivityAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Automatically log initial discussion as first append-only conversation note
  if (sanitized.discussedSummary) {
    await addDoc(collection(db, 'notebook_client_notes'), {
      clientId: docRef.id,
      clientName: sanitized.fullName,
      ownerUid,
      noteType: 'conversation' as NoteCategory,
      content: sanitized.discussedSummary,
      language: 'mixed',
      createdByName: vendorProfile.name || 'Vendor',
      createdAt: serverTimestamp(),
    });
  }

  // Automatically schedule follow-up reminder if nextFollowUpDate is provided
  if (sanitized.nextFollowUpDate) {
    await addDoc(collection(db, 'notebook_followups'), {
      clientId: docRef.id,
      clientName: sanitized.fullName,
      businessName: sanitized.businessName,
      mobile: sanitized.mobile,
      ownerUid,
      dueDate: sanitized.nextFollowUpDate,
      dueTime: sanitized.nextFollowUpTime || '11:00',
      meetingType: 'Call',
      reminderNote: sanitized.specialInstructions || sanitized.discussedSummary || 'Scheduled initial follow-up',
      status: 'PENDING' as FollowUpStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  await logNotebookActivity({
    clientId: docRef.id,
    clientName: sanitized.fullName,
    ownerUid,
    actorName: vendorProfile.name || 'Vendor',
    actorRole: 'vendor',
    action: 'CLIENT_CREATED',
    details: `Created client ${sanitized.fullName} (${sanitized.businessName}) with status ${sanitized.status}.`,
  });

  return docRef.id;
}

export async function updateNotebookClient(
  clientId: string,
  values: NotebookClientFormValues,
  actorName: string,
  previousStatus?: NotebookClientStatus
): Promise<void> {
  const validated = await serverValidate<NotebookClientFormValues>('client', values);
  const ownerUid = validated.ownerUid;
  const normMobile = validated.normalizedMobile || normalizeMobile(values.mobile);

  const duplicate = await checkDuplicateMobileForVendor(normMobile, clientId);
  if (duplicate) {
    throw new Error(
      `Duplicate mobile number! Another client "${duplicate.fullName}" already uses ${duplicate.mobile}.`
    );
  }

  const sanitized = validated.sanitized;
  await updateDoc(doc(db, 'notebook_clients', clientId), {
    ...sanitized,
    normalizedMobile: normMobile,
    lastActivityAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (previousStatus && previousStatus !== sanitized.status) {
    await addDoc(collection(db, 'notebook_client_notes'), {
      clientId,
      clientName: sanitized.fullName,
      ownerUid,
      noteType: 'status_change' as NoteCategory,
      content: `Status updated from ${previousStatus} to ${sanitized.status}.`,
      previousStatus,
      newStatus: sanitized.status,
      createdByName: actorName,
      createdAt: serverTimestamp(),
    });
  }

  await logNotebookActivity({
    clientId,
    clientName: sanitized.fullName,
    ownerUid,
    actorName,
    actorRole: 'vendor',
    action: 'CLIENT_UPDATED',
    details: `Updated details for ${sanitized.fullName} (${sanitized.businessName}).`,
  });
}

export async function updateNotebookClientStatus(params: {
  client: NotebookClient;
  newStatus: NotebookClientStatus;
  actorName: string;
  reason?: string;
}) {
  const { user } = await getAuthenticatedUser();
  const prevStatus = params.client.status;
  if (prevStatus === params.newStatus) return;

  await updateDoc(doc(db, 'notebook_clients', params.client.id), {
    status: params.newStatus,
    notesCount: increment(1),
    lastActivityAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await addDoc(collection(db, 'notebook_client_notes'), {
    clientId: params.client.id,
    clientName: params.client.fullName,
    ownerUid: user.uid,
    noteType: 'status_change' as NoteCategory,
    content: params.reason
      ? `Status changed: ${prevStatus} → ${params.newStatus}. Note: ${params.reason}`
      : `Status changed: ${prevStatus} → ${params.newStatus}.`,
    previousStatus: prevStatus,
    newStatus: params.newStatus,
    createdByName: params.actorName,
    createdAt: serverTimestamp(),
  });

  await logNotebookActivity({
    clientId: params.client.id,
    clientName: params.client.fullName,
    ownerUid: user.uid,
    actorName: params.actorName,
    actorRole: 'vendor',
    action: 'STATUS_UPDATED',
    details: `Changed status from ${prevStatus} to ${params.newStatus}.`,
  });
}

export async function addNotebookClientNote(params: {
  client: NotebookClient;
  noteType: NoteCategory;
  content: string;
  language?: 'hi-IN' | 'en-IN' | 'mixed';
  actorName: string;
}) {
  const validated = await serverValidate<{
    clientId: string;
    noteType: NoteCategory;
    content: string;
    language: 'hi-IN' | 'en-IN' | 'mixed';
  }>('note', {
    clientId: params.client.id,
    noteType: params.noteType,
    content: params.content,
    language: params.language || 'mixed',
  });

  await addDoc(collection(db, 'notebook_client_notes'), {
    clientId: validated.sanitized.clientId,
    clientName: params.client.fullName,
    ownerUid: validated.ownerUid,
    noteType: validated.sanitized.noteType,
    content: validated.sanitized.content,
    language: validated.sanitized.language,
    createdByName: params.actorName,
    createdAt: serverTimestamp(),
  });

  await updateDoc(doc(db, 'notebook_clients', params.client.id), {
    notesCount: increment(1),
    lastActivityAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await logNotebookActivity({
    clientId: params.client.id,
    clientName: params.client.fullName,
    ownerUid: validated.ownerUid,
    actorName: params.actorName,
    actorRole: 'vendor',
    action: `NOTE_ADDED_${validated.sanitized.noteType.toUpperCase()}`,
    details: validated.sanitized.content.slice(0, 140),
  });
}

export async function uploadNotebookFile(
  file: File,
  clientId: string,
  folder: 'documents' | 'voice'
): Promise<{ fileUrl: string; fileName: string; fileType: string; fileSize: number }> {
  const validated = await serverValidate<{
    fileName: string;
    fileType: string;
    fileSize: number;
  }>('document', {
    fileName: file.name,
    fileType: file.type || 'application/octet-stream',
    fileSize: file.size,
  });

  const safeName = `${Date.now()}_${validated.sanitized.fileName}`;
  const path = `notebook/${validated.ownerUid}/${clientId}/${folder}/${safeName}`;
  const storageRef = ref(storage, path);

  await uploadBytes(storageRef, file, {
    contentType: validated.sanitized.fileType,
  });
  const fileUrl = await getDownloadURL(storageRef);

  return {
    fileUrl,
    fileName: validated.sanitized.fileName,
    fileType: validated.sanitized.fileType,
    fileSize: validated.sanitized.fileSize,
  };
}

export async function addNotebookVoiceNote(params: {
  client: NotebookClient;
  transcript: string;
  language: 'hi-IN' | 'en-IN';
  durationSec?: number;
  audioFile?: File | null;
  actorName: string;
}) {
  const validated = await serverValidate<{
    clientId: string;
    transcript: string;
    language: 'hi-IN' | 'en-IN';
    durationSec: number;
  }>('voice', {
    clientId: params.client.id,
    transcript: params.transcript,
    language: params.language,
    durationSec: params.durationSec || 0,
  });

  let audioUrl = '';
  let audioFileName = '';
  let audioMimeType = '';

  if (params.audioFile) {
    try {
      const uploaded = await uploadNotebookFile(params.audioFile, params.client.id, 'voice');
      audioUrl = uploaded.fileUrl;
      audioFileName = uploaded.fileName;
      audioMimeType = uploaded.fileType;
    } catch (uploadErr) {
      console.warn('Audio upload skipped or unavailable:', uploadErr);
    }
  }

  await addDoc(collection(db, 'notebook_voice_notes'), {
    clientId: validated.sanitized.clientId,
    clientName: params.client.fullName,
    ownerUid: validated.ownerUid,
    transcript: validated.sanitized.transcript,
    language: validated.sanitized.language,
    audioUrl,
    audioFileName,
    audioMimeType,
    durationSec: validated.sanitized.durationSec,
    createdByName: params.actorName,
    createdAt: serverTimestamp(),
  });

  // Also mirror in unified conversation timeline without deleting previous entries
  await addDoc(collection(db, 'notebook_client_notes'), {
    clientId: validated.sanitized.clientId,
    clientName: params.client.fullName,
    ownerUid: validated.ownerUid,
    noteType: 'conversation' as NoteCategory,
    content: `[Voice Note • ${validated.sanitized.language === 'hi-IN' ? 'Hindi' : 'English'}] ${validated.sanitized.transcript}`,
    language: validated.sanitized.language,
    createdByName: params.actorName,
    createdAt: serverTimestamp(),
  });

  await updateDoc(doc(db, 'notebook_clients', params.client.id), {
    voiceNotesCount: increment(1),
    notesCount: increment(1),
    lastActivityAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await logNotebookActivity({
    clientId: params.client.id,
    clientName: params.client.fullName,
    ownerUid: validated.ownerUid,
    actorName: params.actorName,
    actorRole: 'vendor',
    action: 'VOICE_NOTE_SAVED',
    details: `Saved ${validated.sanitized.language} voice note${audioUrl ? ' with audio' : ''}.`,
  });
}

export async function addNotebookFollowUp(params: {
  client: NotebookClient;
  dueDate: string;
  dueTime?: string;
  meetingType: 'Call' | 'In-Person' | 'WhatsApp' | 'Video Meeting';
  reminderNote: string;
  actorName: string;
}) {
  const validated = await serverValidate<{
    clientId: string;
    dueDate: string;
    dueTime: string;
    meetingType: 'Call' | 'In-Person' | 'WhatsApp' | 'Video Meeting';
    reminderNote: string;
  }>('followup', {
    clientId: params.client.id,
    dueDate: params.dueDate,
    dueTime: params.dueTime || '11:00',
    meetingType: params.meetingType,
    reminderNote: params.reminderNote,
  });

  await addDoc(collection(db, 'notebook_followups'), {
    clientId: validated.sanitized.clientId,
    clientName: params.client.fullName,
    businessName: params.client.businessName,
    mobile: params.client.mobile,
    ownerUid: validated.ownerUid,
    dueDate: validated.sanitized.dueDate,
    dueTime: validated.sanitized.dueTime,
    meetingType: validated.sanitized.meetingType,
    reminderNote: validated.sanitized.reminderNote,
    status: 'PENDING' as FollowUpStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await updateDoc(doc(db, 'notebook_clients', params.client.id), {
    nextFollowUpDate: validated.sanitized.dueDate,
    nextFollowUpTime: validated.sanitized.dueTime,
    lastActivityAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await logNotebookActivity({
    clientId: params.client.id,
    clientName: params.client.fullName,
    ownerUid: validated.ownerUid,
    actorName: params.actorName,
    actorRole: 'vendor',
    action: 'FOLLOWUP_SCHEDULED',
    details: `${validated.sanitized.meetingType} follow-up on ${validated.sanitized.dueDate} ${validated.sanitized.dueTime}.`,
  });
}

export async function updateNotebookFollowUpStatus(params: {
  followUpId: string;
  clientId: string;
  clientName: string;
  status: FollowUpStatus;
  dueDate?: string;
  dueTime?: string;
  actorName: string;
}) {
  const { user } = await getAuthenticatedUser();
  const payload: Record<string, any> = {
    status: params.status,
    updatedAt: serverTimestamp(),
  };
  if (params.status === 'COMPLETED') {
    payload.completedAt = serverTimestamp();
  }
  if (params.dueDate) payload.dueDate = params.dueDate;
  if (params.dueTime) payload.dueTime = params.dueTime;

  await updateDoc(doc(db, 'notebook_followups', params.followUpId), payload);

  await logNotebookActivity({
    clientId: params.clientId,
    clientName: params.clientName,
    ownerUid: user.uid,
    actorName: params.actorName,
    actorRole: 'vendor',
    action: `FOLLOWUP_${params.status}`,
    details: `Marked follow-up as ${params.status}${params.dueDate ? ` (${params.dueDate})` : ''}.`,
  });
}

export async function addNotebookDocument(params: {
  client: NotebookClient;
  file: File;
  category: 'ID Proof' | 'Business Proof' | 'Proposal' | 'Audio' | 'Other';
  actorName: string;
}) {
  const { user } = await getAuthenticatedUser();
  const uploaded = await uploadNotebookFile(params.file, params.client.id, 'documents');

  await addDoc(collection(db, 'notebook_documents'), {
    clientId: params.client.id,
    clientName: params.client.fullName,
    ownerUid: user.uid,
    fileName: uploaded.fileName,
    fileType: uploaded.fileType,
    fileSize: uploaded.fileSize,
    fileUrl: uploaded.fileUrl,
    category: params.category,
    uploadedByName: params.actorName,
    createdAt: serverTimestamp(),
  });

  await updateDoc(doc(db, 'notebook_clients', params.client.id), {
    documentsCount: increment(1),
    lastActivityAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await logNotebookActivity({
    clientId: params.client.id,
    clientName: params.client.fullName,
    ownerUid: user.uid,
    actorName: params.actorName,
    actorRole: 'vendor',
    action: 'DOCUMENT_UPLOADED',
    details: `Uploaded ${uploaded.fileName} (${params.category}).`,
  });
}

export async function submitAdminNotebookVerification(params: {
  client: NotebookClient;
  clientVerificationStatus: VerificationState;
  notebookVerificationStatus: VerificationState;
  verificationTarget: 'client' | 'notebook' | 'both';
  remarks: string;
  adminName: string;
}) {
  const { user } = await getAuthenticatedUser();

  await updateDoc(doc(db, 'notebook_clients', params.client.id), {
    clientVerificationStatus: params.clientVerificationStatus,
    notebookVerificationStatus: params.notebookVerificationStatus,
    verificationRemarks: params.remarks.trim(),
    verifiedBy: user.email || params.adminName,
    verifiedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await addDoc(collection(db, 'notebook_verifications'), {
    clientId: params.client.id,
    clientName: params.client.fullName,
    ownerUid: params.client.ownerUid,
    ownerName: params.client.ownerName,
    verificationTarget: params.verificationTarget,
    clientVerificationStatus: params.clientVerificationStatus,
    notebookVerificationStatus: params.notebookVerificationStatus,
    remarks: params.remarks.trim(),
    adminUid: user.uid,
    adminEmail: user.email || '',
    createdAt: serverTimestamp(),
  });

  await logNotebookActivity({
    clientId: params.client.id,
    clientName: params.client.fullName,
    ownerUid: params.client.ownerUid,
    actorName: params.adminName || user.email || 'Admin',
    actorRole: 'admin',
    action: 'ADMIN_VERIFICATION_UPDATED',
    details: `Client: ${params.clientVerificationStatus} | Notebook: ${params.notebookVerificationStatus}${params.remarks ? ` — ${params.remarks}` : ''}`,
  });
}
