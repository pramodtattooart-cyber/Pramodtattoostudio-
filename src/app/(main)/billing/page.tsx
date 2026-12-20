
'use client';

import { useState, useRef, useEffect, useCallback, ChangeEvent } from 'react';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import type { ProfileData, BillBookEntry } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useFieldArray, useForm } from 'react-hook-form';
import SignatureCanvas from 'react-signature-canvas';
import { useToast } from '@/hooks/use-toast';
import { PlusCircle, Trash2, Eraser, Save, AlertTriangle, Share2, User, Camera, History } from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { QRCodeSVG } from 'qrcode.react';
import Image from 'next/image';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { useRouter } from 'next/navigation';


const BILLS_STORAGE_KEY = 'dukaango-billbook';
const PROFILE_STORAGE_KEY = 'dukaango-profile';

type BillFormValues = {
  invoiceNumber: string;
  date: string;
  dueDate: string;
  customerName: string;
  customerAddress: string;
  customerPhone?: string;
  paymentMode: string;
  items: { description: string; price: string }[];
  notes: string;
};

export default function BillBookPage() {
  const [profile] = useLocalStorage<ProfileData>(PROFILE_STORAGE_KEY, {});
  const [bills, setBills] = useLocalStorage<BillBookEntry[]>(BILLS_STORAGE_KEY, []);
  const [isClient, setIsClient] = useState(false);
  const sigCanvas = useRef<SignatureCanvas>(null);
  const { toast } = useToast();
  const router = useRouter();
  const [upiQrValue, setUpiQrValue] = useState('');
  const [customerLogo, setCustomerLogo] = useState<string | null>(null);
  const customerLogoInputRef = useRef<HTMLInputElement>(null);

  const { register, control, handleSubmit, watch, reset, getValues } = useForm<BillFormValues>({
    defaultValues: {
      invoiceNumber: '',
      date: '',
      dueDate: '',
      customerName: '',
      customerAddress: '',
      customerPhone: '',
      paymentMode: 'Cash',
      items: [{ description: '', price: '' }],
      notes: 'Goods once sold will not be returned; payment should be made in full before delivery.',
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'items',
  });

  const items = watch('items');
  const total = items.reduce((sum, item) => sum + (parseFloat(item.price) || 0), 0);
  
  useEffect(() => {
    setIsClient(true);
    // Initialize random/date values on client side to avoid hydration mismatch
    reset({
      ...getValues(),
      invoiceNumber: `#${Math.floor(1000 + Math.random() * 9000)}`,
      date: new Date().toISOString().split('T')[0],
    });
  }, [reset, getValues]);

  useEffect(() => {
    if (isClient && profile.upiId && total > 0) {
      const upiString = `upi://pay?pa=${profile.upiId}&pn=${encodeURIComponent(profile.businessName || 'Vendor')}&am=${total.toFixed(2)}&cu=INR&tn=BillPayment`;
      setUpiQrValue(upiString);
    } else {
      setUpiQrValue('');
    }
  }, [total, profile, isClient]);

  const clearSignature = () => {
    sigCanvas.current?.clear();
  };
  
  const handleDeleteBill = (billId: string) => {
    setBills(prev => prev.filter(b => b.id !== billId));
    toast({
        title: "Bill Deleted",
        description: "The bill has been removed from your history.",
        variant: "destructive"
    });
  };

  const handleCustomerLogoChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) { // 5MB limit
        toast({
          title: "Image too large",
          description: "Please select an image smaller than 5MB.",
          variant: "destructive",
        });
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setCustomerLogo(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const onSubmit = (data: BillFormValues) => {
    if (sigCanvas.current?.isEmpty()) {
      toast({
        title: 'Signature Required',
        description: 'Please have the customer sign the bill.',
        variant: 'destructive',
      });
      return;
    }

    const signatureDataUrl = sigCanvas.current?.toDataURL('image/png');

    const newBill: BillBookEntry = {
      id: crypto.randomUUID(),
      invoiceNumber: data.invoiceNumber,
      date: new Date(data.date).toISOString(),
      dueDate: data.dueDate ? new Date(data.dueDate).toISOString() : undefined,
      customerName: data.customerName,
      customerAddress: data.customerAddress,
      customerPhone: data.customerPhone,
      customerLogoUrl: customerLogo || undefined,
      paymentMode: data.paymentMode,
      items: data.items.map(item => ({
        description: item.description,
        price: parseFloat(item.price) || 0,
      })).filter(item => item.description && item.price > 0),
      total: total,
      notes: data.notes,
      signatureDataUrl: signatureDataUrl,
      vendorProfile: profile,
    };
    
    setBills(prev => [newBill, ...prev]);
    toast({
      title: 'Bill Saved!',
      description: `Invoice ${newBill.invoiceNumber} has been saved locally.`,
       action: (
          <Button variant="outline" size="sm" asChild>
            <Link href={`/billing/${newBill.id}`}>View Bill</Link>
          </Button>
        ),
    });
    
    // Reset form and states
    reset({
      invoiceNumber: `#${Math.floor(1000 + Math.random() * 9000)}`,
      date: new Date().toISOString().split('T')[0],
      dueDate: '',
      customerName: '',
      customerAddress: '',
      customerPhone: '',
      paymentMode: 'Cash',
      items: [{ description: '', price: '' }],
      notes: 'Goods once sold will not be returned; payment should be made in full before delivery.',
    });
    sigCanvas.current?.clear();
    setCustomerLogo(null);
    if(customerLogoInputRef.current) {
      customerLogoInputRef.current.value = '';
    }
  };

  const handleShareBill = useCallback(async () => {
    if (!profile.myVendorId) return;

    const currentBillData = watch();
    const billText = [
      `*Bill from ${profile.businessName || 'My Shop'}*`,
      `-------------------------`,
      `Invoice #: *${currentBillData.invoiceNumber}*`,
      `Date: ${format(new Date(currentBillData.date || Date.now()), 'PPP')}`,
      `Customer: ${currentBillData.customerName}`,
      `-------------------------`,
      ...currentBillData.items.filter(i => i.description && i.price).map(item => `${item.description}: *₹${parseFloat(item.price).toFixed(2)}*`),
      `-------------------------`,
      `*Total: ₹${total.toFixed(2)}*`,
      `-------------------------`,
      `Thank you for your business!`,
      `Visit us online: ${window.location.origin}/shop/${profile.myVendorId}`
    ].join('\n');


    const shareData = {
      title: `Bill for ${currentBillData.customerName}`,
      text: billText,
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
      } catch (err) {
        console.error('Bill share error:', err);
        if ((err as Error).name !== 'AbortError') {
          try {
            await navigator.clipboard.writeText(billText);
            toast({ title: 'Copied!', description: 'Bill details copied to clipboard as sharing was not completed.' });
          } catch (clipErr) {
            console.error('Bill clipboard copy error:', clipErr);
            toast({ title: 'Share Failed', description: 'Could not copy bill details.', variant: 'destructive' });
          }
        }
      }
    } else {
      try {
        await navigator.clipboard.writeText(billText);
        toast({ title: 'Bill Details Copied!', description: 'Share this with your customer.' });
      } catch (clipErr) {
        console.error('Bill clipboard copy error:', clipErr);
        toast({ title: 'Copy Failed', description: 'Could not copy bill details.', variant: 'destructive' });
      }
    }
  }, [profile, watch, total, toast]);
  
  if (!isClient) {
      return (
        <div className="flex flex-col items-center justify-center h-[60vh] gap-4">
            <Loader2 className="h-10 w-10 animate-spin text-blue-600" />
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Loading Bill Book...</p>
        </div>
      );
  }
  
  if (!profile.myVendorId) {
    return (
       <div className="space-y-8">
        <Card className="border-amber-500 bg-amber-50 rounded-[32px]">
          <CardHeader>
            <CardTitle className="flex items-center text-amber-700">
              <AlertTriangle className="mr-2 h-6 w-6" />
              Action Required: Set Up Your Shop
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-amber-700">
              To use the Bill Book feature, you first need to save your business profile in Settings.
            </p>
            <Button asChild variant="default" className="bg-amber-600 hover:bg-amber-700 text-white rounded-xl">
              <Link href="/settings">Go to Business Settings</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-2 md:p-6 bg-gray-50 font-sans space-y-8">
      <div className="max-w-4xl mx-auto p-4 sm:p-6 md:p-8 border-2 border-green-500 rounded-[40px] bg-white shadow-xl shadow-green-900/5">
        <form onSubmit={handleSubmit(onSubmit)}>
          {/* Header Section */}
          <div className="flex flex-col md:flex-row justify-between items-start pb-5 border-b-2 border-gray-100">
            <div className="flex items-center gap-4 mb-4 md:mb-0">
                {profile.logoUrl && (
                  <div className="relative h-16 w-16 flex-shrink-0 rounded-full bg-muted overflow-hidden border shadow-sm">
                    <Image src={profile.logoUrl} alt="Your Logo" fill className="object-cover" data-ai-hint="business logo" />
                  </div>
                )}
                <div>
                  <h2 className="text-2xl font-black text-slate-900 uppercase tracking-tight leading-none">{profile.businessName || 'Your Business'}</h2>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">{profile.address || '123 Business St, City'}</p>
                  <p className="text-xs font-bold text-blue-600 uppercase tracking-widest">Phone: {profile.phone || '+91 00000 00000'}</p>
                </div>
              </div>
            <div className="w-full md:w-auto space-y-2 text-left md:text-right">
              <div className="flex items-center justify-start md:justify-end gap-2">
                <label htmlFor="invoiceNumber" className="text-[10px] font-black uppercase text-slate-400 tracking-widest shrink-0">Invoice #:</label>
                <Input {...register('invoiceNumber')} id="invoiceNumber" className="w-full md:w-32 h-10 rounded-xl bg-slate-50 border-none font-bold text-right" />
              </div>
               <div className="flex items-center justify-start md:justify-end gap-2">
                <label htmlFor="date" className="text-[10px] font-black uppercase text-slate-400 tracking-widest shrink-0">Date:</label>
                <Input {...register('date')} id="date" type="date" className="w-full md:w-40 h-10 rounded-xl bg-slate-50 border-none font-bold text-right" />
              </div>
              <div className="flex items-center justify-start md:justify-end gap-2">
                <label htmlFor="dueDate" className="text-[10px] font-black uppercase text-slate-400 tracking-widest shrink-0">Due Date:</label>
                <Input {...register('dueDate')} id="dueDate" type="date" className="w-full md:w-40 h-10 rounded-xl bg-slate-50 border-none font-bold text-right" />
              </div>
            </div>
          </div>

          {/* Customer Information */}
          <div className="flex flex-col md:flex-row justify-between items-start py-8 border-b-2 border-gray-100">
            <div className="w-full md:w-1/2 mb-4 md:mb-0">
                <h3 className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-4">Billed To Node:</h3>
                <div className="flex items-start gap-5">
                  <div className="flex-grow space-y-3">
                    <Input {...register('customerName')} placeholder="Customer Name" className="h-11 rounded-xl bg-slate-50 border-none font-bold shadow-inner" />
                    <Input {...register('customerPhone')} placeholder="Customer Phone (for WhatsApp/SMS)" className="h-11 rounded-xl bg-slate-50 border-none font-bold shadow-inner" />
                    <Input {...register('customerAddress')} placeholder="Customer Address" className="h-11 rounded-xl bg-slate-50 border-none font-bold shadow-inner" />
                  </div>
                  <div className="flex-shrink-0 flex flex-col items-center space-y-2">
                    <div className="relative h-20 w-20 rounded-2xl bg-slate-50 flex items-center justify-center border-2 border-dashed border-slate-200 overflow-hidden shadow-inner">
                      {customerLogo ? (
                        <Image src={customerLogo} alt="Customer Logo" fill className="object-cover" data-ai-hint="company logo"/>
                      ) : (
                        <User className="h-8 w-8 text-slate-300" />
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="text-[10px] font-black uppercase tracking-widest h-auto py-0 text-blue-600"
                      onClick={() => customerLogoInputRef.current?.click()}
                    >
                      <Camera className="mr-1 h-3 w-3" />
                      {customerLogo ? 'Change' : 'Add Logo'}
                    </Button>
                    <input
                      type="file"
                      ref={customerLogoInputRef}
                      onChange={handleCustomerLogoChange}
                      className="hidden"
                      accept="image/*"
                    />
                  </div>
                </div>
            </div>
            <div className="w-full md:w-auto md:text-right space-y-3">
               <h3 className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Payment Mode:</h3>
               <Input {...register('paymentMode')} placeholder="Cash / UPI / Transfer" className="h-11 rounded-xl bg-slate-50 border-none font-black text-blue-600 text-right uppercase tracking-widest" />
            </div>
          </div>

          {/* Items Table */}
          <div className="w-full mt-10">
            <div className="hidden sm:grid grid-cols-12 bg-slate-900 text-white font-black uppercase text-[10px] tracking-widest p-4 rounded-2xl mb-2 shadow-lg">
              <div className="col-span-8 text-left">Item Payload Description</div>
              <div className="col-span-3 text-right">Magnitude (₹)</div>
              <div className="col-span-1"></div>
            </div>
            <div className="space-y-2">
              {fields.map((field, index) => (
                <div key={field.id} className="grid grid-cols-12 gap-2 p-3 items-center bg-white border border-slate-100 rounded-2xl shadow-sm group hover:shadow-md transition-all">
                  <div className="col-span-12 sm:col-span-8">
                    <label className="sm:hidden text-[9px] font-black uppercase text-slate-400 tracking-widest">Item Description</label>
                    <Input {...register(`items.${index}.description`)} placeholder={`Enter Item ${index + 1} node...`} className="h-11 rounded-xl bg-slate-50 border-none font-bold" />
                  </div>
                  <div className="col-span-9 sm:col-span-3">
                     <label className="sm:hidden text-[9px] font-black uppercase text-slate-400 tracking-widest">Magnitude</label>
                     <Input {...register(`items.${index}.price`)} type="number" step="0.01" placeholder="0.00" className="h-11 rounded-xl bg-slate-50 border-none font-black text-right text-emerald-600" />
                  </div>
                  <div className="col-span-3 sm:col-span-1 text-right self-end">
                    <Button type="button" variant="ghost" size="icon" onClick={() => remove(index)} className="text-slate-300 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
               <Button type="button" onClick={() => append({ description: '', price: '' })} variant="ghost" className="h-14 w-full border-2 border-dashed border-slate-200 rounded-2xl text-[10px] font-black uppercase tracking-widest text-slate-400 hover:bg-emerald-50 hover:text-emerald-600 hover:border-emerald-200 transition-all">
                 <PlusCircle className="mr-2 h-4 w-4"/> Add Item Node to Ledger
               </Button>
            </div>
          </div>

          <div className="flex flex-col md:flex-row justify-between items-start mt-10 gap-8 lg:gap-16">
             {/* Total and QR Code */}
            <div className="w-full md:w-1/2 space-y-4">
               <div className="flex justify-end">
                <div className="w-full flex items-center gap-4 bg-emerald-50 p-6 rounded-[28px] border-2 border-emerald-100">
                  <span className="text-[11px] font-black uppercase text-emerald-700 tracking-widest">Net Value:</span>
                  <div className="text-4xl font-black text-emerald-700 tracking-tighter">₹ {total.toFixed(2)}</div>
                </div>
              </div>
              {profile.upiId && total > 0 && upiQrValue && (
                <div className="mt-6 p-8 border-4 border-slate-50 rounded-[40px] bg-white text-center shadow-inner group">
                  <h3 className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-6 flex items-center justify-center gap-2">
                     <QRCodeSVG value={upiQrValue} size={20} includeMargin={false} />
                     Master UPI Node
                  </h3>
                  <div className="flex justify-center bg-white p-6 rounded-[32px] border-2 border-slate-100 shadow-xl group-hover:scale-105 transition-transform duration-500">
                    <QRCodeSVG value={upiQrValue} size={160} level="H" includeMargin={true} />
                  </div>
                  <p className="font-mono text-sm font-black text-blue-600 tracking-tight mt-6 bg-blue-50 py-2 rounded-xl border border-blue-100">{profile.upiId}</p>
                </div>
              )}
            </div>

            {/* Notes and Signature */}
            <div className="w-full md:w-1/2 space-y-8">
                <div className="space-y-2">
                  <label htmlFor="notes" className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-2">Audit Ledger Note:</label>
                  <Textarea {...register('notes')} id="notes" className="rounded-2xl bg-slate-50 border-none font-medium italic shadow-inner min-h-[100px]" />
                </div>
                <div className="space-y-4">
                  <h3 className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-2">Verification Signature:</h3>
                  <div className="border-4 border-dashed border-slate-100 rounded-[32px] bg-slate-50 overflow-hidden shadow-inner h-48 relative group">
                    <SignatureCanvas ref={sigCanvas} penColor='black' canvasProps={{className: 'w-full h-full cursor-crosshair'}} />
                    <Button type="button" onClick={clearSignature} variant="ghost" size="sm" className="absolute top-4 right-4 h-10 w-10 bg-white/80 backdrop-blur-md rounded-xl shadow-lg text-slate-400 hover:text-red-600">
                        <Eraser className="h-4 w-4"/>
                    </Button>
                  </div>
                </div>
            </div>
          </div>
          
          <div className="mt-16 flex flex-col md:flex-row justify-end items-center gap-4">
             <Button type="button" variant="outline" onClick={handleShareBill} disabled={!profile.myVendorId} className="h-16 px-10 rounded-2xl border-4 font-black uppercase text-[10px] tracking-widest active:scale-95 transition-all">
                <Share2 className="mr-3 h-5 w-5 text-blue-600"/> Broadcast Signal
             </Button>
             <Button type="submit" size="lg" className="h-16 px-14 rounded-2xl bg-green-600 hover:bg-green-700 text-white font-black uppercase text-[10px] tracking-widest shadow-2xl shadow-green-900/30 active:scale-95 transition-all">
                <Save className="mr-3 h-5 w-5"/> Synchronize & Save
             </Button>
          </div>
        </form>
      </div>
      
      <Separator className="my-16" />

      <Card className="max-w-4xl mx-auto border-none shadow-sm rounded-[48px] overflow-hidden bg-white">
        <CardHeader className="bg-slate-50/50 p-10 lg:p-12 border-b border-slate-100 flex flex-row items-center justify-between">
            <div className="space-y-1">
                <CardTitle className="text-2xl font-black text-slate-900 uppercase tracking-tight flex items-center">
                    <History className="mr-3 h-6 w-6 text-indigo-600"/> Audit Ledger Archive
                </CardTitle>
                <CardDescription className="text-xs font-bold text-slate-400 uppercase tracking-widest">History of all synchronized billing signals</CardDescription>
            </div>
        </CardHeader>
        <CardContent className="p-0">
            {bills.length === 0 ? (
                <div className="py-24 text-center space-y-4">
                   <div className="h-20 w-20 bg-slate-50 rounded-[32px] flex items-center justify-center mx-auto text-slate-200">
                       <History className="h-10 w-10" />
                   </div>
                   <p className="text-slate-300 font-black uppercase text-xs tracking-widest">No signals detected in local storage node.</p>
                </div>
            ) : (
                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader className="bg-slate-50/80">
                            <TableRow className="border-slate-100 hover:bg-transparent">
                                <TableHead className="px-10 py-6 font-black uppercase text-[10px] tracking-widest text-slate-400">Node ID #</TableHead>
                                <TableHead className="font-black uppercase text-[10px] tracking-widest text-slate-400">Identity (Customer)</TableHead>
                                <TableHead className="font-black uppercase text-[10px] tracking-widest text-slate-400">Timestamp</TableHead>
                                <TableHead className="text-right font-black uppercase text-[10px] tracking-widest text-slate-400">Magnitude</TableHead>
                                <TableHead className="text-right pr-10 font-black uppercase text-[10px] tracking-widest text-slate-400">Control</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody className="divide-y divide-slate-100">
                            {bills.map(bill => (
                                <TableRow key={bill.id} className="hover:bg-slate-50/50 transition-colors group border-slate-100">
                                    <TableCell className="px-10 py-8 font-black text-xs text-blue-600 uppercase tracking-widest">{bill.invoiceNumber}</TableCell>
                                    <TableCell>
                                        <div className="font-black text-slate-900 text-sm uppercase">{bill.customerName}</div>
                                        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-tight mt-0.5">{bill.customerPhone}</div>
                                    </TableCell>
                                    <TableCell className="text-xs font-bold text-slate-500 uppercase">{format(new Date(bill.date || Date.now()), 'dd MMM yyyy')}</TableCell>
                                    <TableCell className="text-right font-black text-emerald-600 text-base">₹ {bill.total.toFixed(2)}</TableCell>
                                    <TableCell className="text-right pr-10 space-x-2">
                                        <Button asChild variant="ghost" size="icon" className="h-11 w-11 rounded-xl text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-all">
                                            <Link href={`/billing/${bill.id}`}><Share2 className="h-5 w-5" /></Link>
                                        </Button>
                                        <AlertDialog>
                                            <AlertDialogTrigger asChild>
                                                <Button variant="ghost" size="icon" className="h-11 w-11 rounded-xl text-slate-200 hover:text-red-600 hover:bg-red-50 transition-all"><Trash2 className="h-5 w-5"/></Button>
                                            </AlertDialogTrigger>
                                            <AlertDialogContent className="rounded-[40px] p-10 border-none shadow-4xl bg-white">
                                                <AlertDialogHeader>
                                                    <AlertDialogTitle className="text-2xl font-black uppercase tracking-tight text-slate-900">TERMINATE SIGNAL?</AlertDialogTitle>
                                                    <AlertDialogDescription className="text-sm font-medium text-slate-500 mt-4 leading-relaxed uppercase tracking-tighter">
                                                        This will permanently purge the record for <strong>{bill.customerName} ({bill.invoiceNumber})</strong> from the ledger. This node cannot be recovered once deleted.
                                                    </AlertDialogDescription>
                                                </AlertDialogHeader>
                                                <AlertDialogFooter className="mt-8 gap-4">
                                                    <AlertDialogCancel className="h-14 rounded-2xl font-black uppercase text-[10px] tracking-widest">Abort</AlertDialogCancel>
                                                    <AlertDialogAction onClick={() => handleDeleteBill(bill.id)} className="h-14 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-black uppercase text-[10px] tracking-widest shadow-xl shadow-red-900/20">Finalize Purge</AlertDialogAction>
                                                </AlertDialogFooter>
                                            </AlertDialogContent>
                                        </AlertDialog>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            )}
        </CardContent>
      </Card>
    </div>
  );
}

const Loader2 = ({ className }: { className?: string }) => (
    <svg className={className} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>
);
