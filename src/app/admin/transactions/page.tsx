
'use client';

import { useFirestore, useCollection, useUser } from '@/firebase';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { 
  CreditCard, 
  Search, 
  Filter, 
  Download, 
  ExternalLink,
  Loader2,
  Calendar,
  IndianRupee,
  ArrowUpRight,
  ShieldCheck,
  Globe,
  Clock
} from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { useState, useMemo } from 'react';

export default function TransactionHistory() {
  const { user } = useUser();
  const db = useFirestore();
  const txnsQuery = useMemo(
    () => (db && user ? query(collection(db, 'transactions'), orderBy('createdAt', 'desc'), limit(200)) : null),
    [db, user]
  );
  const { data: txns, loading } = useCollection<any>(txnsQuery);
  
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = txns?.filter(t => 
    t.userName?.toLowerCase().includes(searchTerm.toLowerCase()) || 
    t.transactionId?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-10 pb-20 max-w-7xl mx-auto">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-8">
        <div className="space-y-3">
           <Badge className="bg-emerald-600 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-[0.3em] shadow-xl shadow-emerald-600/20">Ledger Audit 2025</Badge>
           <h2 className="text-5xl font-black text-slate-900 tracking-tighter uppercase leading-[0.85]">Transaction <br/> Analytics.</h2>
           <p className="text-slate-500 font-medium text-lg">Detailed audit trail of all gateway payments and subscription fees.</p>
        </div>
        <div className="flex gap-4">
           <Button variant="outline" className="h-16 px-10 rounded-3xl border-4 font-black uppercase text-[10px] tracking-widest bg-white shadow-sm">
              <Download className="mr-3 h-5 w-5 text-emerald-600" /> Export Statement
           </Button>
        </div>
      </header>

      <Card className="border-none shadow-sm rounded-[56px] overflow-hidden bg-white">
        <CardHeader className="p-12 border-b border-slate-50 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-8">
            <div className="relative max-w-lg w-full">
                <Search className="absolute left-6 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                <Input value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="Search by Transaction ID or Partner Name..." className="h-16 pl-16 rounded-3xl border-none bg-white font-bold shadow-inner" />
            </div>
            <div className="flex items-center gap-6">
                <div className="text-right">
                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Global Success Rate</p>
                    <p className="text-xl font-black text-emerald-600">99.8%</p>
                </div>
                <Button variant="outline" className="h-14 px-8 rounded-2xl border-4 font-black uppercase text-[10px] tracking-widest bg-white">
                   <Filter className="mr-2 h-4 w-4" /> Filter Status
                </Button>
            </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-slate-50/80">
              <TableRow className="border-slate-100 hover:bg-transparent">
                <TableHead className="px-12 py-8 font-black uppercase text-[10px] tracking-[0.3em] text-slate-400">Txn Context</TableHead>
                <TableHead className="font-black uppercase text-[10px] tracking-[0.3em] text-slate-400">Node Identifier</TableHead>
                <TableHead className="font-black uppercase text-[10px] tracking-[0.3em] text-slate-400">Financial Node</TableHead>
                <TableHead className="font-black uppercase text-[10px] tracking-[0.3em] text-slate-400 text-center">Net Amount</TableHead>
                <TableHead className="text-right pr-12 font-black uppercase text-[10px] tracking-[0.3em] text-slate-400">Gateway Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                  <TableRow><TableCell colSpan={5} className="text-center py-32"><Loader2 className="animate-spin h-10 w-10 text-emerald-600 mx-auto" /></TableCell></TableRow>
              ) : filtered?.length === 0 ? (
                  <TableRow><TableCell colSpan={5} className="text-center py-32 font-black uppercase text-slate-300">Blockchain clean.</TableCell></TableRow>
              ) : filtered?.map((t: any) => (
                <TableRow key={t.id} className="hover:bg-slate-50/50 transition-colors border-slate-100 group">
                  <TableCell className="px-12 py-10">
                    <div className="flex flex-col">
                        <span className="text-[11px] font-black text-indigo-600 uppercase tracking-[0.2em] mb-2 flex items-center gap-2">
                           <span className="h-1.5 w-1.5 bg-indigo-600 rounded-full animate-pulse"></span> ID: {t.transactionId?.toUpperCase()}
                        </span>
                        <span className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-2">
                           <Calendar className="h-3.5 w-3.5" /> {format(new Date(t.createdAt), 'dd MMM yyyy, HH:mm')}
                        </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="font-black text-slate-900 text-sm uppercase">{t.userName || 'System Node'}</div>
                    <div className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-1">Partner Tier Upgrade</div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600"><Globe className="h-5 w-5" /></div>
                        <span className="text-xs font-black text-slate-700 uppercase tracking-tighter">{t.gateway} Integration</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-center">
                    <div className="text-2xl font-black text-slate-900 flex items-baseline justify-center gap-1">
                        <span className="text-sm font-bold text-slate-400">₹</span>
                        {t.amount.toLocaleString()}
                    </div>
                  </TableCell>
                  <TableCell className="text-right pr-12">
                    <Badge className={cn(
                        "rounded-full px-5 py-1.5 font-black text-[9px] uppercase tracking-widest border-none shadow-sm",
                        t.status === 'Success' ? "bg-emerald-100 text-emerald-700" : t.status === 'Failed' ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"
                    )}>
                        <span className="flex items-center gap-2">
                            {t.status === 'Success' ? <ShieldCheck className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                            {t.status}
                        </span>
                    </Badge>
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
