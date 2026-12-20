
'use client';

import { useMemo, useState } from 'react';
import { useFirestore, useCollection, useUser } from '@/firebase';
import { collection, doc, limit, query, updateDoc, deleteDoc } from 'firebase/firestore';
import type { Vendor } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Eye, CheckCircle, XCircle, Ban, Edit, Trash2, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Link from 'next/link';

export default function VendorControlPage() {
  const { user, loading: authLoading } = useUser();
  const db = useFirestore();
  const vendorsQuery = useMemo(
    () => (db && user ? query(collection(db, 'vendors'), limit(250)) : null),
    [db, user]
  );
  const { data: vendors, loading } = useCollection<any>(vendorsQuery);
  const { toast } = useToast();

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingVendor, setEditingVendor] = useState<any | null>(null);
  const [viewingVendor, setViewingVendor] = useState<any | null>(null);
  const [editedFields, setEditedFields] = useState({ name: '', mobile: '', category: '' });

  const handleVendorStatusAction = async (vendorId: string, action: 'approve' | 'reject' | 'block' | 'unblock') => {
    if (!db) return;
    let newStatus = 'VERIFIED';
    if (action === 'reject' || action === 'block') newStatus = 'REJECTED';
    if (action === 'unblock') newStatus = 'VERIFIED';

    updateDoc(doc(db, 'vendors', vendorId), { status: newStatus })
      .then(() => {
        toast({ title: `Vendor ${action.charAt(0).toUpperCase() + action.slice(1)}`, description: `Vendor status updated globally.` });
      })
      .catch((err) => {
        console.error('Error updating vendor status:', err);
        toast({ title: 'Update Failed', description: 'Could not update vendor status.', variant: 'destructive' });
      });
  };
  
  const handleDeleteVendor = async (vendorId: string) => {
    if (!db) return;
    deleteDoc(doc(db, 'vendors', vendorId))
      .then(() => {
        toast({ title: 'Vendor Purged', description: 'Merchant node removed from grid.', variant: 'destructive' });
      })
      .catch((err) => {
        console.error('Error deleting vendor:', err);
        toast({ title: 'Delete Failed', description: 'Could not delete vendor.', variant: 'destructive' });
      });
  };
  
  const openEditModal = (vendor: any) => {
    setEditingVendor(vendor);
    setEditedFields({
      name: vendor.name || vendor.shopName || '',
      mobile: vendor.mobile || vendor.phone || '',
      category: vendor.category || '',
    });
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editingVendor || !db) return;
    updateDoc(doc(db, 'vendors', editingVendor.id), editedFields)
      .then(() => {
        toast({ title: 'Node Synchronized', description: 'Vendor data updated.' });
        setIsEditModalOpen(false);
      })
      .catch((err) => {
        console.error('Error updating vendor details:', err);
        toast({ title: 'Update Failed', description: 'Could not update vendor details.', variant: 'destructive' });
      });
  };

  const getStatusVariant = (status: string) => {
    switch (status) {
      case 'VERIFIED': return 'default'; 
      case 'REJECTED': return 'destructive';
      case 'PENDING': return 'secondary'; 
      default: return 'outline';
    }
  };

  return (
    <div className="space-y-10 pb-20">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl sm:text-4xl font-black text-slate-900 uppercase tracking-tight">Merchant Hub</h1>
      </div>
      <Card className="border-none shadow-sm rounded-3xl sm:rounded-[48px] overflow-hidden bg-white">
        <CardHeader className="p-6 sm:p-10 border-b bg-slate-50/50">
          <CardTitle className="text-2xl font-black uppercase">Vendor Control Grid</CardTitle>
          <CardDescription className="text-xs font-bold uppercase tracking-widest text-slate-500 mt-1">Audit complete vendor applications, address, location and verification status.</CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {authLoading || loading ? (
             <div className="py-32 text-center"><Loader2 className="h-10 w-10 animate-spin mx-auto text-blue-600" /></div>
          ) : !vendors || vendors.length === 0 ? (
            <p className="text-slate-400 font-black uppercase text-xs tracking-widest text-center py-20">No vendors found in current network.</p>
          ) : (
            <Table>
                <TableHeader className="bg-slate-50/80">
                  <TableRow className="border-slate-100">
                    <TableHead className="px-6 sm:px-10 py-6 font-black uppercase text-[10px] text-slate-500">Shop Identity</TableHead>
                    <TableHead className="font-black uppercase text-[10px] text-slate-500">Category</TableHead>
                    <TableHead className="font-black uppercase text-[10px] text-slate-500">Mobile &amp; Location</TableHead>
                    <TableHead className="text-center font-black uppercase text-[10px] text-slate-500">Status</TableHead>
                    <TableHead className="text-right pr-6 sm:pr-10 font-black uppercase text-[10px] text-slate-500">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(vendors ?? []).map((vendor: any) => (
                    <TableRow key={vendor.id} className="hover:bg-slate-50/50 border-slate-100 group transition-colors">
                      <TableCell className="px-6 sm:px-10 py-6">
                        <div className="font-black text-slate-900 text-sm uppercase">{vendor.shopName || vendor.name}</div>
                        <div className="text-[10px] font-bold text-slate-500 mt-0.5">Owner: {vendor.ownerName || vendor.name || 'N/A'}</div>
                        <div className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">ID: {String(vendor.id || '').slice(0, 8)}</div>
                      </TableCell>
                      <TableCell><Badge variant="secondary" className="bg-sky-50 text-sky-700 border-none uppercase text-[9px] font-black">{vendor.category || 'General'}</Badge></TableCell>
                      <TableCell className="text-xs font-bold text-slate-700">
                        <div>{vendor.mobile || vendor.phone || 'N/A'}</div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[200px]">{vendor.address || vendor.location || vendor.city || 'Location N/A'}</div>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant={getStatusVariant(vendor.status)} className="rounded-full px-3 py-1 font-black text-[9px] uppercase tracking-widest border-none shadow-sm">{vendor.status}</Badge>
                      </TableCell>
                      <TableCell className="text-right pr-6 sm:pr-10">
                        <div className="flex items-center justify-end gap-2">
                          <Button variant="outline" size="sm" onClick={() => setViewingVendor(vendor)} className="h-10 px-3 rounded-xl border-2 border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-600 hover:text-white font-black text-[10px] uppercase">
                            <Eye className="h-4 w-4 mr-1.5" /> View Full
                          </Button>
                          <Button variant="outline" size="icon" onClick={() => openEditModal(vendor)} className="h-10 w-10 rounded-xl border-2"><Edit className="h-4 w-4" /></Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild><Button variant="destructive" size="icon" className="h-10 w-10 rounded-xl"><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger>
                            <AlertDialogContent className="rounded-[40px] border-none shadow-4xl p-10"><AlertDialogHeader><AlertDialogTitle>PURGE NODE?</AlertDialogTitle><AlertDialogDescription>This will permanently remove this merchant signal from the global grid.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel className="rounded-2xl">Cancel</AlertDialogCancel><AlertDialogAction onClick={() => handleDeleteVendor(vendor.id)} className="bg-red-600 text-white rounded-2xl">PURGE</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
          )}
        </CardContent>
      </Card>

      {/* FULL VENDOR DETAILS MODAL */}
      <Dialog open={Boolean(viewingVendor)} onOpenChange={(open) => !open && setViewingVendor(null)}>
        <DialogContent className="max-w-3xl max-h-[90dvh] overflow-y-auto rounded-3xl p-6 sm:p-8 bg-white">
          {viewingVendor && (
            <div className="space-y-6">
              <DialogHeader className="border-b border-slate-200 pb-4">
                <DialogTitle className="text-2xl font-black uppercase text-slate-950">
                  {viewingVendor.shopName || viewingVendor.name || 'Vendor Full Details'}
                </DialogTitle>
              </DialogHeader>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                {[
                  ['Shop / Business Name', viewingVendor.shopName || viewingVendor.name],
                  ['Owner Name', viewingVendor.ownerName || viewingVendor.name],
                  ['Father Name', viewingVendor.fatherName],
                  ['Category', viewingVendor.category],
                  ['Mobile Number', viewingVendor.mobile || viewingVendor.phone],
                  ['Email', viewingVendor.email],
                  ['Full Address', viewingVendor.address || viewingVendor.fullAddress],
                  ['City / Village', viewingVendor.city || viewingVendor.hometown],
                  ['District / State / PIN', [viewingVendor.district, viewingVendor.state, viewingVendor.pincode].filter(Boolean).join(', ')],
                  ['GPS / Location', viewingVendor.location || viewingVendor.gps],
                  ['Vehicle / Hardware', [viewingVendor.vehicleType, viewingVendor.vehicleModel, viewingVendor.vehicleReg].filter(Boolean).join(' • ')],
                  ['Commission', viewingVendor.commission ? `₹ ${viewingVendor.commission}` : '₹ 250'],
                  ['Status', viewingVendor.status],
                  ['Added By Candidate', viewingVendor.candidateName || viewingVendor.candidateUid],
                ].map(([lbl, val]) => (
                  <div key={String(lbl)} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">{lbl}</p>
                    <p className="text-sm font-black text-slate-900 mt-1 break-words">{val || 'Not Provided'}</p>
                  </div>
                ))}
              </div>
              <DialogFooter className="flex flex-wrap gap-2 pt-3 border-t border-slate-200">
                <Button onClick={() => { handleVendorStatusAction(viewingVendor.id, 'approve'); setViewingVendor(null); }} className="bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase text-xs rounded-xl h-11">
                  <CheckCircle className="h-4 w-4 mr-1.5" /> Approve Vendor
                </Button>
                <Button variant="destructive" onClick={() => { handleVendorStatusAction(viewingVendor.id, 'reject'); setViewingVendor(null); }} className="font-black uppercase text-xs rounded-xl h-11">
                  <XCircle className="h-4 w-4 mr-1.5" /> Reject Vendor
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
      
       <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent className="rounded-[48px] p-12 border-none bg-white shadow-4xl">
            <DialogHeader className="mb-8"><DialogTitle className="text-3xl font-black uppercase">Edit Vendor Node</DialogTitle></DialogHeader>
            <div className="space-y-6 py-2">
                <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase text-slate-400">Business Nomenclature</Label>
                    <Input value={editedFields.name} onChange={(e) => setEditedFields(f => ({...f, name: e.target.value}))} className="h-14 bg-slate-50 border-none font-bold rounded-2xl px-6" />
                </div>
                <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase text-slate-400">Category Tag</Label>
                    <Input value={editedFields.category} onChange={(e) => setEditedFields(f => ({...f, category: e.target.value}))} className="h-14 bg-slate-50 border-none font-bold rounded-2xl px-6" />
                </div>
                 <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase text-slate-400">Frequency (Mobile)</Label>
                    <Input value={editedFields.mobile} onChange={(e) => setEditedFields(f => ({...f, mobile: e.target.value}))} className="h-14 bg-slate-50 border-none font-bold rounded-2xl px-6" />
                </div>
            </div>
            <DialogFooter className="mt-8 gap-4">
                <DialogClose asChild><Button variant="outline" className="h-14 flex-1 rounded-2xl">Abort</Button></DialogClose>
                <Button onClick={handleSaveEdit} className="h-14 flex-1 bg-blue-600 rounded-2xl text-white font-black uppercase tracking-widest">Sync Changes</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
