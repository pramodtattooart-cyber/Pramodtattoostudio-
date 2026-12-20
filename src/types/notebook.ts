export type NotebookClientStatus =
  | 'NEW'
  | 'INTERESTED'
  | 'PROCESSING'
  | 'ACTIVE'
  | 'NOT_INTERESTED'
  | 'FOLLOW_UP'
  | 'ON_HOLD'
  | 'REJECTED';

export type VerificationState =
  | 'PENDING'
  | 'VERIFIED'
  | 'REJECTED'
  | 'CORRECTION_REQUIRED';

export type NoteCategory =
  | 'conversation'
  | 'call'
  | 'meeting'
  | 'status_change'
  | 'general';

export type FollowUpStatus = 'PENDING' | 'COMPLETED' | 'CANCELLED';

export interface NotebookClient {
  id: string;
  ownerUid: string;
  ownerName: string;
  ownerEmail: string;
  ownerReferralId?: string;

  // Personal Details
  fullName: string;
  mobile: string;
  normalizedMobile: string;
  whatsapp?: string;
  email?: string;

  // Business Details
  businessName: string;
  businessCategory: string;
  businessType: string;
  fullAddress: string;
  city: string;
  district: string;
  state: string;
  country: string;
  pinCode: string;

  // Meeting Details
  meetingDate?: string;
  meetingTime?: string;
  contactSource: string;
  assignedStaff?: string;
  nextFollowUpDate?: string;
  nextFollowUpTime?: string;

  // Conversation Details
  discussedSummary?: string;
  clientRequirements?: string;
  interestedServices?: string;
  budget?: string;
  customerFeedback?: string;
  specialInstructions?: string;
  additionalNotes?: string;

  // Status & Separate Verifications
  status: NotebookClientStatus;
  clientVerificationStatus: VerificationState;
  notebookVerificationStatus: VerificationState;
  verificationRemarks?: string;
  verifiedBy?: string;
  verifiedAt?: any;

  // Counters & Timestamps
  notesCount?: number;
  voiceNotesCount?: number;
  documentsCount?: number;
  lastActivityAt?: any;
  createdAt?: any;
  updatedAt?: any;
}

export interface NotebookClientNote {
  id: string;
  clientId: string;
  clientName: string;
  ownerUid: string;
  noteType: NoteCategory;
  content: string;
  language?: 'hi-IN' | 'en-IN' | 'mixed';
  previousStatus?: NotebookClientStatus;
  newStatus?: NotebookClientStatus;
  createdByName: string;
  createdAt?: any;
}

export interface NotebookVoiceNote {
  id: string;
  clientId: string;
  clientName: string;
  ownerUid: string;
  transcript: string;
  language: 'hi-IN' | 'en-IN';
  audioUrl?: string;
  audioFileName?: string;
  audioMimeType?: string;
  durationSec?: number;
  createdByName: string;
  createdAt?: any;
}

export interface NotebookFollowUp {
  id: string;
  clientId: string;
  clientName: string;
  businessName?: string;
  mobile?: string;
  ownerUid: string;
  dueDate: string; // YYYY-MM-DD
  dueTime?: string; // HH:mm
  meetingType: 'Call' | 'In-Person' | 'WhatsApp' | 'Video Meeting';
  reminderNote: string;
  status: FollowUpStatus;
  completedAt?: any;
  createdAt?: any;
  updatedAt?: any;
}

export interface NotebookDocument {
  id: string;
  clientId: string;
  clientName: string;
  ownerUid: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  fileUrl: string;
  category: 'ID Proof' | 'Business Proof' | 'Proposal' | 'Audio' | 'Other';
  uploadedByName: string;
  createdAt?: any;
}

export interface NotebookVerificationRecord {
  id: string;
  clientId: string;
  clientName: string;
  ownerUid: string;
  ownerName: string;
  verificationTarget: 'client' | 'notebook' | 'both';
  clientVerificationStatus: VerificationState;
  notebookVerificationStatus: VerificationState;
  remarks: string;
  adminUid: string;
  adminEmail: string;
  createdAt?: any;
}

export interface NotebookActivityLog {
  id: string;
  clientId: string;
  clientName: string;
  ownerUid: string;
  actorUid: string;
  actorEmail: string;
  actorName: string;
  actorRole: 'vendor' | 'admin';
  action: string;
  details: string;
  createdAt?: any;
}

export type NotebookClientFormValues = Omit<
  NotebookClient,
  | 'id'
  | 'ownerUid'
  | 'ownerName'
  | 'ownerEmail'
  | 'ownerReferralId'
  | 'normalizedMobile'
  | 'clientVerificationStatus'
  | 'notebookVerificationStatus'
  | 'verificationRemarks'
  | 'verifiedBy'
  | 'verifiedAt'
  | 'notesCount'
  | 'voiceNotesCount'
  | 'documentsCount'
  | 'lastActivityAt'
  | 'createdAt'
  | 'updatedAt'
>;
