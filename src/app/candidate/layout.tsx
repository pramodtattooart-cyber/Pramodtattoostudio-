'use client';

import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useUser } from '@/firebase';
import { useVendorAuth } from '@/hooks/useVendorAuth';
import { Loader2, Lock, LogIn, UserPlus } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export default function CandidateLayout({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useUser();
  const { loading: contextLoading } = useVendorAuth();
  const router = useRouter();

  useEffect(() => {
    if (!authLoading && !contextLoading && !user) {
      router.replace('/login');
    }
  }, [authLoading, contextLoading, user, router]);

  if (authLoading || contextLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
        <p className="text-xs font-black uppercase tracking-widest text-slate-500">
          Verifying Account Session...
        </p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto py-16 px-4">
        <Card className="box-3d-global rounded-3xl overflow-hidden">
          <CardHeader className="p-8 bg-gradient-to-br from-sky-100 via-blue-50 to-indigo-100 border-b-2 border-sky-200 text-slate-900 text-center space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-lg flex items-center justify-center mx-auto border-2 border-white">
              <Lock className="h-8 w-8" />
            </div>
            <CardTitle className="text-2xl font-black uppercase text-slate-900">Login Required</CardTitle>
            <CardDescription className="text-slate-700 font-bold text-sm">
              डैशबोर्ड खोलने के लिए पहले साइन अप या लॉगिन करें।
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Button asChild className="h-12 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase text-xs">
              <Link href="/login">
                <LogIn className="h-4 w-4 mr-2" /> Sign In
              </Link>
            </Button>
            <Button asChild variant="outline" className="h-12 rounded-xl border-2 font-black uppercase text-xs">
              <Link href="/signup">
                <UserPlus className="h-4 w-4 mr-2" /> Create Account
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
