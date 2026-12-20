import type { NextRequest } from 'next/server';
import { primaryAuth } from '@/lib/firebase-admin-auth';
import { isAdminRole, resolveAuthoritativeRole, type PlatformRole } from '@/lib/rbac';

export interface VerifiedAuthResult {
  ok: true;
  uid: string;
  email: string;
  role: PlatformRole;
  isAdmin: boolean;
}

export interface AuthFailureResult {
  ok: false;
  status: 401 | 403;
  error: string;
}

/**
 * Server-side Firebase ID Token + RBAC verification helper.
 * Import ONLY in Next.js API Route Handlers (server runtime).
 */
export async function verifyServerRequestAuth(
  request: Request | NextRequest,
  options?: { requireAdmin?: boolean }
): Promise<VerifiedAuthResult | AuthFailureResult> {
  const authHeader =
    request.headers.get('authorization') || request.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Authentication token required.' };
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return { ok: false, status: 401, error: 'Empty authentication token.' };
  }

  try {
    const decoded = await primaryAuth().verifyIdToken(token);
    const email = (decoded.email || '').trim().toLowerCase();
    const hasAdminClaim = Boolean(
      decoded.admin === true ||
        decoded.role === 'admin' ||
        decoded.role === 'super_admin'
    );
    const role = resolveAuthoritativeRole({
      email,
      emailVerified: decoded.email_verified === true,
      hasAdminClaim,
    });
    const adminAllowed = isAdminRole(role);

    if (options?.requireAdmin && !adminAllowed) {
      return {
        ok: false,
        status: 403,
        error:
          'Access Denied: Only authorized Admin or Super Admin accounts can access this endpoint.',
      };
    }

    return {
      ok: true,
      uid: decoded.uid,
      email,
      role,
      isAdmin: adminAllowed,
    };
  } catch (err: any) {
    const expired = err?.code === 'auth/id-token-expired';
    return {
      ok: false,
      status: 401,
      error: expired
        ? 'Session expired. Please sign in again.'
        : 'Invalid authentication session.',
    };
  }
}
