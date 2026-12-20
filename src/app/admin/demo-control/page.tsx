'use client';

import Link from 'next/link';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ShieldCheck, ArrowLeft, Database } from 'lucide-react';

export default function LiveProductionStatusPage() {
  return (
    <div className="max-w-3xl mx-auto py-16 px-4 space-y-8">
      <Card className="border-none shadow-xl rounded-[40px] bg-white overflow-hidden">
        <CardContent className="p-10 sm:p-14 text-center space-y-6">
          <div className="h-16 w-16 rounded-3xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
            <ShieldCheck className="h-8 w-8" />
          </div>
          <Badge className="bg-emerald-100 text-emerald-700 border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-widest">
            Live Production Mode Active
          </Badge>
          <h1 className="text-3xl font-black text-slate-900 uppercase tracking-tight">
            Original Data Only
          </h1>
          <p className="text-sm font-bold text-slate-600 max-w-lg mx-auto leading-relaxed">
            Demo and simulated data generation has been disabled across the entire platform. Every candidate,
            application, vendor record, payout, and transaction now comes exclusively from live Firestore records.
          </p>
          <div className="flex items-center justify-center gap-3 pt-4">
            <Link href="/admin/dashboard">
              <Button className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl h-12 px-6 font-black uppercase text-xs tracking-widest">
                <ArrowLeft className="mr-2 h-4 w-4" /> Back to Admin Dashboard
              </Button>
            </Link>
            <Link href="/admin/job-applications">
              <Button variant="outline" className="rounded-2xl h-12 px-6 font-black uppercase text-xs tracking-widest border-2">
                <Database className="mr-2 h-4 w-4" /> Live Applications
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
