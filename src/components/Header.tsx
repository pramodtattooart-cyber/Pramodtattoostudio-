'use client';

import { User, LogOut, Shield, Settings } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { isAdminRole } from '@/lib/rbac';
import { Button } from './ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { BrandLogo } from '@/components/BrandLogo';
import { InstallAppButton } from '@/components/pwa/InstallAppButton';

export function Header() {
  const [isMounted, setIsMounted] = useState(false);
  const pathname = usePathname();
  const { currentUser, logout } = useAuth();

  useEffect(() => {
    setIsMounted(true);
  }, []);

  if (!isMounted) {
    return (
      <header className="sticky top-0 z-50 w-full border-b bg-white dark:bg-slate-950 shadow-sm">
        <div className="container flex h-16 items-center justify-between">
          <BrandLogo variant="compact" />
        </div>
      </header>
    );
  }

  const isAgentRoute =
    pathname.startsWith('/candidate') || pathname.startsWith('/help-center');
  const canShowAdminLinks = isAdminRole(currentUser?.role) && !isAgentRoute;

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-white dark:bg-slate-950 shadow-sm">
      <div className="container flex h-16 items-center justify-between gap-2">
        <Link href="/" className="flex items-center">
          <BrandLogo variant="compact" />
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">
          <InstallAppButton compact />
          {currentUser ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="secondary"
                  size="sm"
                  className="rounded-2xl gap-2 border-2 border-sky-300 bg-gradient-to-r from-white via-sky-50 to-indigo-50 hover:from-sky-50 hover:to-indigo-100 text-indigo-950 font-black uppercase text-[11px] tracking-wider px-3.5 h-10 shadow-sm"
                >
                  <User className="h-4 w-4 text-indigo-600" />
                  <span>Profile</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="text-[10px] font-black uppercase text-gray-400">
                  My Profile &amp; Account
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild className="font-bold text-xs uppercase cursor-pointer">
                  <Link href="/candidate/profile" className="flex items-center">
                    <User className="mr-2 h-3.5 w-3.5 text-indigo-600" /> My Profile
                  </Link>
                </DropdownMenuItem>
                {canShowAdminLinks && (
                  <DropdownMenuItem asChild className="font-bold text-xs uppercase cursor-pointer">
                    <Link href="/admin/dashboard" className="flex items-center">
                      <Shield className="mr-2 h-3.5 w-3.5 text-blue-600" /> Admin Dashboard
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem asChild className="font-bold text-xs uppercase cursor-pointer">
                  <Link href="/candidate/dashboard" className="flex items-center">
                    <User className="mr-2 h-3.5 w-3.5 text-emerald-600" /> Agent Dashboard
                  </Link>
                </DropdownMenuItem>
                {canShowAdminLinks && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild className="font-bold text-xs uppercase cursor-pointer">
                      <Link href="/admin/settings" className="flex items-center">
                        <Settings className="mr-2 h-3.5 w-3.5 text-indigo-600" /> Admin Settings
                      </Link>
                    </DropdownMenuItem>
                  </>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => logout()}
                  className="text-destructive font-bold text-xs uppercase cursor-pointer"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>Sign Out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <div className="flex items-center gap-2">
              <Button
                asChild
                size="sm"
                variant="outline"
                className="border-indigo-300 text-indigo-700 hover:bg-indigo-50 font-bold uppercase text-[10px] tracking-widest px-4 h-9"
              >
                <Link href="/signup">Create Account</Link>
              </Button>
              <Button
                asChild
                size="sm"
                className="bg-[#1a233a] hover:bg-[#252f4a] font-bold uppercase text-[10px] tracking-widest px-5 h-9"
              >
                <Link href="/login">Portal Login</Link>
              </Button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
