'use client';

import { useMemo, useState } from 'react';
import { useFirestore, useCollection, useUser } from '@/firebase';
import { collection, doc, updateDoc, setDoc, query, limit } from 'firebase/firestore';
import { evaluateAndSyncReferralEligibility } from '@/lib/referral-system';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  CheckCircle,
  XCircle,
  Briefcase,
  Phone,
  Loader2,
  Eye,
  Building2,
  Clock,
  FileText,
  User,
  MapPin,
  Bike,
  Smartphone,
  ShieldCheck,
  GraduationCap,
} from 'lucide-react';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import Image from 'next/image';

export default function JobApplicationsPage() {
  const { user } = useUser();
  const db = useFirestore();
  const appsCollection = useMemo(
    () => (db && user ? query(collection(db, 'applications'), limit(200)) : null),
    [db, user]
  );
  const { data: rawApps, loading } = useCollection<any>(appsCollection);
  const { toast } = useToast();
  const [selectedApp, setSelectedApp] = useState<any | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const apps = useMemo(() => {
    if (!rawApps) return [];
    return [...rawApps].sort((a, b) => {
      const aTime = a.submittedAt ? new Date(a.submittedAt).getTime() : 0;
      const bTime = b.submittedAt ? new Date(b.submittedAt).getTime() : 0;
      return bTime - aTime;
    });
  }, [rawApps]);

  const handleStatusUpdate = async (app: any, newStatus: 'Approved' | 'Rejected') => {
    if (!db || !app?.id) return;
    setProcessingId(app.id);
    const nowIso = new Date().toISOString();

    try {
      await updateDoc(doc(db, 'applications', app.id), {
        status: newStatus,
        reviewedAt: nowIso,
      });

      const targetUid = app.candidateUid || app.id;
      const profileRef = doc(db, 'candidates', targetUid);

      if (newStatus === 'Approved') {
        await setDoc(
          profileRef,
          {
            uid: targetUid,
            candidateId: app.candidateId || 'JC-' + Math.random().toString(36).substring(2, 6).toUpperCase(),
            name: app.personalInfo?.fullName || 'Partner User',
            fatherName: app.personalInfo?.fatherName || '',
            motherName: app.personalInfo?.motherName || '',
            dob: app.personalInfo?.dob || '',
            gender: app.personalInfo?.gender || '',
            email: app.personalInfo?.email || '',
            phone: app.personalInfo?.phone || '',
            hometown: app.addressDetails?.hometown || app.personalInfo?.hometown || '',
            address: app.addressDetails?.address || app.personalInfo?.address || '',
            landmark: app.addressDetails?.landmark || app.personalInfo?.landmark || '',
            city: app.addressDetails?.city || app.personalInfo?.city || '',
            district: app.addressDetails?.district || app.personalInfo?.district || '',
            state: app.addressDetails?.state || app.personalInfo?.state || '',
            pincode: app.addressDetails?.pincode || app.personalInfo?.pincode || '',
            gps: app.addressDetails?.gps || app.personalInfo?.gps || '',
            vehicleType: app.vehicleDetails?.vehicleType || app.personalInfo?.vehicleType || '',
            vehicleModel: app.vehicleDetails?.vehicleModel || app.personalInfo?.vehicleModel || '',
            vehicleReg: app.vehicleDetails?.vehicleReg || app.personalInfo?.vehicleReg || '',
            mobileBrand: app.mobileDetails?.mobileBrand || app.personalInfo?.mobileBrand || '',
            mobileModel: app.mobileDetails?.mobileModel || app.personalInfo?.mobileModel || '',
            mobileRam: app.mobileDetails?.mobileRam || app.personalInfo?.mobileRam || '',
            aadharNumber: app.personalInfo?.aadharNumber || '',
            panNumber: app.personalInfo?.panNumber || '',
            previousCompany: app.jobProof?.previousCompany || app.personalInfo?.previousCompany || '',
            jobExperienceDuration: app.jobProof?.jobExperienceDuration || app.personalInfo?.jobExperienceDuration || '',
            previousJobRole: app.jobProof?.previousJobRole || app.personalInfo?.previousJobRole || '',
            applicationStatus: 'Approved',
            kycStatus: 'Approved',
            adminApprovedAt: nowIso,
            updatedAt: nowIso,
          },
          { merge: true }
        );
        await evaluateAndSyncReferralEligibility(
          db,
          targetUid,
          { profileVerified: true },
          { uid: user?.uid, email: user?.email || '' }
        );
        toast({
          title: 'Documents Approved!',
          description: 'Candidate ka ट्रेनिंग फीस पेमेंट (Training Fee Payment) ab unlock ho gaya hai.',
        });
      } else {
        await setDoc(
          profileRef,
          {
            applicationStatus: 'Rejected',
            kycStatus: 'Rejected',
            updatedAt: nowIso,
          },
          { merge: true }
        );
        await evaluateAndSyncReferralEligibility(
          db,
          targetUid,
          { profileVerified: false },
          { uid: user?.uid, email: user?.email || '' }
        );
        toast({
          title: 'Application Rejected',
          description: 'Candidate has been notified to re-upload documents.',
          variant: 'destructive',
        });
      }

      if (selectedApp?.id === app.id) {
        setSelectedApp({ ...app, status: newStatus });
      }
    } catch (error) {
      console.error('Error updating application status:', error);
      toast({
        title: 'Error',
        description: 'Failed to update status. Check admin permissions.',
        variant: 'destructive',
      });
    } finally {
      setProcessingId(null);
    }
  };

  const getFullAddressString = (app: any) => {
    const a = app?.addressDetails || {};
    const p = app?.personalInfo || {};
    if (a.fullFormattedAddress || p.fullFormattedAddress) {
      return a.fullFormattedAddress || p.fullFormattedAddress;
    }
    return [a.address || p.address, a.landmark || p.landmark, a.city || p.city, a.district || p.district, a.state || p.state, a.pincode || p.pincode]
      .filter(Boolean)
      .join(', ');
  };

  return (
    <div className="space-y-8 pb-20">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2">
          <Badge className="bg-blue-600 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-widest shadow-lg shadow-blue-600/20">
            Full Application &amp; Document Review
          </Badge>
          <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight uppercase leading-none">
            Review Applications
          </h1>
          <p className="text-slate-600 font-bold text-sm">
            हर कैंडिडेट / वर्कर का पूरा फॉर्म देखें — नाम, पिता का नाम, पूरा पता, लोकेशन, व्हीकल, मोबाइल, अनुभव और सभी डॉक्यूमेंट।
          </p>
        </div>
      </header>

      <Card className="border-none shadow-sm rounded-3xl sm:rounded-[40px] overflow-hidden bg-white">
        <CardHeader className="bg-slate-50/70 p-6 sm:p-8 border-b border-slate-100">
          <CardTitle className="text-lg sm:text-xl font-black text-slate-900 uppercase">
            Incoming Applications ({apps.length})
          </CardTitle>
          <CardDescription className="text-xs font-bold text-slate-500 uppercase tracking-wider mt-1">
            Click &ldquo;View Full Form&rdquo; to inspect 100% of applicant details &amp; documents
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader className="bg-slate-50/80">
              <TableRow className="border-slate-100 hover:bg-transparent">
                <TableHead className="px-6 py-5 font-black uppercase text-[10px] tracking-[0.2em] text-slate-500">
                  Candidate &amp; Location
                </TableHead>
                <TableHead className="font-black uppercase text-[10px] tracking-[0.2em] text-slate-500">
                  Vehicle &amp; Job Proof
                </TableHead>
                <TableHead className="font-black uppercase text-[10px] tracking-[0.2em] text-slate-500 text-center">
                  Status
                </TableHead>
                <TableHead className="text-right pr-6 font-black uppercase text-[10px] tracking-[0.2em] text-slate-500">
                  Admin Action
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center py-24">
                    <Loader2 className="animate-spin h-10 w-10 text-blue-600 mx-auto" />
                  </TableCell>
                </TableRow>
              ) : apps.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center py-24 space-y-4">
                    <div className="bg-slate-50 h-20 w-20 rounded-[24px] flex items-center justify-center mx-auto text-slate-300">
                      <Briefcase className="h-10 w-10" />
                    </div>
                    <p className="text-slate-500 font-black uppercase text-xs tracking-widest">
                      No applications submitted yet.
                    </p>
                  </TableCell>
                </TableRow>
              ) : (
                apps.map((app) => {
                  const company = app.jobProof?.previousCompany || app.personalInfo?.previousCompany || 'Not Provided';
                  const duration =
                    app.jobProof?.jobExperienceDuration || app.personalInfo?.jobExperienceDuration || 'Not Provided';
                  const vehicle = app.vehicleDetails?.vehicleType || app.personalInfo?.vehicleType || 'Not Provided';
                  const hometown = app.addressDetails?.hometown || app.personalInfo?.hometown || app.personalInfo?.city || 'N/A';
                  const isApproved = app.status === 'Approved' || app.status === 'Verified';
                  const isBusy = processingId === app.id;

                  return (
                    <TableRow key={app.id} className="hover:bg-slate-50/70 transition-colors border-slate-100">
                      <TableCell className="px-6 py-5">
                        <div className="flex items-center gap-4">
                          <Avatar className="h-12 w-12 rounded-2xl border-2 border-slate-200 shadow-sm shrink-0">
                            <AvatarImage src={app.kycDocs?.photoUrl || `https://picsum.photos/seed/${app.id}/200/200`} />
                            <AvatarFallback className="font-black text-blue-600">
                              {(app.personalInfo?.fullName || 'C').slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0 space-y-0.5">
                            <div className="font-black text-slate-900 text-sm sm:text-base">
                              {app.personalInfo?.fullName || 'Anonymous'}
                            </div>
                            {app.personalInfo?.fatherName && (
                              <div className="text-[11px] font-bold text-slate-600">
                                S/O: {app.personalInfo.fatherName}
                              </div>
                            )}
                            <div className="text-[11px] font-bold text-slate-600 flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1">
                                <Phone className="h-3 w-3 shrink-0 text-blue-600" /> {app.personalInfo?.phone || 'N/A'}
                              </span>
                              <span className="inline-flex items-center gap-1 text-emerald-700">
                                <MapPin className="h-3 w-3 shrink-0" /> {hometown}
                              </span>
                            </div>
                            <div className="text-[10px] font-black text-blue-700 uppercase">
                              {app.jobTitle || (app.jobId === 'general' ? 'Open Position' : `Job: ${app.jobId}`)}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="py-5">
                        <div className="space-y-1 text-xs">
                          <div className="font-black text-slate-800 flex items-center gap-1.5">
                            <Bike className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                            <span>
                              {vehicle}
                              {app.personalInfo?.vehicleModel ? ` (${app.personalInfo.vehicleModel})` : ''}
                            </span>
                          </div>
                          <div className="font-bold text-slate-700 flex items-center gap-1.5">
                            <Building2 className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                            <span>{company}</span>
                          </div>
                          <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                            <span>{duration}</span>
                          </div>
                          <div className="text-[10px] font-bold text-slate-400 uppercase">
                            Applied: {app.submittedAt ? format(new Date(app.submittedAt), 'dd MMM, p') : 'Recently'}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-center py-5">
                        <Badge
                          className={cn(
                            'rounded-full px-3.5 py-1 font-black text-[10px] uppercase tracking-widest border-none shadow-sm',
                            isApproved
                              ? 'bg-emerald-100 text-emerald-700'
                              : app.status === 'Rejected'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-amber-100 text-amber-700'
                          )}
                        >
                          {app.status || 'Pending'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right pr-6 py-5">
                        <div className="flex items-center justify-end gap-2 flex-wrap">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedApp(app)}
                            className="h-10 px-3.5 rounded-xl border-2 border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-600 hover:text-white font-black text-[11px] uppercase tracking-wider shadow-sm"
                          >
                            <Eye className="h-4 w-4 mr-1.5" /> View Full Form
                          </Button>
                          {!isApproved && (
                            <Button
                              type="button"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => handleStatusUpdate(app, 'Approved')}
                              className="h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px] uppercase tracking-wider"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <>
                                  <CheckCircle className="h-3.5 w-3.5 mr-1.5" /> Approve
                                </>
                              )}
                            </Button>
                          )}
                          {app.status !== 'Rejected' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              disabled={isBusy}
                              onClick={() => handleStatusUpdate(app, 'Rejected')}
                              className="h-10 rounded-xl font-black text-[11px] uppercase tracking-wider"
                            >
                              <XCircle className="h-3.5 w-3.5 mr-1.5" /> Reject
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* COMPLETE FULL APPLICATION FORM INSPECTOR DIALOG */}
      <Dialog open={Boolean(selectedApp)} onOpenChange={(open) => !open && setSelectedApp(null)}>
        <DialogContent className="max-w-4xl max-h-[92dvh] overflow-y-auto rounded-3xl p-4 sm:p-8">
          {selectedApp && (
            <div className="space-y-6">
              {/* Top Profile Header */}
              <DialogHeader className="border-b border-slate-200 pb-4">
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <Avatar className="h-16 w-16 rounded-2xl border-2 border-indigo-200 shadow-md shrink-0">
                    <AvatarImage src={selectedApp.kycDocs?.photoUrl} />
                    <AvatarFallback className="font-black text-lg text-indigo-700 bg-indigo-50">
                      {(selectedApp.personalInfo?.fullName || 'C').slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="space-y-1 text-left">
                    <div className="flex flex-wrap items-center gap-2">
                      <DialogTitle className="text-xl sm:text-2xl font-black uppercase text-slate-950">
                        {selectedApp.personalInfo?.fullName || 'Candidate Full Application'}
                      </DialogTitle>
                      <Badge className="bg-indigo-100 text-indigo-800 border-none font-black text-[10px] uppercase">
                        {selectedApp.status || 'Pending'}
                      </Badge>
                    </div>
                    <DialogDescription className="text-xs font-bold text-slate-600">
                      Worker ID: <span className="font-mono font-black text-slate-900">{selectedApp.candidateId || selectedApp.id}</span> •
                      Job: <span className="font-black text-blue-700">{selectedApp.jobTitle || 'Field Partner'}</span> •
                      Applied:{' '}
                      <span className="font-black text-slate-900">
                        {selectedApp.submittedAt ? format(new Date(selectedApp.submittedAt), 'dd MMM yyyy, hh:mm a') : 'N/A'}
                      </span>
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              {/* SECTION 1: PERSONAL DETAILS */}
              <SectionCard title="1. व्यक्तिगत जानकारी (Personal Details)" icon={User} accent="text-blue-700 bg-blue-50">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  <DetailField label="Full Name (पूरा नाम)" value={selectedApp.personalInfo?.fullName} />
                  <DetailField label="Father's Name (पिता का नाम)" value={selectedApp.personalInfo?.fatherName} highlight />
                  <DetailField label="Mother's Name (माता का नाम)" value={selectedApp.personalInfo?.motherName} />
                  <DetailField label="Date of Birth (जन्म तिथि)" value={selectedApp.personalInfo?.dob} />
                  <DetailField label="Gender (लिंग)" value={selectedApp.personalInfo?.gender} />
                  <DetailField label="Mobile Number (मोबाइल)" value={selectedApp.personalInfo?.phone} highlight />
                  <DetailField label="Email ID (ईमेल)" value={selectedApp.personalInfo?.email} />
                  <DetailField label="Qualification (शिक्षा)" value={selectedApp.personalInfo?.highestQual} />
                  <DetailField label="Referral ID" value={selectedApp.referralId} />
                </div>
              </SectionCard>

              {/* SECTION 2: COMPLETE ADDRESS & LOCATION */}
              <SectionCard title="2. पूरा पता और लोकेशन (Complete Address & Location)" icon={MapPin} accent="text-emerald-700 bg-emerald-50">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  <DetailField
                    label="Hometown / Where From (कहां से हैं)"
                    value={selectedApp.addressDetails?.hometown || selectedApp.personalInfo?.hometown}
                    highlight
                  />
                  <DetailField
                    label="Village / City (गांव / शहर)"
                    value={selectedApp.addressDetails?.city || selectedApp.personalInfo?.city}
                  />
                  <DetailField
                    label="District (जिला)"
                    value={selectedApp.addressDetails?.district || selectedApp.personalInfo?.district}
                  />
                  <DetailField
                    label="State (राज्य)"
                    value={selectedApp.addressDetails?.state || selectedApp.personalInfo?.state}
                  />
                  <DetailField
                    label="PIN Code (पिन कोड)"
                    value={selectedApp.addressDetails?.pincode || selectedApp.personalInfo?.pincode}
                  />
                  <DetailField
                    label="Nearby Landmark (लैंडमार्क)"
                    value={selectedApp.addressDetails?.landmark || selectedApp.personalInfo?.landmark}
                  />
                  <div className="sm:col-span-2 md:col-span-3">
                    <DetailField
                      label="Complete Street / Full Address (पूरा पता)"
                      value={getFullAddressString(selectedApp)}
                      highlight
                    />
                  </div>
                  <div className="sm:col-span-2 md:col-span-3">
                    <DetailField
                      label="Live GPS / Current Location (करंट लोकेशन)"
                      value={selectedApp.addressDetails?.gps || selectedApp.personalInfo?.gps}
                    />
                  </div>
                </div>
              </SectionCard>

              {/* SECTION 3: VEHICLE & MOBILE HARDWARE DETAILS */}
              <SectionCard title="3. व्हीकल और मोबाइल जानकारी (Vehicle & Device Details)" icon={Bike} accent="text-indigo-700 bg-indigo-50">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  <DetailField
                    label="Vehicle Type (कौन सी व्हीकल है)"
                    value={selectedApp.vehicleDetails?.vehicleType || selectedApp.personalInfo?.vehicleType}
                    highlight
                  />
                  <DetailField
                    label="Vehicle Model (व्हीकल मॉडल)"
                    value={selectedApp.vehicleDetails?.vehicleModel || selectedApp.personalInfo?.vehicleModel}
                  />
                  <DetailField
                    label="Vehicle Reg No. (गाड़ी नंबर)"
                    value={selectedApp.vehicleDetails?.vehicleReg || selectedApp.personalInfo?.vehicleReg}
                  />
                  <DetailField
                    label="Mobile Brand (मोबाइल कंपनी)"
                    value={selectedApp.mobileDetails?.mobileBrand || selectedApp.personalInfo?.mobileBrand}
                  />
                  <DetailField
                    label="Mobile Model (मोबाइल मॉडल)"
                    value={selectedApp.mobileDetails?.mobileModel || selectedApp.personalInfo?.mobileModel}
                  />
                  <DetailField
                    label="Mobile RAM"
                    value={selectedApp.mobileDetails?.mobileRam || selectedApp.personalInfo?.mobileRam}
                  />
                  <div className="sm:col-span-2 md:col-span-3">
                    <DetailField
                      label="Extra Skills / Additional Info (अन्य जानकारी)"
                      value={selectedApp.personalInfo?.extraSkills}
                    />
                  </div>
                </div>
              </SectionCard>

              {/* SECTION 4: JOB PROOF & PREVIOUS EXPERIENCE */}
              <SectionCard title="4. जॉब प्रूफ और अनुभव (Job Proof & Work Experience)" icon={Briefcase} accent="text-amber-700 bg-amber-50">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  <DetailField
                    label="Previous Company (कंपनी का नाम)"
                    value={selectedApp.jobProof?.previousCompany || selectedApp.personalInfo?.previousCompany}
                    highlight
                  />
                  <DetailField
                    label="Experience Duration (कितने दिन जॉब किया)"
                    value={selectedApp.jobProof?.jobExperienceDuration || selectedApp.personalInfo?.jobExperienceDuration}
                    highlight
                  />
                  <DetailField
                    label="Previous Role / Post (पद)"
                    value={selectedApp.jobProof?.previousJobRole || selectedApp.personalInfo?.previousJobRole}
                  />
                  <DetailField
                    label="Training Fee Applicable"
                    value={`₹ ${Number(selectedApp.trainingFeeAmount || 1000).toLocaleString()}`}
                  />
                  <DetailField
                    label="Aadhaar Number (आधार नंबर)"
                    value={selectedApp.personalInfo?.aadharNumber}
                    mono
                  />
                  <DetailField
                    label="PAN Number (पैन नंबर)"
                    value={selectedApp.personalInfo?.panNumber}
                    mono
                  />
                </div>
              </SectionCard>

              {/* SECTION 5: ALL UPLOADED DOCUMENTS */}
              <SectionCard title="5. सभी अपलोड किए गए डॉक्यूमेंट (All Uploaded Documents)" icon={ShieldCheck} accent="text-rose-700 bg-rose-50">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <DocPreviewCard label="Worker Live Photo" url={selectedApp.kycDocs?.photoUrl} />
                  <DocPreviewCard label="Aadhaar Front" url={selectedApp.kycDocs?.aadharFrontUrl} />
                  <DocPreviewCard label="Aadhaar Back" url={selectedApp.kycDocs?.aadharBackUrl} />
                  <DocPreviewCard label="PAN Card" url={selectedApp.kycDocs?.panUrl} />
                  <DocPreviewCard label="Education / Skill Certificate" url={selectedApp.kycDocs?.schoolCert} />
                  <DocPreviewCard
                    label="Job Proof Document"
                    url={selectedApp.jobProof?.jobProofUrl || selectedApp.kycDocs?.jobProofUrl}
                  />
                </div>
              </SectionCard>

              {/* ACTION BAR */}
              <div className="flex flex-col sm:flex-row justify-end gap-3 pt-4 border-t border-slate-200">
                <Button
                  type="button"
                  variant="destructive"
                  disabled={processingId === selectedApp.id}
                  onClick={() => handleStatusUpdate(selectedApp, 'Rejected')}
                  className="h-12 rounded-xl font-black uppercase text-xs tracking-wider"
                >
                  <XCircle className="h-4 w-4 mr-2" /> Reject Application
                </Button>
                <Button
                  type="button"
                  disabled={processingId === selectedApp.id}
                  onClick={() => handleStatusUpdate(selectedApp, 'Approved')}
                  className="h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase text-xs tracking-wider"
                >
                  <CheckCircle className="h-4 w-4 mr-2" /> Approve &amp; Unlock Training Fee Payment
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SectionCard({
  title,
  icon: Icon,
  accent,
  children,
}: {
  title: string;
  icon: any;
  accent: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border-2 border-slate-200 bg-white overflow-hidden shadow-sm">
      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center gap-2.5">
        <span className={cn('w-7 h-7 rounded-lg flex items-center justify-center shrink-0', accent)}>
          <Icon className="w-4 h-4" />
        </span>
        <h3 className="text-xs sm:text-sm font-black uppercase tracking-wide text-slate-900">{title}</h3>
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

function DetailField({
  label,
  value,
  highlight = false,
  mono = false,
}: {
  label: string;
  value?: string | number | null;
  highlight?: boolean;
  mono?: boolean;
}) {
  const display = value !== undefined && value !== null && String(value).trim() !== '' ? String(value) : 'Not Provided';
  return (
    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
      <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">{label}</span>
      <span
        className={cn(
          'text-xs sm:text-sm font-black block break-words',
          highlight ? 'text-indigo-900' : 'text-slate-900',
          display === 'Not Provided' && 'text-slate-400 font-bold',
          mono && 'font-mono'
        )}
      >
        {display}
      </span>
    </div>
  );
}

function DocPreviewCard({ label, url }: { label: string; url?: string }) {
  const isPdf = typeof url === 'string' && url.startsWith('data:application/pdf');
  return (
    <div className="rounded-2xl border-2 border-slate-200 overflow-hidden bg-slate-50">
      <div className="px-3 py-2 bg-white border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
        <FileText className="h-3.5 w-3.5 text-blue-600 shrink-0" />
        <span className="truncate">{label}</span>
      </div>
      <div className="relative h-40 w-full flex items-center justify-center bg-slate-900/5">
        {url ? (
          isPdf ? (
            <div className="text-center p-4 space-y-2">
              <FileText className="h-8 w-8 text-blue-600 mx-auto" />
              <p className="text-xs font-bold text-slate-700">PDF Document Attached</p>
            </div>
          ) : (
            <Image src={url} alt={label} fill className="object-contain p-1" unoptimized />
          )
        ) : (
          <p className="text-xs font-bold text-slate-400">Not Uploaded</p>
        )}
      </div>
    </div>
  );
}
