'use client';

import { useState, useEffect, useMemo } from 'react';
import { useFirestore, useUser, useCollection, useDoc } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Crown,
  CheckCircle2,
  ChevronRight,
  Zap,
  Sparkles,
  Loader2,
  PlayCircle,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useRouter } from 'next/navigation';

export default function CandidatePricingPortal() {
  const { user } = useUser();
  const db = useFirestore();
  const router = useRouter();

  const plansRef = useMemo(() => (db ? collection(db, 'subscription_plans') : null), [db]);
  const { data: plans, loading } = useCollection<any>(plansRef);

  const profileRef = useMemo(() => (db && user ? doc(db, 'candidates', user.uid) : null), [db, user]);
  const { data: profile } = useDoc<any>(profileRef);

  const [isClient, setIsClient] = useState(false);
  useEffect(() => setIsClient(true), []);

  if (!isClient || loading) {
    return (
      <div className="flex flex-col items-center justify-center h-[70vh] gap-5">
        <Loader2 className="h-12 w-12 animate-spin text-sky-600" />
        <p className="text-xs font-black uppercase tracking-widest text-slate-500">
          Loading Live Membership Plans...
        </p>
      </div>
    );
  }

  const currentPlanId = profile?.subscription?.planId;
  const sortedPlans = [...(plans || [])].sort((a, b) => Number(a.price || 0) - Number(b.price || 0));

  return (
    <div className="space-y-10 pb-20 max-w-7xl mx-auto animate-in fade-in duration-500">
      <header className="box-3d-sky rounded-[36px] p-8 sm:p-12 text-center space-y-4">
        <div className="flex items-center justify-center">
          <Badge className="bg-gradient-to-r from-sky-600 to-indigo-600 text-white border-none px-5 py-1.5 rounded-full font-black text-[11px] uppercase tracking-widest shadow-md">
            Agent Plans &amp; Upgrades
          </Badge>
        </div>
        <h2 className="text-4xl sm:text-5xl font-black text-slate-950 tracking-tight uppercase leading-tight">
          Elevate Your <span className="text-sky-600">Earning Potential</span>
        </h2>
        <p className="text-slate-700 font-bold text-base sm:text-lg max-w-2xl mx-auto leading-relaxed">
          हाई-कमीशन कैंपेन, प्रीमियम ट्रेनिंग मॉड्यूल और फास्ट पेआउट अनलॉक करने के लिए अपना प्लान चुनें।
        </p>
      </header>

      {sortedPlans.length === 0 ? (
        <Card className="box-3d-global rounded-[32px] p-12 text-center space-y-4">
          <div className="h-16 w-16 rounded-2xl bg-sky-100 text-sky-600 flex items-center justify-center mx-auto">
            <AlertCircle className="h-8 w-8" />
          </div>
          <h3 className="text-xl font-black text-slate-950 uppercase">No Active Plans Published Yet</h3>
          <p className="text-sm font-bold text-slate-600 max-w-md mx-auto">
            जैसे ही नए सब्सक्रिप्शन प्लान पब्लिश होंगे, वे तुरंत यहां लाइव दिखने लगेंगे।
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {sortedPlans.map((plan, idx) => {
            const isCurrent = currentPlanId === plan.id;
            const isPopular = idx === 1 || Number(plan.price || 0) > 1000;
            const boxClass = idx % 3 === 0 ? 'box-3d-sky' : idx % 3 === 1 ? 'box-3d-lavender' : 'box-3d-emerald';
            const iconBg =
              idx % 3 === 0
                ? 'from-sky-500 to-blue-600'
                : idx % 3 === 1
                ? 'from-indigo-500 to-violet-600'
                : 'from-emerald-500 to-teal-600';

            return (
              <Card
                key={plan.id}
                className={cn(
                  boxClass,
                  'rounded-[36px] overflow-hidden relative flex flex-col transition-all duration-300',
                  isCurrent && 'ring-4 ring-emerald-400'
                )}
              >
                {isPopular && (
                  <div className="absolute top-6 right-6 z-10">
                    <Badge className="bg-amber-500 text-white border-none font-black uppercase text-[10px] tracking-wider px-3 py-1 shadow-md">
                      MOST POPULAR
                    </Badge>
                  </div>
                )}
                <CardHeader className="p-8 pb-6 border-b border-white/70 bg-white/60">
                  <div
                    className={cn(
                      'h-15 w-15 rounded-2xl bg-gradient-to-br flex items-center justify-center text-white shadow-lg border-2 border-white mb-5',
                      iconBg
                    )}
                  >
                    <Crown className="h-7 w-7" />
                  </div>
                  <CardTitle className="text-2xl sm:text-3xl font-black text-slate-950 uppercase tracking-tight leading-none mb-3">
                    {plan.name}
                  </CardTitle>
                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl font-black text-slate-950">
                      ₹{Number(plan.price || 0).toLocaleString()}
                    </span>
                    <span className="text-xs font-black text-slate-600 uppercase tracking-wider">
                      / {plan.durationDays || 30} Days
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="p-8 space-y-4 flex-1 bg-white/80">
                  <div className="space-y-3.5">
                    {(plan.benefits || []).map((b: string, i: number) => (
                      <div key={i} className="flex items-start gap-3">
                        <div className="h-6 w-6 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                          <CheckCircle2 className="h-4 w-4" />
                        </div>
                        <span className="text-sm font-bold text-slate-800">{b}</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
                <CardFooter className="p-8 pt-4 bg-white/80">
                  <Button
                    onClick={() => router.push(`/candidate/checkout?planId=${plan.id}`)}
                    disabled={isCurrent}
                    className={cn(
                      'w-full h-14 font-black uppercase tracking-wider text-sm rounded-2xl transition-all',
                      isCurrent
                        ? 'bg-emerald-100 text-emerald-800 border-2 border-emerald-300 opacity-100'
                        : 'btn-3d-primary text-white'
                    )}
                  >
                    {isCurrent ? (
                      <>
                        <ShieldCheck className="mr-2 h-5 w-5" /> Plan Active
                      </>
                    ) : (
                      <>
                        Activate Now <ChevronRight className="ml-2 h-5 w-5" />
                      </>
                    )}
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      {/* Bright Light 3D Benefits Banner */}
      <Card className="box-3d-lavender rounded-[36px] p-8 sm:p-12 relative overflow-hidden">
        <div className="grid md:grid-cols-2 gap-8 items-center">
          <div className="space-y-4">
            <div className="bg-gradient-to-br from-indigo-500 to-violet-600 w-fit p-4 rounded-2xl text-white shadow-lg border-2 border-white">
              <Sparkles className="h-8 w-8" />
            </div>
            <h3 className="text-3xl sm:text-4xl font-black text-slate-950 uppercase tracking-tight leading-tight">
              Verified Partner Advantage
            </h3>
            <p className="text-slate-700 text-base font-bold leading-relaxed">
              सर्टिफाइड पार्टनर्स को प्रायोरिटी वेरिफिकेशन, अनलिमिटेड ट्रेनिंग मॉड्यूल और सीधे बैंक/UPI पेआउट की सुविधा मिलती है।
            </p>
          </div>
          <div className="space-y-4">
            <FeatureLine icon={Zap} iconBg="from-sky-500 to-blue-600" label="Instant Live Plan Activation" />
            <FeatureLine icon={PlayCircle} iconBg="from-indigo-500 to-violet-600" label="Full HD Training Library" />
            <FeatureLine icon={ShieldCheck} iconBg="from-emerald-500 to-teal-600" label="Priority KYC & Payout Support" />
          </div>
        </div>
      </Card>
    </div>
  );
}

function FeatureLine({ icon: Icon, label, iconBg }: any) {
  return (
    <div className="flex items-center gap-4 bg-white/90 border-2 border-white rounded-2xl p-4 shadow-sm">
      <div className={cn('p-3 rounded-xl bg-gradient-to-br text-white shadow-md shrink-0', iconBg)}>
        <Icon className="h-6 w-6" />
      </div>
      <span className="text-base font-black text-slate-900 uppercase tracking-tight">{label}</span>
    </div>
  );
}
