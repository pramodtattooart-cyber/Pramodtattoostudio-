'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useUser } from '@/firebase';
import { useVendorAuth } from '@/hooks/useVendorAuth';
import { isAdminEmail, isAdminRole } from '@/lib/rbac';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ShieldAlert, Loader2, ArrowLeft, LogIn } from 'lucide-react';

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useUser();
  const { currentUser, loading: contextLoading } = useVendorAuth();
  const router = useRouter();
  const [hasAdminClaim, setHasAdminClaim] = useState(false);
  const [checkingClaims, setCheckingClaims] = useState(true);

  useEffect(() => {
    let active = true;
    if (authLoading) return;

    if (!user) {
      setHasAdminClaim(false);
      setCheckingClaims(false);
      router.replace('/admin-login');
      return;
    }

    if (isAdminEmail(user.email)) {
      if (user.emailVerified) {
        setHasAdminClaim(true);
        setCheckingClaims(false);
        return;
      }
      setHasAdminClaim(false);
      setCheckingClaims(false);
      router.replace('/admin-login');
      return;
    }

    setCheckingClaims(true);
    user
      .getIdTokenResult()
      .then((result) => {
        if (active) {
          const isClaimAdmin = Boolean(
            result.claims?.admin === true ||
              result.claims?.role === 'admin' ||
              result.claims?.role === 'super_admin'
          );
          setHasAdminClaim(isClaimAdmin);
          if (!isClaimAdmin) {
            router.replace('/candidate/dashboard');
          }
        }
      })
      .catch((err) => {
        console.error('Error checking admin token claims:', err);
        if (active) {
          setHasAdminClaim(false);
          router.replace('/candidate/dashboard');
        }
      })
      .finally(() => {
        if (active) setCheckingClaims(false);
      });

    return () => {
      active = false;
    };
  }, [user, authLoading, router]);

  if (authLoading || contextLoading || checkingClaims) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
        <p className="text-xs font-black uppercase tracking-widest text-slate-500">
          Verifying Admin Authorization...
        </p>
      </div>
    );
  }

  const isAuthorizedAdmin = Boolean(
    user &&
      ((isAdminEmail(user.email) && user.emailVerified) || hasAdminClaim) &&
      isAdminRole(currentUser?.role || (hasAdminClaim ? 'admin' : 'agent'))
  );

  if (!isAuthorizedAdmin) {
    return (
      <div className="max-w-lg mx-auto py-16 px-4">
        <Card className="box-3d-global rounded-3xl overflow-hidden">
          <CardHeader className="p-8 bg-gradient-to-br from-sky-100 via-indigo-50 to-rose-50 border-b-2 border-sky-200 text-slate-900 text-center space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-rose-500 to-orange-500 text-white shadow-lg flex items-center justify-center mx-auto border-2 border-white">
              <ShieldAlert className="h-8 w-8" />
            </div>
            <CardTitle className="text-2xl font-black uppercase text-slate-900">Admin Access Only</CardTitle>
            <CardDescription className="text-slate-700 font-bold text-sm">
              {user
                ? 'यह एडमिन पैनल केवल अधिकृत एडमिन अकाउंट के लिए है। एजेंट या वेंडर अकाउंट से एडमिन पैनल नहीं खुल सकता।'
                : 'एडमिन पैनल खोलने के लिए अधिकृत एडमिन ईमेल और पासवर्ड से लॉगिन करें।'}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {user ? (
                <Button
                  asChild
                  className="sm:col-span-2 h-12 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase text-xs"
                >
                  <Link href="/candidate/dashboard">
                    <ArrowLeft className="h-4 w-4 mr-2" /> Return to My Dashboard
                  </Link>
                </Button>
              ) : (
                <Button
                  asChild
                  className="sm:col-span-2 h-12 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase text-xs"
                >
                  <Link href="/admin-login">
                    <LogIn className="h-4 w-4 mr-2" /> Admin Login
                  </Link>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
