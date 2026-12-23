'use client';

import { ReactNode, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  LayoutGrid,
  BadgeCheck,
  TrendingUp,
  Store,
  ShieldCheck,
  Gift,
  Wallet,
  IndianRupee,
  History,
  PlaySquare,
  Bell,
  Lock,
  FileText,
  Headphones,
  X,
  Menu,
  Gem,
  Search,
  LogOut,
  Plus,
  MonitorPlay,
  Inbox,
  Target,
  Zap,
  Settings,
  CreditCard,
  Briefcase,
  User as UserIcon,
  Link2,
  BookMarked,
  Trophy,
  Scale,
  Smartphone,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useUser, useFirestore, useDoc, useCollection } from '@/firebase';
import { collection, query, where, doc, limit } from 'firebase/firestore';
import { useVendorAuth } from '@/hooks/useVendorAuth';
import { ContactSupportStrip } from '@/components/ContactSupportFooter';
import { UserProfileButton } from '@/components/UserProfileButton';
import { BrandLogo } from '@/components/BrandLogo';
import { InstallAppButton } from '@/components/pwa/InstallAppButton';
import { isAdminRole, getRoleDisplayLabel } from '@/lib/rbac';

interface DashboardShellProps {
  children: ReactNode;
}

interface SidebarNavItem {
  type?: 'item';
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  /** Unique light pastel icon color tile (unselected state) */
  pastelTile: string;
  /** Prominent icon color tile when selected */
  activeTile: string;
  /** Selected highlight palette: light blue or light green */
  selectedTheme: 'blue' | 'green';
  /** Special standout styling for Business Diary */
  specialBadgeClass?: string;
  specialRowClass?: string;
}

interface SidebarSeparator {
  type: 'separator';
  label: string;
  dotColor: string;
}

type SidebarEntry = SidebarNavItem | SidebarSeparator;

