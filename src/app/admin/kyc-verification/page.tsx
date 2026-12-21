
'use client';

import { useFirestore, useCollection, useUser } from '@/firebase';
import { collection, doc, updateDoc, query, limit } from 'firebase/firestore';
import { evaluateAndSyncReferralEligibility } from '@/lib/referral-system';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { 
  CheckCircle, 
  XCircle, 
  Eye, 
  User, 
  Clock, 
  ShieldCheck, 
  Landmark,
  Image as ImageIcon,
  Loader2
} from 'lucide-react';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import type { CandidateProfile } from '@/lib/types';
import { useState, useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import Image from 'next/image';

export default function KycVerificationAdminPage() {
  const db = useFirestore();
  const { user } = useUser();
  const candidatesQuery = useMemo(
    () => (db ? query(collection(db, 'candidates'), limit(200)) : null),
    [db]
  );
  const { data: candidates, loading } = useCollection<CandidateProfile>(candidatesQuery);
  const { toast } = useToast();

  const pendingKyc = candidates?.filter(c => c.kycStatus === 'Pending') || [];

  const handleKycStatus = async (candidate: any, status: 'Approved' | 'Verified' | 'Rejected') => {
    if (!db) return;
    const nowIso = new Date().toISOString();
    const targetUid = candidate.uid || candidate.id;
    try {
      await updateDoc(doc(db, 'candidates', targetUid), {
        kycStatus: status,
        applicationStatus: status === 'Rejected' ? 'Rejected' : 'Approved',
        adminApprovedAt: status === 'Rejected' ? null : nowIso,
        updatedAt: nowIso,
      });
      if (candidate.applicationId) {
        await updateDoc(doc(db, 'applications', candidate.applicationId), {
          status: status === 'Rejected' ? 'Rejected' : 'Approved',
          reviewedAt: nowIso,
        }).catch(() => {});
      }
      await evaluateAndSyncReferralEligibility(
        db,
        targetUid,
        { profileVerified: status !== 'Rejected' },
        { uid: user?.uid, email: user?.email || '' }
      );
      toast({
        title: status === 'Rejected' ? 'Documents Rejected' : 'Approved!',
        description:
          status === 'Rejected'
            ? 'Candidate documents marked as Rejected.'
            : 'Candidate approved — Training Fee Payment is now unlocked.',
      });
    } catch (err) {
      console.error('Error updating KYC status:', err);
      toast({ title: 'Error', description: 'Failed to update status.', variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <header>
        <h1 className="text-3xl font-black text-slate-900 uppercase tracking-tight">KYC Verification Panel</h1>
        <p className="text-slate-500 font-medium">Review and verify business partner identities.</p>
      </header>

      <div className="grid md:grid-cols-3 gap-6">
         <StatsCard label="Pending KYC" val={pendingKyc.length} color="bg-amber-100 text-amber-700" icon={Clock} />
         <StatsCard label="Verified Total" val={candidates?.filter(c => c.kycStatus === 'Verified').length || 0} color="bg-emerald-100 text-emerald-700" icon={CheckCircle} />
         <StatsCard label="Total Rejected" val={candidates?.filter(c => c.kycStatus === 'Rejected').length || 0} color="bg-red-100 text-red-700" icon={XCircle} />
      </div>

      <Card className="border-none shadow-sm rounded-[40px] overflow-hidden bg-white">
        <CardHeader className="bg-slate-50/50 p-8 border-b border-slate-100">
           <CardTitle className="text-xl font-black text-slate-900 uppercase tracking-tight">Pending Verifications</CardTitle>
           <CardDescription className="text-xs font-bold text-slate-400 uppercase">Review uploaded documents and data</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-slate-50/80">
              <TableRow>
                <TableHead className="px-8 font-black uppercase text-[10px] tracking-widest py-5">Candidate</TableHead>
                <TableHead className="font-black uppercase text-[10px] tracking-widest">ID Proofs</TableHead>
                <TableHead className="font-black uppercase text-[10px] tracking-widest">Job Proof &amp; Company</TableHead>
                <TableHead className="font-black uppercase text-[10px] tracking-widest">Submitted On</TableHead>
                <TableHead className="text-right pr-8 font-black uppercase text-[10px] tracking-widest">Control</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={5} className="text-center py-20"><Loader2 className="animate-spin mx-auto h-8 w-8 text-slate-200" /></TableCell></TableRow>
              ) : pendingKyc.length === 0 ? (
                <TableRow><TableCell colSpan={5} className="text-center py-20 font-black uppercase text-xs text-slate-400 tracking-widest">No pending approvals found.</TableCell></TableRow>
              ) : pendingKyc.map((candidate: any) => (
                <TableRow key={candidate.uid || candidate.id} className="hover:bg-slate-50/50 transition-colors">
                  <TableCell className="px-8 py-6">
                    <div className="flex items-center gap-4">
                       <div className="bg-blue-100 p-2.5 rounded-2xl text-blue-600"><User className="h-5 w-5" /></div>
                       <div>
                          <div className="font-black text-slate-900">{candidate.name || 'Anonymous'}</div>
                          <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">ID: {candidate.candidateId}</div>
                       </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                        {candidate.aadharFrontUrl && <DocModal label="Aadhaar" url={candidate.aadharFrontUrl} />}
                        {candidate.panUrl && <DocModal label="PAN" url={candidate.panUrl} />}
                        {candidate.schoolCert && <DocModal label="Certificate" url={candidate.schoolCert} />}
                        {candidate.jobProofUrl && <DocModal label="Job Proof" url={candidate.jobProofUrl} />}
                        {candidate.selfieUrl && <DocModal label="Photo" url={candidate.selfieUrl} />}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-3">
                        <div className="bg-emerald-100 p-2 rounded-xl text-emerald-600"><Landmark className="h-3 w-3" /></div>
                        <div className="text-[11px] font-bold text-slate-700">
                            {candidate.previousCompany || candidate.bankName || 'N/A'} <br/>
                            <span className="text-[10px] text-slate-400">{candidate.jobExperienceDuration || candidate.ifscCode || ''}</span>
                        </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-[10px] font-bold text-slate-400 uppercase">
                    {candidate.kycSubmittedAt ? format(new Date(candidate.kycSubmittedAt), 'PPp') : 'Recently'}
                  </TableCell>
                  <TableCell className="text-right pr-8 space-x-2">
                     <Button onClick={() => handleKycStatus(candidate, 'Approved')} size="sm" className="h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 font-black text-[9px] uppercase px-4 text-white">Approve</Button>
                     <Button onClick={() => handleKycStatus(candidate, 'Rejected')} size="sm" variant="destructive" className="h-10 rounded-xl font-black text-[9px] uppercase px-4">Reject</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function DocModal({ label, url }: { label: string; url: string }) {
    return (
        <Dialog>
            <DialogTrigger asChild>
                <div className="h-10 w-10 bg-slate-100 rounded-xl flex items-center justify-center cursor-pointer hover:bg-blue-50 text-slate-400 hover:text-blue-600 border border-slate-200 shadow-sm transition-all group">
                    <ImageIcon className="h-5 w-5" />
                    <span className="absolute -top-1 -right-1 bg-blue-600 h-2 w-2 rounded-full hidden group-hover:block"></span>
                </div>
            </DialogTrigger>
            <DialogContent className="max-w-3xl rounded-[32px] overflow-hidden p-0 bg-black border-none">
                <div className="relative aspect-video w-full">
                    <Image src={url} alt={label} fill className="object-contain" unoptimized />
                </div>
                <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
                    <span className="font-black uppercase text-[10px] tracking-widest">{label} Document</span>
                </div>
            </DialogContent>
        </Dialog>
    )
}

function StatsCard({ label, val, color, icon: Icon }: any) {
    return (
        <Card className="border-none shadow-sm rounded-[32px] bg-white p-6">
            <div className="flex items-center justify-between">
                <div>
                   <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">{label}</p>
                   <p className="text-3xl font-black text-slate-900">{val}</p>
                </div>
                <div className={`p-4 rounded-2xl ${color}`}><Icon className="h-6 w-6" /></div>
            </div>
        </Card>
    )
}
