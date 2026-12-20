
'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { 
  Briefcase, 
  IndianRupee, 
  Send,
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  Clock,
  Laptop,
  CheckCircle,
  FileText,
  AlertCircle,
  Trophy,
  History
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Progress } from '@/components/ui/progress';

export default function ApplicationFormPage() {
  const { toast } = useToast();
  const [step, setStep] = useState(1);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  const handleNext = () => setStep(prev => prev + 1);
  const handleBack = () => setStep(prev => prev - 1);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitted(true);
    toast({
      title: "Quotation Submitted Successfully!",
      description: "Your application is now under review by the admin team.",
    });
  };

  if (!isClient) return null;

  if (isSubmitted) {
    return (
      <div className="max-w-2xl mx-auto py-20 text-center animate-in fade-in duration-500">
        <div className="bg-emerald-100 text-emerald-600 h-24 w-24 rounded-full flex items-center justify-center mx-auto mb-8 shadow-xl shadow-emerald-100/50">
           <CheckCircle2 className="h-12 w-12" />
        </div>
        <h2 className="text-4xl font-black text-slate-900 uppercase tracking-tight mb-4">Quotation Sent!</h2>
        <p className="text-slate-500 font-medium mb-10 text-lg">
          Your job application and quotation have been received. We will notify you once the admin approves your proposal.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button asChild variant="outline" className="h-14 px-8 rounded-2xl font-black uppercase tracking-widest border-2">
                <a href="/candidate/dashboard">View Dashboard</a>
            </Button>
            <Button asChild className="h-14 px-8 bg-blue-600 hover:bg-blue-700 rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-blue-600/20">
                <a href="/candidate/applications">My Applications</a>
            </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-10 pb-16">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
           <Badge className="mb-3 bg-blue-600/10 text-blue-600 hover:bg-blue-600/10 border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-widest">
             Job Opportunity
           </Badge>
           <h2 className="text-4xl font-black text-slate-900 tracking-tight uppercase">Job Application & Quotation</h2>
           <p className="text-slate-500 font-medium text-sm mt-1">Please provide your work profile and expected earnings for current tasks.</p>
        </div>
        <div className="text-right">
           <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none mb-2">Step Progress</p>
           <div className="flex items-center gap-3">
              <span className="text-sm font-black text-blue-600">{Math.round((step / 3) * 100)}%</span>
              <div className="w-32">
                 <Progress value={(step / 3) * 100} className="h-1.5 bg-slate-100" />
              </div>
           </div>
        </div>
      </header>

      <Card className="border-none shadow-2xl rounded-[40px] overflow-hidden bg-white">
        <CardHeader className="bg-slate-50/50 border-b border-slate-100 p-10">
           <div className="flex items-center gap-4">
              <div className="bg-blue-600 p-3 rounded-2xl text-white shadow-lg shadow-blue-600/30">
                 {step === 1 ? <Briefcase className="h-6 w-6" /> : step === 2 ? <IndianRupee className="h-6 w-6" /> : <CheckCircle className="h-6 w-6" />}
              </div>
              <div>
                <CardTitle className="text-2xl font-black text-slate-900 uppercase tracking-tight">
                  {step === 1 ? 'Work Profile & Skills' : step === 2 ? 'Earnings & Availability' : 'Review Your Proposal'}
                </CardTitle>
                <CardDescription className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">
                  Step {step} of 3
                </CardDescription>
              </div>
           </div>
        </CardHeader>
        
        <CardContent className="p-10">
          <form onSubmit={handleSubmit}>
            {step === 1 && (
              <div className="space-y-8 animate-in slide-in-from-right-4 duration-500">
                <div className="grid md:grid-cols-2 gap-8">
                  <div className="space-y-3">
                    <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Select Job Role *</Label>
                    <Select defaultValue="data">
                      <SelectTrigger className="h-14 bg-slate-50 border-slate-100 font-bold rounded-2xl focus:ring-blue-600">
                        <SelectValue placeholder="Select a role..." />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        <SelectItem value="data">Data Entry Specialist</SelectItem>
                        <SelectItem value="quotation">Quotation Filling Agent</SelectItem>
                        <SelectItem value="form">Online Form Processor</SelectItem>
                        <SelectItem value="support">Customer Support Executive</SelectItem>
                        <SelectItem value="sales">Field Sales Associate</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-3">
                    <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Total Work Experience *</Label>
                    <Select defaultValue="1-2">
                        <SelectTrigger className="h-14 bg-slate-50 border-slate-100 font-bold rounded-2xl">
                           <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl">
                           <SelectItem value="fresher">Fresher (Beginner)</SelectItem>
                           <SelectItem value="1-2">1 - 2 Years</SelectItem>
                           <SelectItem value="2-5">2 - 5 Years</SelectItem>
                           <SelectItem value="5+">More than 5 Years</SelectItem>
                        </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-3">
                   <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Skills & Expertise *</Label>
                   <Input placeholder="e.g. Fast Typing, MS Excel, Customer Service, CRM" className="h-14 bg-slate-50 border-slate-100 font-bold rounded-2xl" />
                   <p className="text-[10px] text-slate-400 font-medium italic">Type your primary skills separated by commas.</p>
                </div>

                <div className="grid md:grid-cols-3 gap-6">
                    <FeatureBox icon={Laptop} label="Device" value="Laptop/Mobile" />
                    <FeatureBox icon={History} label="Last Job" value="None" />
                    <FeatureBox icon={Trophy} label="Verified" value="KYC Done" />
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-8 animate-in slide-in-from-right-4 duration-500">
                <div className="grid md:grid-cols-2 gap-8">
                  <div className="space-y-3">
                    <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Expected Daily Earnings (₹) *</Label>
                    <div className="relative">
                      <IndianRupee className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                      <Input type="number" placeholder="e.g. 500" className="h-14 bg-slate-50 border-slate-100 pl-12 font-black text-emerald-600 rounded-2xl text-lg" />
                    </div>
                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Note: Market standard is ₹400 - ₹800</p>
                  </div>
                  <div className="space-y-3">
                    <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Working Hours Commitment *</Label>
                    <div className="relative">
                       <Clock className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                       <Input type="number" placeholder="e.g. 4" className="h-14 bg-slate-50 border-slate-100 pl-12 font-bold rounded-2xl" />
                    </div>
                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">How many hours can you work per day?</p>
                  </div>
                </div>

                <div className="space-y-3">
                  <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Shift Preference</Label>
                  <Select defaultValue="flexible">
                    <SelectTrigger className="h-14 bg-slate-50 border-slate-100 font-bold rounded-2xl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="morning">Morning (9 AM - 2 PM)</SelectItem>
                      <SelectItem value="evening">Evening (3 PM - 8 PM)</SelectItem>
                      <SelectItem value="night">Night (8 PM - 12 AM)</SelectItem>
                      <SelectItem value="flexible">Flexible (Anytime)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-3">
                  <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Why should we hire you? (Short Note)</Label>
                  <Textarea placeholder="Explain your suitability for this job..." className="bg-slate-50 border-slate-100 font-medium min-h-[140px] rounded-3xl p-6 focus:ring-blue-600" />
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-8 animate-in slide-in-from-right-4 duration-500">
                 <div className="bg-slate-50 p-10 rounded-[40px] border border-slate-100 space-y-8">
                    <ReviewRow icon={Briefcase} label="Target Role" value="Quotation Filling Specialist" />
                    <ReviewRow icon={IndianRupee} label="Daily Quote" value="₹ 650 / Day" color="text-emerald-600" />
                    <ReviewRow icon={Clock} label="Availability" value="6 Hours • Morning Shift" />
                    
                    <div className="flex items-start gap-4 pt-4">
                        <div className="bg-white p-3 rounded-2xl shadow-sm"><FileText className="h-5 w-5 text-slate-400" /></div>
                        <div>
                           <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1">Your Statement</p>
                           <p className="text-sm font-medium text-slate-600 leading-relaxed italic">
                             &quot;I have completed the training and I am ready to work with full dedication. I ensure 100% accuracy in my data entries.&quot;
                           </p>
                        </div>
                    </div>
                 </div>

                 <div className="flex items-start gap-5 p-8 bg-blue-600 text-white rounded-[32px] shadow-2xl shadow-blue-600/30">
                    <div className="bg-white/20 p-3 rounded-2xl"><AlertCircle className="h-6 w-6" /></div>
                    <div>
                       <h4 className="font-black text-sm uppercase tracking-tight">Final Declaration</h4>
                       <p className="text-[11px] font-bold leading-relaxed opacity-90 mt-1">
                          I hereby declare that all information provided is accurate. I understand that selection is based on my profile, quote, and background check.
                       </p>
                    </div>
                 </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row justify-between mt-12 gap-4 pt-10 border-t border-slate-100">
              {step > 1 ? (
                <Button 
                  type="button"
                  variant="ghost" 
                  onClick={handleBack} 
                  className="h-16 px-12 font-black uppercase text-slate-400 tracking-widest rounded-2xl hover:bg-slate-100 transition-colors"
                >
                  <ChevronLeft className="mr-3 h-5 w-5" /> Previous
                </Button>
              ) : (
                <div className="hidden sm:block" />
              )}
              
              <Button 
                type={step === 3 ? "submit" : "button"}
                onClick={step < 3 ? handleNext : undefined}
                className={`h-16 px-14 ${step === 3 ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-600 hover:bg-blue-700'} font-black uppercase tracking-widest shadow-2xl rounded-2xl group transition-all active:scale-95`}
              >
                {step === 3 ? (
                  <>Final Submission <Send className="ml-3 h-5 w-5 group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform" /></>
                ) : (
                  <>Continue Step <ChevronRight className="ml-3 h-5 w-5 transition-transform group-hover:translate-x-1" /></>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
        <CardFooter className="bg-slate-50 p-8 flex justify-center border-t border-slate-100">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.4em]">JobConnect Pro • Secure Quotation Portal</p>
        </CardFooter>
      </Card>
    </div>
  );
}

function FeatureBox({ icon: Icon, label, value }: any) {
    return (
        <div className="flex flex-col items-center justify-center p-6 bg-slate-50 rounded-3xl border border-slate-100 text-center gap-2">
            <div className="bg-white p-2 rounded-xl shadow-sm"><Icon className="h-5 w-5 text-blue-600" /></div>
            <div>
                <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{label}</p>
                <p className="text-xs font-bold text-slate-900">{value}</p>
            </div>
        </div>
    );
}

function ReviewRow({ icon: Icon, label, value, color = "text-slate-900" }: any) {
    return (
        <div className="flex justify-between items-center pb-5 border-b border-slate-200">
           <div className="flex items-center gap-4">
              <div className="bg-white p-3 rounded-2xl shadow-sm"><Icon className="h-5 w-5 text-blue-600" /></div>
              <span className="text-[10px] font-black uppercase text-slate-400 tracking-[0.2em]">{label}</span>
           </div>
           <span className={`text-base font-black ${color}`}>{value}</span>
        </div>
    );
}
