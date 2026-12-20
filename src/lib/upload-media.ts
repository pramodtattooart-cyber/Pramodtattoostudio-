import { getDownloadURL, ref, uploadBytes, type FirebaseStorage } from 'firebase/storage';

export interface UploadMediaOptions {
  /** Maximum width or height (px) when compressing images for inline fallback. */
  maxDimension?: number;
  /** JPEG quality (0..1) when compressing images for inline fallback. */
  quality?: number;
  /** Maximum raw byte size allowed for non-image inline fallback (e.g. PDF). */
  maxRawBytes?: number;
}

const FALLBACK_STORAGE_CODES = new Set([
  'storage/unknown',
  'storage/bucket-not-found',
  'storage/project-not-found',
  'storage/unauthorized',
  'storage/unauthenticated',
  'storage/retry-limit-exceeded',
  'storage/quota-exceeded',
]);

let storageUnavailable = false;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read the selected file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode the selected image.'));
    img.src = src;
  });
}

async function compressImageToDataUrl(
  file: File,
  maxDimension: number,
  quality: number
): Promise<string> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return readFileAsDataUrl(file);
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const naturalWidth = img.naturalWidth || img.width;
    const naturalHeight = img.naturalHeight || img.height;

    const render = (limit: number, q: number): string => {
      const scale = Math.min(1, limit / Math.max(naturalWidth, naturalHeight, 1));
      const targetWidth = Math.max(1, Math.round(naturalWidth * scale));
      const targetHeight = Math.max(1, Math.round(naturalHeight * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas compression unavailable in this browser.');
      }

      // Fill white so transparent PNGs convert cleanly to JPEG
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetWidth, targetHeight);
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
      return canvas.toDataURL('image/jpeg', q);
    };

    let dataUrl = render(maxDimension, quality);
    // Keep individual inline documents compact (~150KB) so multi-document Firestore records stay well under 1MB
    if (dataUrl.length > 180_000) {
      dataUrl = render(Math.min(maxDimension, 520), Math.min(quality, 0.52));
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function shouldFallbackFromStorageError(err: unknown): boolean {
  const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
  const message =
    typeof err === 'object' && err !== null && 'message' in err
      ? String((err as { message?: unknown }).message)
      : String(err ?? '');

  if (FALLBACK_STORAGE_CODES.has(code)) {
    return true;
  }
  return /404|storage\/unknown|bucket|network|failed to fetch|cors/i.test(message);
}

/**
 * Uploads a file to Firebase Storage when available, and automatically falls back to
 * compressed inline data URL encoding when the Firebase Storage bucket is not provisioned.
 */
export async function uploadMediaFile(
  storage: FirebaseStorage | null | undefined,
  storagePath: string,
  file: File,
  options: UploadMediaOptions = {}
): Promise<string> {
  const maxDimension = options.maxDimension ?? 640;
  const quality = options.quality ?? 0.65;
  const maxRawBytes = options.maxRawBytes ?? 200 * 1024;

  if (storage && !storageUnavailable) {
    try {
      const fileRef = ref(storage, storagePath);
      const snapshot = await uploadBytes(fileRef, file);
      return await getDownloadURL(snapshot.ref);
    } catch (err) {
      if (shouldFallbackFromStorageError(err)) {
        storageUnavailable = true;
        console.warn('Firebase Storage bucket is unavailable; using compressed inline document upload.');
      } else {
        console.warn('Firebase Storage upload failed; falling back to inline document upload.', err);
      }
    }
  }

  if (file.type.startsWith('image/')) {
    return compressImageToDataUrl(file, maxDimension, quality);
  }

  if (file.size <= maxRawBytes) {
    return readFileAsDataUrl(file);
  }

  throw new Error('Please upload an image (JPG/PNG) or a PDF under 200 KB.');
}
