
'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PlayCircle, ShieldCheck, FileText, CheckCircle2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';

export default function TrainingKycPage() {
  return (
    <div className="space-y-6">
       <header>
        <h1 className="text-3xl font-black text-gray-900">Training & KYC</h1>
        <p className="text-gray-500 font-medium">Verify partner documents and monitor training progress.</p>
      </header>

      <div className="grid md:grid-cols-2 gap-6">
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <PlayCircle className="text-primary" />
                    Training Modules
                </CardTitle>
                <CardDescription>Monitor how many partners completed the courses.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
                <div className="space-y-2">
                    <div className="flex justify-between text-sm font-bold">
                        <span>Onboarding Basics</span>
                        <span>85%</span>
                    </div>
                    <Progress value={85} className="h-2" />
                </div>
                <div className="space-y-2">
                    <div className="flex justify-between text-sm font-bold">
                        <span>Sales Strategy</span>
                        <span>42%</span>
                    </div>
                    <Progress value={42} className="h-2" />
                </div>
                <div className="space-y-2">
                    <div className="flex justify-between text-sm font-bold">
                        <span>Customer Support</span>
                        <span>12%</span>
                    </div>
                    <Progress value={12} className="h-2" />
                </div>
            </CardContent>
        </Card>

        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <ShieldCheck className="text-green-600" />
                    KYC Verification
                </CardTitle>
                <CardDescription>Review pending identity documents.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="p-4 border rounded-lg flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="bg-gray-100 p-2 rounded-full"><FileText className="h-5 w-5 text-gray-600" /></div>
                        <div>
                            <p className="font-bold text-sm">Adhaar Card</p>
                            <p className="text-xs text-gray-500">24 Pending Review</p>
                        </div>
                    </div>
                    <Badge variant="secondary">Review</Badge>
                </div>
                <div className="p-4 border rounded-lg flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="bg-gray-100 p-2 rounded-full"><FileText className="h-5 w-5 text-gray-600" /></div>
                        <div>
                            <p className="font-bold text-sm">PAN Card</p>
                            <p className="text-xs text-gray-500">12 Pending Review</p>
                        </div>
                    </div>
                    <Badge variant="secondary">Review</Badge>
                </div>
                <div className="p-4 border rounded-lg flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="bg-gray-100 p-2 rounded-full"><CheckCircle2 className="h-5 w-5 text-green-600" /></div>
                        <div>
                            <p className="font-bold text-sm">Bank Details</p>
                            <p className="text-xs text-gray-500">All Verified</p>
                        </div>
                    </div>
                    <Badge className="bg-green-100 text-green-700 hover:bg-green-100">Verified</Badge>
                </div>
            </CardContent>
        </Card>
      </div>
    </div>
  );
}