export function DashboardShell({ children }: DashboardShellProps) {
  const pathname = usePathname();
  const { user } = useUser();
  const db = useFirestore();
  const { currentUser, logout } = useVendorAuth();
  const router = useRouter();

  const isPublicRoute =
    ['/apply', '/j', '/login', '/admin-login', '/signup', '/terms', '/privacy', '/returns', '/policies', '/offline'].some(
      (p) => pathname.startsWith(p)
    ) || pathname === '/';

  const profileRef = useMemo(
    () => (!isPublicRoute && db && user ? doc(db, 'candidates', user.uid) : null),
    [isPublicRoute, db, user]
  );
  const { data: profile } = useDoc<any>(profileRef);

  const alertsQuery = useMemo(
    () =>
      !isPublicRoute && db && user
        ? query(collection(db, 'notifications'), where('userId', '==', user.uid), limit(50))
        : null,
    [isPublicRoute, db, user]
  );
  const { data: alerts } = useCollection<any>(alertsQuery);
  const unreadAlertsCount = useMemo(
    () => alerts?.filter((a: any) => a.unread).length || 0,
    [alerts]
  );

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const autoHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearAutoHideTimer = useCallback(() => {
    if (autoHideTimerRef.current) {
      clearTimeout(autoHideTimerRef.current);
      autoHideTimerRef.current = null;
    }
  }, []);

  const scheduleAutoHide = useCallback(() => {
    clearAutoHideTimer();
    autoHideTimerRef.current = setTimeout(() => {
      setIsSidebarOpen(false);
      autoHideTimerRef.current = null;
    }, 5000);
  }, [clearAutoHideTimer]);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (isSidebarOpen) {
      scheduleAutoHide();
    } else {
      clearAutoHideTimer();
    }
    return () => clearAutoHideTimer();
  }, [isSidebarOpen, scheduleAutoHide, clearAutoHideTimer]);

  if (!isMounted && !isPublicRoute) {
    return (
      <div className="min-h-[100dvh] bg-gradient-to-br from-sky-50 via-white to-indigo-50 flex flex-col items-center justify-center gap-6 px-4">
        <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-600 flex items-center justify-center shadow-xl border-2 border-white">
          <Gem className="w-8 h-8 text-white animate-spin" />
        </div>
        <p className="text-xs font-black uppercase tracking-[0.4em] text-sky-700 animate-pulse text-center">
          Loading JobConnect Pro AI...
        </p>
      </div>
    );
  }

  if (isPublicRoute) {
    const isHomePage = pathname === '/';
    return (
      <main className="min-h-[100dvh] w-full flex flex-col overflow-x-hidden bg-gradient-to-br from-sky-50/70 via-white to-indigo-50/60 transition-colors duration-300">
        <div className="flex-1">{children}</div>
        {!isHomePage && (
          <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-6">
            <ContactSupportStrip compact />
          </div>
        )}
      </main>
    );
  }

  const toggleSidebar = () => setIsSidebarOpen((prev) => !prev);
  const closeSidebar = () => setIsSidebarOpen(false);

  // Strict RBAC check: ONLY super_admin or admin may see or open Admin controls
  const isAuthorizedAdmin = isAdminRole(currentUser?.role);
  const isAdminView = isAuthorizedAdmin && pathname.startsWith('/admin');
  const roleLabel = getRoleDisplayLabel(currentUser?.role);

  const adminNavItems: SidebarEntry[] = [
    {
      href: '/admin/dashboard',
      label: 'ANALYTICS & AGENTS',
      icon: LayoutGrid,
      pastelTile: 'bg-sky-100 text-sky-700 border-sky-200 dark:bg-sky-900/50 dark:text-sky-300 dark:border-sky-700',
      activeTile: 'bg-sky-600 text-white border-sky-400 shadow-sky-500/30',
      selectedTheme: 'blue',
    },
    {
      href: '/admin/notebook',
      label: 'BUSINESS DIARY',
      icon: BookMarked,
      badge: 'DIARY',
      pastelTile: 'bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 text-white border-amber-300 shadow-md shadow-orange-500/30',
      activeTile: 'bg-gradient-to-br from-amber-500 via-orange-600 to-rose-600 text-white border-amber-200 shadow-lg shadow-orange-500/40',
      specialBadgeClass: 'bg-gradient-to-r from-amber-500 to-rose-500 text-white shadow-sm',
      specialRowClass: 'border-amber-300 dark:border-amber-600/80',
      selectedTheme: 'blue',
    },
    {
      href: '/admin/script-notebook',
      label: 'SCRIPT NOTEBOOK',
      icon: FileText,
      badge: 'NOTES',
      pastelTile: 'bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-900/50 dark:text-indigo-300 dark:border-indigo-700',
      activeTile: 'bg-indigo-600 text-white border-indigo-400 shadow-indigo-500/30',
      selectedTheme: 'blue',
    },
    { type: 'separator', label: 'JOB SYSTEM • जॉब और ट्रेनिंग', dotColor: 'bg-sky-500' },
    {
      href: '/admin/jobs',
      label: 'POST NEW JOB',
      icon: Plus,
      pastelTile: 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-900/50 dark:text-emerald-300 dark:border-emerald-700',
      activeTile: 'bg-emerald-600 text-white border-emerald-400 shadow-emerald-500/30',
      selectedTheme: 'green',
    },
    {
      href: '/admin/job-postings',
      label: 'JOB ARCHIVE',
      icon: Briefcase,
      pastelTile: 'bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-900/50 dark:text-indigo-300 dark:border-indigo-700',
      activeTile: 'bg-blue-600 text-white border-blue-400 shadow-blue-500/30',
      selectedTheme: 'blue',
    },
    {
      href: '/admin/job-applications',
      label: 'APPLICATIONS & TRAINING',
      icon: Inbox,
      pastelTile: 'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-900/50 dark:text-purple-300 dark:border-purple-700',
      activeTile: 'bg-blue-600 text-white border-blue-400 shadow-blue-500/30',
      selectedTheme: 'blue',
    },
    {
      href: '/admin/training-management',
      label: 'TRAINING VIDEO',
      icon: MonitorPlay,
      pastelTile: 'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-900/50 dark:text-orange-300 dark:border-orange-700',
      activeTile: 'bg-emerald-600 text-white border-emerald-400 shadow-emerald-500/30',
      selectedTheme: 'green',
    },
    {
      href: '/admin/vendor-control',
      label: 'VENDOR CONTROL',
      icon: Store,
      pastelTile: 'bg-pink-100 text-pink-700 border-pink-200 dark:bg-pink-900/50 dark:text-pink-300 dark:border-pink-700',
      activeTile: 'bg-blue-600 text-white border-blue-400 shadow-blue-500/30',
      selectedTheme: 'blue',
    },
    {
      href: '/admin/commission-referrals',
      label: 'REFERRAL & ₹200 COMMISSION',
      icon: Gift,
      badge: 'NEW',
      pastelTile: 'bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-900/50 dark:text-indigo-300 dark:border-indigo-700',
      activeTile: 'bg-indigo-600 text-white border-indigo-400 shadow-indigo-500/30',
      selectedTheme: 'blue',
    },
    {
      href: '/admin/awards',
      label: 'AGENT AWARDS & MEDALS',
      icon: Trophy,
      badge: 'MEDALS',
      pastelTile: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-900/50 dark:text-amber-300 dark:border-amber-700',
      activeTile: 'bg-amber-600 text-white border-amber-400 shadow-amber-500/30',
      selectedTheme: 'blue',
    },
    {
      href: '/admin/referrals',
      label: 'REFERRAL VENDORS',
      icon: Store,
      pastelTile: 'bg-cyan-100 text-cyan-700 border-cyan-200 dark:bg-cyan-900/50 dark:text-cyan-300 dark:border-cyan-700',
      activeTile: 'bg-emerald-600 text-white border-emerald-400 shadow-emerald-500/30',
      selectedTheme: 'green',
    },
    {
      href: '/admin/multi-project',
      label: 'WEBSITE REFERRAL BRIDGE',
      icon: Target,
      pastelTile: 'bg-teal-100 text-teal-700 border-teal-200 dark:bg-teal-900/50 dark:text-teal-300 dark:border-teal-700',
      activeTile: 'bg-blue-600 text-white border-blue-400 shadow-blue-500/30',
      selectedTheme: 'blue',
    },
    { type: 'separator', label: 'FINANCE • पेमेंट और विड्रॉल', dotColor: 'bg-emerald-500' },
    {
      href: '/admin/payments',
      label: 'PAYMENTS & PAYOUTS',
      icon: IndianRupee,
      pastelTile: 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-900/50 dark:text-emerald-300 dark:border-emerald-700',
      activeTile: 'bg-emerald-600 text-white border-emerald-400 shadow-emerald-500/30',
      selectedTheme: 'green',
    },
    {
      href: '/admin/gateways',
      label: 'PAYMENT GATEWAYS',
      icon: Zap,
      pastelTile: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-900/50 dark:text-amber-300 dark:border-amber-700',
      activeTile: 'bg-emerald-600 text-white border-emerald-400 shadow-emerald-500/30',
      selectedTheme: 'green',
    },
    {
      href: '/admin/subscription-plans',
      label: 'TIERS & COMMISSIONS',
      icon: CreditCard,
      pastelTile: 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-900/50 dark:text-rose-300 dark:border-rose-700',
      activeTile: 'bg-blue-600 text-white border-blue-400 shadow-blue-500/30',
      selectedTheme: 'blue',
    },
    { type: 'separator', label: 'LEGAL, POLICIES & APP', dotColor: 'bg-violet-500' },
    {
      href: '/admin/legal-policies',
      label: 'LEGAL & POLICY MANAGEMENT',
      icon: Scale,
      badge: '12+',
      pastelTile: 'bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-900/50 dark:text-indigo-300 dark:border-indigo-700',
      activeTile: 'bg-indigo-600 text-white border-indigo-400 shadow-indigo-500/30',
      selectedTheme: 'blue',
    },
    {
      href: '/admin/pwa-settings',
      label: 'APP INSTALLATION (PWA)',
      icon: Smartphone,
      badge: 'APP',
      pastelTile: 'bg-sky-100 text-sky-700 border-sky-200 dark:bg-sky-900/50 dark:text-sky-300 dark:border-sky-700',
      activeTile: 'bg-sky-600 text-white border-sky-400 shadow-sky-500/30',
      selectedTheme: 'green',
    },
    {
      href: '/admin/site-content',
      label: 'POLICIES & HELP DESK',
      icon: Headphones,
      pastelTile: 'bg-fuchsia-100 text-fuchsia-700 border-fuchsia-200 dark:bg-fuchsia-900/50 dark:text-fuchsia-300 dark:border-fuchsia-700',
      activeTile: 'bg-emerald-600 text-white border-emerald-400 shadow-emerald-500/30',
      selectedTheme: 'green',
    },
    {
      href: '/admin/settings',
      label: 'GLOBAL SETTINGS',
      icon: Settings,
      pastelTile: 'bg-violet-100 text-violet-700 border-violet-200 dark:bg-violet-900/50 dark:text-violet-300 dark:border-violet-700',
      activeTile: 'bg-blue-600 text-white border-blue-400 shadow-blue-500/30',
      selectedTheme: 'blue',
    },
  ];

  const candidateNavItems: SidebarEntry[] = [
    {
      href: '/candidate/dashboard',
      label: 'MY HUB',
      icon: LayoutGrid,
      pastelTile: 'bg-sky-100 text-sky-700 border-sky-200 dark:bg-sky-900/50 dark:text-sky-300 dark:border-sky-700',
      activeTile: 'bg-sky-600 text-white border-sky-400 shadow-sky-500/30',
      selectedTheme: 'blue',
    },
    {
      href: '/candidate/notebook',
      label: 'BUSINESS DIARY',
      icon: BookMarked,
      badge: 'DIARY',
      pastelTile: 'bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 text-white border-amber-300 shadow-md shadow-orange-500/35',
      activeTile: 'bg-gradient-to-br from-amber-500 via-orange-600 to-rose-600 text-white border-amber-200 shadow-lg shadow-orange-500/45',
      specialBadgeClass: 'bg-gradient-to-r from-amber-500 to-rose-500 text-white shadow-sm',
      specialRowClass: 'border-amber-300 dark:border-amber-600/80',
      selectedTheme: 'green',
    },
    {
      href: '/candidate/script-notebook',
      label: 'SCRIPT NOTEBOOK',
      icon: FileText,
      badge: 'NOTES',
      pastelTile: 'bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-900/50 dark:text-indigo-300 dark:border-indigo-700',
      activeTile: 'bg-indigo-600 text-white border-indigo-400 shadow-indigo-500/30',
      selectedTheme: 'blue',
    },
    {
      href: '/candidate/id-card',
      label: 'PROFESSIONAL ID',
      icon: BadgeCheck,
      pastelTile: 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-900/50 dark:text-emerald-300 dark:border-emerald-700',
      activeTile: 'bg-emerald-600 text-white border-emerald-400 shadow-emerald-500/30',
      selectedTheme: 'green',
    },
    {
      href: '/candidate/performance',
      label: 'MY PERFORMANCE',
      icon: TrendingUp,
      pastelTile: 'bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-900/50 dark:text-indigo-300 dark:border-indigo-700',
      activeTile: 'bg-blue-600 text-white border-blue-400 shadow-blue-500/30',
      selectedTheme: 'blue',
    },
    {
      href: '/candidate/awards',
      label: 'MY MEDALS & AWARDS',
      icon: Trophy,
      pastelTile: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-900/50 dark:text-amber-300 dark:border-amber-700',
      activeTile: 'bg-amber-600 text-white border-amber-400 shadow-amber-500/30',
      selectedTheme: 'green',
    },
    { type: 'separator', label: 'VENDORS & REFERRALS', dotColor: 'bg-sky-500' },
    {
      href: '/candidate/vendors',
      label: 'MY VENDORS',
      icon: Store,
      pastelTile: 'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-900/50 dark:text-purple-300 dark:border-purple-700',
      activeTile: 'bg-blue-600 text-white border-blue-400 shadow-blue-500/30',
      selectedTheme: 'blue',
    },
    {
      href: '/candidate/referral',
      label: 'REFER ID & SYNC',
      icon: Link2,
      pastelTile: 'bg-cyan-100 text-cyan-700 border-cyan-200 dark:bg-cyan-900/50 dark:text-cyan-300 dark:border-cyan-700',
      activeTile: 'bg-emerald-600 text-white border-emerald-400 shadow-emerald-500/30',
      selectedTheme: 'green',
    },
    {
      href: '/candidate/kyc',
      label: 'VENDOR VERIFICATION',
      icon: ShieldCheck,
      pastelTile: 'bg-teal-100 text-teal-700 border-teal-200 dark:bg-teal-900/50 dark:text-teal-300 dark:border-teal-700',
      activeTile: 'bg-emerald-600 text-white border-emerald-400 shadow-emerald-500/30',
      selectedTheme: 'green',
    },
    {
      href: '/candidate/applications',
      label: 'MY APPLICATIONS',
      icon: FileText,
      pastelTile: 'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-900/50 dark:text-orange-300 dark:border-orange-700',
      activeTile: 'bg-blue-600 text-white border-blue-400 shadow-blue-500/30',
      selectedTheme: 'blue',
    },
    { type: 'separator', label: 'FINANCE & WALLET', dotColor: 'bg-emerald-500' },
    {
      href: '/candidate/wallet',
      label: 'MY WALLET',
      icon: Wallet,
      pastelTile: 'bg-lime-100 text-lime-700 border-lime-200 dark:bg-lime-900/50 dark:text-lime-300 dark:border-lime-700',
      activeTile: 'bg-emerald-600 text-white border-emerald-400 shadow-emerald-500/30',
      selectedTheme: 'green',
    },
    {
      href: '/candidate/withdraw',
      label: 'WITHDRAW MONEY',
      icon: IndianRupee,
      pastelTile: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-900/50 dark:text-amber-300 dark:border-amber-700',
      activeTile: 'bg-emerald-600 text-white border-emerald-400 shadow-emerald-500/30',
      selectedTheme: 'green',
    },
    {
      href: '/candidate/earnings',
      label: 'WITHDRAWAL HISTORY',
      icon: History,
      pastelTile: 'bg-pink-100 text-pink-700 border-pink-200 dark:bg-pink-900/50 dark:text-pink-300 dark:border-pink-700',
      activeTile: 'bg-blue-600 text-white border-blue-400 shadow-blue-500/30',
      selectedTheme: 'blue',
    },
    {
      href: '/candidate/pricing',
      label: 'PLANS & UPGRADES',
      icon: CreditCard,
      pastelTile: 'bg-sky-100 text-sky-700 border-sky-200 dark:bg-sky-900/50 dark:text-sky-300 dark:border-sky-700',
      activeTile: 'bg-emerald-600 text-white border-emerald-400 shadow-emerald-500/30',
      selectedTheme: 'green',
    },
    { type: 'separator', label: 'LEARNING & VAULT', dotColor: 'bg-purple-500' },
    {
      href: '/candidate/training',
      label: 'TRAINING CENTER',
      icon: PlaySquare,
      pastelTile: 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-900/50 dark:text-rose-300 dark:border-rose-700',
      activeTile: 'bg-blue-600 text-white border-blue-400 shadow-blue-500/30',
      selectedTheme: 'blue',
    },
    {
      href: '/candidate/notifications',
      label: 'NOTIFICATIONS',
      icon: Bell,
      badge: unreadAlertsCount ? String(unreadAlertsCount) : '',
      pastelTile: 'bg-yellow-100 text-yellow-700 border-yellow-200 dark:bg-yellow-900/50 dark:text-yellow-300 dark:border-yellow-700',
      activeTile: 'bg-blue-600 text-white border-blue-400 shadow-blue-500/30',
      selectedTheme: 'blue',
    },
    {
      href: '/candidate/vault',
      label: 'AUDIT VAULT',
      icon: Lock,
      pastelTile: 'bg-violet-100 text-violet-700 border-violet-200 dark:bg-violet-900/50 dark:text-violet-300 dark:border-violet-700',
      activeTile: 'bg-blue-600 text-white border-blue-400 shadow-blue-500/30',
      selectedTheme: 'blue',
    },
    { type: 'separator', label: 'LEGAL & SUPPORT', dotColor: 'bg-teal-500' },
    {
      href: '/candidate/policies',
      label: 'LEGAL & POLICIES',
      icon: Scale,
      pastelTile: 'bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-900/50 dark:text-indigo-300 dark:border-indigo-700',
      activeTile: 'bg-indigo-600 text-white border-indigo-400 shadow-indigo-500/30',
      selectedTheme: 'blue',
    },
    {
      href: '/help-center',
      label: 'SUPPORT CENTER',
      icon: Headphones,
      pastelTile: 'bg-fuchsia-100 text-fuchsia-700 border-fuchsia-200 dark:bg-fuchsia-900/50 dark:text-fuchsia-300 dark:border-fuchsia-700',
      activeTile: 'bg-emerald-600 text-white border-emerald-400 shadow-emerald-500/30',
      selectedTheme: 'green',
    },
  ];

  const currentNavItems = isAdminView ? adminNavItems : candidateNavItems;

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[#F5F7FB] dark:bg-[#060b16] text-slate-900 dark:text-slate-100 font-sans">
      <div
        className={cn(
          'fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-[60] transition-opacity duration-300',
          isSidebarOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        )}
        onClick={closeSidebar}
      />

      <aside
        onPointerMove={() => isSidebarOpen && scheduleAutoHide()}
        onPointerDown={() => isSidebarOpen && scheduleAutoHide()}
        onScrollCapture={() => isSidebarOpen && scheduleAutoHide()}
        className={cn(
          'fixed inset-y-0 left-0 w-[295px] sm:w-[305px] max-w-[86vw] h-full flex flex-col z-[70] transition-transform duration-200 ease-out border-r-2 border-slate-200 dark:border-slate-800 bg-gradient-to-b from-[#F0F7FF] via-[#F7FAFF] to-[#F3FAF7] dark:from-[#080e1c] dark:via-[#0b1325] dark:to-[#0f172a] p-3.5 sm:p-4 shrink-0 shadow-2xl',
          isSidebarOpen ? 'translate-x-0 pointer-events-auto' : '-translate-x-full pointer-events-none'
        )}
      >
        <div className="flex flex-col flex-1 min-h-0">
          <div className="sidebar-3d-box rounded-2xl p-2.5 flex items-center justify-between gap-2 mb-4 shrink-0">
            <Link href="/" onClick={closeSidebar} className="flex items-center min-w-0">
              <BrandLogo variant="compact" imageClassName="h-9 w-auto" className="border-none shadow-none px-1.5" />
            </Link>
            <button
              onClick={closeSidebar}
              aria-label="Close navigation menu"
              className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white flex items-center justify-center shrink-0 shadow-sm hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Strict Isolation: Admin-to-Agent switcher is ONLY visible inside Admin Dashboard (/admin/*). Never shown inside Agent Dashboard. */}
          {isAdminView && (
            <div className="grid grid-cols-2 gap-2.5 mb-4 shrink-0">
              <button
                type="button"
                onClick={() => {
                  closeSidebar();
                  router.push('/admin/dashboard');
                }}
                className="w-full flex flex-col items-start justify-between gap-1.5 px-3 py-2.5 rounded-2xl text-xs font-black tracking-wide uppercase cursor-pointer transition-all sidebar-3d-selected-blue"
              >
                <div className="w-full flex items-center justify-between">
                  <span className="w-7 h-7 rounded-lg flex items-center justify-center border bg-sky-600 text-white border-sky-400">
                    <LayoutGrid className="w-4 h-4 stroke-[2.5] shrink-0" />
                  </span>
                  <span className="px-1.5 py-0.5 rounded-md text-[9px] font-black bg-blue-600 text-white">
                    HQ
                  </span>
                </div>
                <span className="truncate w-full text-left">ADMIN HUB</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  closeSidebar();
                  router.push('/candidate/dashboard');
                }}
                className="w-full flex flex-col items-start justify-between gap-1.5 px-3 py-2.5 rounded-2xl text-xs font-black tracking-wide uppercase cursor-pointer transition-all sidebar-3d-box text-slate-900 dark:text-slate-100"
              >
                <div className="w-full flex items-center justify-between">
                  <span className="w-7 h-7 rounded-lg flex items-center justify-center border bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-900/50 dark:text-emerald-300 dark:border-emerald-700">
                    <UserIcon className="w-4 h-4 stroke-[2.5] shrink-0" />
                  </span>
                  <span className="px-1.5 py-0.5 rounded-md text-[9px] font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300">
                    USER
                  </span>
                </div>
                <span className="truncate w-full text-left">AGENT VIEW</span>
              </button>
            </div>
          )}

          <nav aria-label="Sidebar Navigation" className="flex-1 overflow-y-auto space-y-2.5 pr-1 pb-4 scrollbar-hide">
            {currentNavItems.map((item, idx) => {
              if (item.type === 'separator') {
                return (
                  <p
                    key={`sep-${idx}`}
                    className="text-[11px] font-black tracking-wider text-slate-700 dark:text-slate-300 px-2 pt-3 pb-0.5 uppercase flex items-center gap-2"
                  >
                    <span className={cn('w-2.5 h-2.5 rounded-full shadow-sm shrink-0', item.dotColor)} />
                    <span className="truncate">{item.label}</span>
                  </p>
                );
              }

              const isActive =
                pathname === item.href ||
                (item.href !== '/admin/dashboard' &&
                  item.href !== '/candidate/dashboard' &&
                  pathname.startsWith(`${item.href}/`));
              const Icon = item.icon;
              const selectedClass =
                item.selectedTheme === 'green'
                  ? 'sidebar-3d-selected-green'
                  : 'sidebar-3d-selected-blue';

              return (
                <Link
                  key={`nav-${idx}-${item.href}`}
                  href={item.href}
                  onClick={closeSidebar}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'group w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl text-xs font-black tracking-wide uppercase transition-all duration-200',
                    isActive
                      ? selectedClass
                      : cn('sidebar-3d-box text-slate-800 dark:text-slate-100', item.specialRowClass)
                  )}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span
                      className={cn(
                        'w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border shadow-sm transition-transform duration-200 group-hover:scale-105',
                        isActive
                          ? cn(item.activeTile, 'scale-105 shadow-md')
                          : item.pastelTile
                      )}
                    >
                      <Icon className="w-[18px] h-[18px] stroke-[2.6]" />
                    </span>
                    <span
                      className={cn(
                        'truncate font-black tracking-wide',
                        isActive
                          ? item.selectedTheme === 'green'
                            ? 'text-emerald-900 dark:text-emerald-200'
                            : 'text-blue-900 dark:text-sky-200'
                          : 'text-slate-900 dark:text-slate-100'
                      )}
                    >
                      {item.label}
                    </span>
                  </span>
                  {item.badge ? (
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-lg text-[10px] font-black shrink-0',
                        item.specialBadgeClass
                          ? item.specialBadgeClass
                          : isActive
                            ? item.selectedTheme === 'green'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-blue-600 text-white'
                            : 'bg-rose-500 text-white'
                      )}
                    >
                      {item.badge}
                    </span>
                  ) : isActive ? (
                    <span
                      className={cn(
                        'w-2 h-2 rounded-full shrink-0',
                        item.selectedTheme === 'green' ? 'bg-emerald-500' : 'bg-blue-500'
                      )}
                    />
                  ) : null}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="pt-3 border-t-2 border-white/80 dark:border-slate-800 shrink-0">
          <Link
            href="/candidate/profile"
            onClick={closeSidebar}
            className="sidebar-3d-box rounded-2xl p-3 flex items-center gap-3 hover:border-sky-300 transition-all"
          >
            {profile?.selfieUrl || user?.photoURL ? (
              <img
                src={profile?.selfieUrl || user?.photoURL || ''}
                alt={profile?.name || currentUser?.ownerName || 'Profile'}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-xl object-cover shrink-0 shadow-md border-2 border-white"
              />
            ) : (
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-600 to-indigo-700 text-white text-xs font-black flex items-center justify-center shrink-0 shadow-md uppercase">
                {(profile?.name || currentUser?.ownerName || 'U')[0]}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-black text-slate-950 dark:text-white leading-none truncate uppercase">
                {profile?.name || currentUser?.ownerName || 'Verified User'}
              </p>
              <p className="text-[10px] font-black text-emerald-700 dark:text-emerald-400 mt-1 truncate uppercase">
                ● {isAdminView ? roleLabel : 'MY PROFILE'}
              </p>
            </div>
          </Link>
        </div>
      </aside>

      <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        <header className="h-16 sm:h-20 lg:h-24 px-3 sm:px-6 lg:px-10 flex items-center justify-between gap-2 sticky top-0 z-50 shrink-0 bg-white/90 dark:bg-[#091020]/90 backdrop-blur-md border-b-2 border-sky-100 dark:border-slate-800 shadow-sm transition-colors duration-300">
          <div className="flex items-center gap-2.5 sm:gap-4 lg:gap-8 flex-1 min-w-0 max-w-4xl">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Open navigation menu"
              className="rounded-xl shrink-0 hover:bg-sky-100 dark:hover:bg-slate-800"
              onClick={toggleSidebar}
            >
              <Menu className="h-6 w-6" />
            </Button>

            <Link href="/" className="flex items-center min-w-0 shrink-0">
              <BrandLogo variant="compact" imageClassName="h-7 sm:h-8 w-auto" className="px-1.5 py-0.5" />
            </Link>

            <div className="flex-1 hidden md:block min-w-0">
              <div className="relative group">
                <Search className="absolute left-5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-[#0284C7] transition-colors" />
                <Input
                  placeholder="Search Dashboard..."
                  className="h-11 lg:h-14 pl-14 border-none bg-slate-100 dark:bg-slate-900 focus-visible:bg-white dark:focus-visible:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 font-bold text-sm rounded-[28px] shadow-inner transition-all w-full max-w-lg"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <InstallAppButton compact />
            {/* Strict Isolation: Only Admin Dashboard shows 'Open Agent Dashboard'. Agent Dashboard NEVER shows any Admin button. */}
            {isAdminView && (
              <Button
                type="button"
                onClick={() => router.push('/candidate/dashboard')}
                className="hidden sm:inline-flex h-10 px-4 rounded-2xl font-black uppercase text-[10px] tracking-wider bg-indigo-600 hover:bg-indigo-700 text-white shadow-md border-b-2 border-indigo-900"
              >
                Open Agent Dashboard
              </Button>
            )}
            <div className="hidden xl:flex items-center bg-[#EBF5FF] dark:bg-slate-900 p-1 rounded-2xl border-2 border-sky-200 dark:border-slate-700 shadow-inner">
              <span className="px-3 py-1.5 rounded-xl text-[10px] font-black uppercase bg-gradient-to-r from-[#0284C7] to-[#10B981] text-white shadow-md">
                {isAdminView ? 'ADMIN CONTROL' : 'AGENT DASHBOARD'}
              </span>
            </div>
            {user || currentUser ? (
              <>
                <UserProfileButton
                  fallbackName={profile?.name || currentUser?.ownerName || user?.displayName || ''}
                  fallbackPhotoUrl={profile?.selfieUrl || user?.photoURL || ''}
                  skipFirestoreFetch
                />
                <Button
                  onClick={() => logout()}
                  variant="ghost"
                  className="h-10 sm:h-11 px-3 sm:px-4 rounded-2xl font-black uppercase text-[10px] tracking-widest text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <LogOut className="h-4 w-4 sm:mr-1.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </Button>
              </>
            ) : (
              <Button
                asChild
                className="h-10 sm:h-11 px-4 sm:px-5 rounded-2xl font-black uppercase text-[10px] tracking-widest bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                <Link href="/login">Sign In</Link>
              </Button>
            )}
          </div>
        </header>

        <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-5 md:p-8 lg:p-10 scrollbar-hide bg-gradient-to-br from-[#EBF5FF] via-[#F5F3FF] to-[#ECFDF5] dark:from-[#060b16] dark:via-[#0b1224] dark:to-[#111827] transition-colors duration-300 flex flex-col">
          <div className="flex-1">{children}</div>
          <footer className="mt-10 pt-6 border-t border-slate-200/80 dark:border-slate-800/80">
            <ContactSupportStrip compact />
          </footer>
        </div>
      </main>
    </div>
  );
}
