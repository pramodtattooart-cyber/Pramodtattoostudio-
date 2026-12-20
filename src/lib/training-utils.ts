export type TrainingAudienceRole = 'all' | 'user' | 'agent' | 'vendor';

export interface TrainingCourseItem {
  id: string;
  title: string;
  description?: string;
  videoUrl: string;
  thumbnailUrl?: string;
  pdfUrl?: string;
  category?: string;
  type?: 'Video' | 'Youtube' | 'PDF';
  assignedRoles?: TrainingAudienceRole[];
  isActive?: boolean;
  durationLabel?: string;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
}

export interface TrainingVideoProgressItem {
  id: string;
  videoId: string;
  videoTitle?: string;
  completed: boolean;
  completedAt?: string;
  watchedSeconds: number;
  durationSeconds?: number;
  watchCount: number;
  lastWatchedAt?: string;
  updatedAt?: string;
}

export interface TrainingUserSummary {
  id: string;
  uid: string;
  userName?: string;
  userEmail?: string;
  userRole?: string;
  completedVideoIds: string[];
  completedCount: number;
  totalAssignedCount: number;
  totalWatchSessions: number;
  trainingCompleted: boolean;
  completedAt?: string;
  lastWatchedVideoId?: string;
  lastWatchedVideoTitle?: string;
  lastWatchedAt?: string;
  updatedAt?: string;
}

export function extractYouTubeId(url?: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/|youtube\.com\/live\/)([A-Za-z0-9_-]{11})/,
  ];
  for (const regex of patterns) {
    const match = trimmed.match(regex);
    if (match?.[1]) return match[1];
  }
  return null;
}

export function isDirectVideoUrl(url?: string): boolean {
  if (!url) return false;
  if (extractYouTubeId(url)) return false;
  const lower = url.toLowerCase();
  return (
    lower.includes('.mp4') ||
    lower.includes('.webm') ||
    lower.includes('.ogg') ||
    lower.includes('.mov') ||
    lower.includes('.m4v') ||
    lower.includes('firebasestorage.googleapis.com') ||
    lower.includes('storage.googleapis.com') ||
    lower.startsWith('data:video/') ||
    lower.startsWith('blob:') ||
    lower.startsWith('http://') ||
    lower.startsWith('https://')
  );
}

export function getCourseThumbnail(course: Pick<TrainingCourseItem, 'thumbnailUrl' | 'videoUrl'>): string | null {
  if (course.thumbnailUrl && course.thumbnailUrl.trim()) {
    return course.thumbnailUrl.trim();
  }
  const ytId = extractYouTubeId(course.videoUrl);
  if (ytId) {
    return `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`;
  }
  return null;
}

/**
 * Extracts a JPEG frame File from a local video File so uploaded videos always get a real thumbnail.
 */
export async function captureVideoThumbnailFile(file: File): Promise<File | null> {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return null;
  if (!file.type.startsWith('video/')) return null;

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.src = objectUrl;

    let settled = false;
    const cleanup = (result: File | null) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(objectUrl);
      video.removeAttribute('src');
      resolve(result);
    };

    const timer = window.setTimeout(() => cleanup(null), 6000);

    video.onloadeddata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const targetTime = duration > 1 ? Math.min(1.0, duration * 0.2) : 0.1;
      try {
        video.currentTime = targetTime;
      } catch {
        // Fallback to current frame if seek fails
        video.onseeked?.(new Event('seeked'));
      }
    };

    video.onseeked = () => {
      window.clearTimeout(timer);
      try {
        const w = video.videoWidth || 640;
        const h = video.videoHeight || 360;
        const maxW = 720;
        const scale = w > maxW ? maxW / w : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(160, Math.round(w * scale));
        canvas.height = Math.max(90, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cleanup(null);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              cleanup(null);
              return;
            }
            const baseName = file.name.replace(/\.[^.]+$/, '') || 'video';
            cleanup(new File([blob], `${baseName}_thumb.jpg`, { type: 'image/jpeg' }));
          },
          'image/jpeg',
          0.82
        );
      } catch {
        cleanup(null);
      }
    };

    video.onerror = () => {
      window.clearTimeout(timer);
      cleanup(null);
    };
  });
}

export function formatSeconds(totalSeconds?: number): string {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function normalizeRoleForTraining(role?: string | null): 'user' | 'agent' | 'vendor' | 'admin' {
  const r = String(role || '').trim().toLowerCase();
  if (r === 'admin' || r === 'super_admin') return 'admin';
  if (r === 'vendor') return 'vendor';
  if (r === 'user' || r === 'candidate') return 'user';
  return 'agent';
}

export function isCourseVisibleToRole(
  course: TrainingCourseItem,
  userRole: 'user' | 'agent' | 'vendor' | 'admin'
): boolean {
  if (course.isActive === false) return false;
  if (userRole === 'admin') return true;
  const roles = Array.isArray(course.assignedRoles) && course.assignedRoles.length > 0
    ? course.assignedRoles
    : (['all'] as TrainingAudienceRole[]);
  if (roles.includes('all')) return true;
  if (roles.includes(userRole)) return true;
  if (userRole === 'agent' && roles.includes('user')) return true;
  return false;
}

export function formatRoleBadges(roles?: TrainingAudienceRole[]): string[] {
  if (!Array.isArray(roles) || roles.length === 0 || roles.includes('all')) {
    return ['All Roles'];
  }
  return roles.map((r) => {
    if (r === 'user') return 'User';
    if (r === 'agent') return 'Agent';
    if (r === 'vendor') return 'Vendor';
    return 'All Roles';
  });
}
