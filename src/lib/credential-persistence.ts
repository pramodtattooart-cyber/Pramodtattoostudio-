'use client';

/**
 * Triggers the native browser Password Manager (Chrome / Edge on Windows,
 * Google Password Manager / Android Smart Lock, Safari Keychain on Mobile)
 * so the user can save their email + password once and never re-type it.
 */
export async function saveBrowserCredentials(params: {
  email: string;
  password: string;
  name?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const email = String(params.email || '').trim().toLowerCase();
  const password = String(params.password || '');
  if (!email || !password) return false;

  try {
    const win = window as unknown as {
      PasswordCredential?: new (data: { id: string; password: string; name?: string }) => Credential;
    };
    if (
      typeof win.PasswordCredential === 'function' &&
      typeof navigator !== 'undefined' &&
      navigator.credentials &&
      typeof navigator.credentials.store === 'function'
    ) {
      const cred = new win.PasswordCredential({
        id: email,
        password,
        name: (params.name || '').trim() || email.split('@')[0],
      });
      await navigator.credentials.store(cred);
      return true;
    }
  } catch {
    // Gracefully ignore in unsupported browsers or restricted iframes
  }
  return false;
}
