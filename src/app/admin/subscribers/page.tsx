
'use client';

import { useFirestore, useCollection, useUser } from '@/firebase';
import { collection, doc, updateDoc, query, orderBy, limit } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { 
  Users, 
  Crown, 
  Clock, 
  ShieldCheck, 
  Ban, 
  RefreshCw, 
  Search,
  MoreHorizontal,
  Loader2,
  Calendar,
  Download
} from 'lucide-react';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from '@/components/ui/input';
import { useState, useMemo } from 'react';

export default function SubscriberDirectory() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();
  const subscribersQuery = useMemo(
    () => (db && user ? query(collection(db, 'candidates'), limit(200)) : null),
    [db, user]
  );
  const { data: subscribers, loading } = useCollection<any>(subscribersQuery);
  
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = subscribers?.filter(s => 
    s.name?.toLowerCase().includes(searchTerm.toLowerCase()) || 
    s.candidateId?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-10 pb-20 max-w-7xl mx-auto">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-8">
        <div className="space-y-3">
           <Badge className="bg-indigo-600 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-[0.3em] shadow-xl shadow-indigo-600/20">Operational Audit</Badge>
           <h2 className="text-5xl font-black text-slate-900 tracking-tighter uppercase leading-[0.85]">Subscribers <br/> Directory.</h2>
           <p className="text-slate-500 font-medium text-lg">Manage training access, manually activate plans, and track expiry dates.</p>
        </div>
        <div className="flex gap-4">
           <Button variant="outline" className="h-16 px-8 rounded-3xl border-4 font-black uppercase text-[10px] tracking-widest bg-white shadow-sm">
              <Download className="mr-3 h-5 w-5 text-indigo-600" /> Export CSV
           </Button>
        </div>
      </header>

      <Card className="border-none shadow-sm rounded-[56px] overflow-hidden bg-white">
        <CardHeader className="p-12 border-b border-slate-50 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-8">
            <div className="relative max-w-md w-full">
                <Search className="absolute left-6 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                <Input value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="Search Subscribers..." className="h-16 pl-16 rounded-3xl border-none bg-white font-bold shadow-inner" />
            </div>
            <div className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                <Users className="h-4 w-4" /> Total Pool: {subscribers?.length || 0}
            </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-slate-50/80">
              <TableRow className="border-slate-100 hover:bg-transparent">
                <TableHead className="px-12 py-8 font-black uppercase text-[10px] tracking-[0.3em] text-slate-400">Worker Identity</TableHead>
                <TableHead className="font-black uppercase text-[10px] tracking-[0.3em] text-slate-400">Subscription Status</TableHead>
                <TableHead className="font-black uppercase text-[10px] tracking-[0.3em] text-slate-400">Active Tier</TableHead>
                <TableHead className="font-black uppercase text-[10px] tracking-[0.3em] text-slate-400 text-center">Expiry</TableHead>
                <TableHead className="text-right pr-12 font-black uppercase text-[10px] tracking-[0.3em] text-slate-400">Control</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                  <TableRow><TableCell colSpan={5} className="text-center py-32"><Loader2 className="animate-spin h-10 w-10 text-indigo-600 mx-auto" /></TableCell></TableRow>
              ) : filtered?.length === 0 ? (
                  <TableRow><TableCell colSpan={5} className="text-center py-32 font-black uppercase text-slate-300">No matching nodes found.</TableCell></TableRow>
              ) : filtered?.map((s: any) => (
                <TableRow key={s.uid} className="hover:bg-slate-50/50 transition-colors border-slate-100 group">
                  <TableCell className="px-12 py-10">
                    <div className="flex items-center gap-6">
                       <Avatar className="h-16 w-16 border-4 border-slate-50 shadow-sm group-hover:scale-110 transition-transform">
                          <AvatarImage src={s.selfieUrl || `https://picsum.photos/seed/${s.uid}/200/200`} />
                          <AvatarFallback className="font-black text-indigo-600">UN</AvatarFallback>
                       </Avatar>
                       <div>
                          <div className="font-black text-slate-900 text-lg uppercase leading-none">{s.name || 'Worker Node'}</div>
                          <div className="text-[10px] font-black text-indigo-600 uppercase tracking-widest mt-2">{s.candidateId}</div>
                       </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge className={cn(
                        "rounded-full px-4 py-1.5 font-black text-[9px] uppercase tracking-widest border-none shadow-sm",
                        s.subscription?.status === 'Active' ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-400"
                    )}>
                        {s.subscription?.status || 'In-active'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-xl bg-amber-50 flex items-center justify-center text-amber-500 shadow-sm"><Crown className="h-5 w-5" /></div>
                        <span className="text-xs font-black text-slate-700 uppercase tracking-tighter">{s.subscription?.planName || 'Basic Tier'}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-center">
                    <div className="flex flex-col items-center">
                        <span className="text-xs font-black text-slate-900">{s.subscription?.expiryDate ? format(new Date(s.subscription.expiryDate), 'dd MMM yyyy') : 'N/A'}</span>
                        <span className="text-[9px] font-bold text-slate-400 uppercase mt-1">Global Expiry</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-right pr-12">
                     <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-12 w-12 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-2xl">
                                <MoreHorizontal className="h-6 w-6" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-64 rounded-[28px] p-3 shadow-3xl border-none">
                            <DropdownMenuLabel className="text-[10px] font-black uppercase text-slate-400 tracking-[0.2em] px-4 py-3">Override Controls</DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="rounded-xl font-bold text-xs uppercase text-emerald-600 h-12 cursor-pointer"><ShieldCheck className="mr-3 h-4 w-4" /> Activate Sub</DropdownMenuItem>
                            <DropdownMenuItem className="rounded-xl font-bold text-xs uppercase text-blue-600 h-12 cursor-pointer"><RefreshCw className="mr-3 h-4 w-4" /> Extend Period</DropdownMenuItem>
                            <DropdownMenuItem className="rounded-xl font-bold text-xs uppercase text-red-600 h-12 cursor-pointer"><Ban className="mr-3 h-4 w-4" /> Terminate Access</DropdownMenuItem>
                        </DropdownMenuContent>
                     </DropdownMenu>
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
