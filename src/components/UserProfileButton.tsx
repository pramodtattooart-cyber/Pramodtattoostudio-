'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { doc } from 'firebase/firestore';
import { User as UserIcon } from 'lucide-react';
import { useUser, useFirestore, useDoc } from '@/firebase';
import { useVendorAuth } from '@/hooks/useVendorAuth';
import { cn } from '@/lib/utils';

export interface UserProfileButtonProps {
  /** Optional override display name when already available in parent state */
  fallbackName?: string;
  /** Optional override avatar URL when already available in parent state */
  fallbackPhotoUrl?: string;
  /** Optional override to show immediately after inline account creation */
  forceVisible?: boolean;
  /** Skip extra Firestore read when parent already provides profile data */
  skipFirestoreFetch?: boolean;
  /** Target profile route (defaults to /candidate/profile) */
  href?: string;
  /** Compact variant for tight mobile headers */
  compact?: boolean;
  className?: string;
}

function getInitials(name?: string, email?: string): string {
  const source = (name || email?.split('@')[0] || 'U').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function UserProfileButton({
  fallbackName,
  fallbackPhotoUrl,
  forceVisible = false,
  skipFirestoreFetch = false,
  href = '/candidate/profile',
  compact = false,
  className,
}: UserProfileButtonProps) {
  const pathname = usePathname();
  const { user } = useUser();
  const db = useFirestore();
  const { currentUser } = useVendorAuth();

  const uid = user?.uid || currentUser?.uid || '';
  const profileRef = useMemo(
    () => (!skipFirestoreFetch && db && uid ? doc(db, 'candidates', uid) : null),
    [skipFirestoreFetch, db, uid]
  );
  const { data: profile } = useDoc<any>(profileRef);

  const hasAccount = Boolean(user || currentUser || forceVisible);
  if (!hasAccount) {
    return null;
  }

  const displayName =
    fallbackName?.trim() ||
    profile?.name?.trim() ||
    currentUser?.ownerName?.trim() ||
    user?.displayName?.trim() ||
    user?.email?.split('@')[0] ||
    'Profile';

  const firstName = displayName.split(/\s+/)[0] || 'Profile';
  const avatarSrc = fallbackPhotoUrl || profile?.selfieUrl || user?.photoURL || '';
  const initials = getInitials(displayName, user?.email || currentUser?.email);
  const isActive = pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link
      href={href}
      aria-label="Open My Profile"
      title={`My Profile • ${displayName}`}
      className={cn(
        'group inline-flex items-center gap-2 rounded-2xl border-2 transition-all duration-200 shrink-0 select-none',
        compact ? 'h-10 pl-1.5 pr-3' : 'h-11 pl-1.5 pr-3.5 sm:pr-4',
        isActive
          ? 'bg-gradient-to-r from-indigo-600 via-blue-600 to-sky-600 border-sky-200 text-white shadow-[0_4px_0_0_#1e3a8a,0_10px_20px_-4px_rgba(37,99,235,0.45)]'
          : 'bg-gradient-to-r from-white via-sky-50 to-indigo-50 hover:from-sky-50 hover:to-indigo-100 dark:from-slate-900 dark:via-slate-800 dark:to-indigo-950 border-sky-300 dark:border-indigo-700 text-slate-900 dark:text-white shadow-[0_4px_0_0_rgba(59,130,246,0.28),0_8px_16px_-4px_rgba(37,99,235,0.22)] hover:-translate-y-0.5 active:translate-y-0',
        className
      )}
    >
      <span className="relative flex items-center justify-center shrink-0">
        {avatarSrc ? (
          <img
            src={avatarSrc}
            alt={displayName}
            referrerPolicy="no-referrer"
            className={cn(
              'rounded-xl object-cover border-2 shadow-sm',
              compact ? 'w-7 h-7' : 'w-8 h-8',
              isActive ? 'border-white/90' : 'border-white dark:border-slate-700'
            )}
          />
        ) : (
          <span
            className={cn(
              'rounded-xl flex items-center justify-center font-black text-xs shadow-sm border-2',
              compact ? 'w-7 h-7' : 'w-8 h-8',
              isActive
                ? 'bg-white/20 text-white border-white/60'
                : 'bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-600 text-white border-white'
            )}
          >
            {initials || <UserIcon className="w-4 h-4" />}
          </span>
        )}
        <span
          className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900"
          aria-hidden="true"
        />
      </span>

      <span className="flex flex-col leading-none text-left min-w-0">
        <span
          className={cn(
            'text-[11px] sm:text-xs font-black uppercase tracking-wider truncate',
            isActive ? 'text-white' : 'text-indigo-950 dark:text-white'
          )}
        >
          Profile
        </span>
        <span
          className={cn(
            'hidden sm:block text-[10px] font-bold truncate max-w-[92px] mt-0.5',
            isActive ? 'text-sky-100' : 'text-sky-700 dark:text-sky-300'
          )}
        >
          {firstName}
        </span>
      </span>
    </Link>
  );
}
