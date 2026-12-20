
'use client';

import { useParams, notFound, useRouter } from 'next/navigation';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { useState, useEffect } from 'react';
import type { BillBookEntry } from '@/lib/types';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Image from 'next/image';
import { Separator } from '@/components/ui/separator';
import { ArrowLeft, Printer } from 'lucide-react';
import { format } from 'date-fns';
import { QRCodeSVG } from 'qrcode.react';

const BILLS_STORAGE_KEY = 'dukaango-billbook';

export default function BillDetailPage() {
  const params = useParams();
  const router = useRouter();
  const billId = params.billId as string;
  
  const [bills] = useLocalStorage<BillBookEntry[]>(BILLS_STORAGE_KEY, []);
  const [bill, setBill] = useState<BillBookEntry | null>(null);
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
    if (billId && bills.length > 0) {
      const foundBill = bills.find(b => b.id === billId);
      setBill(foundBill || null);
    }
  }, [billId, bills]);

  if (!isClient) {
    return <div className="p-4">Loading Bill...</div>;
  }

  if (!bill) {
    notFound();
    return null;
  }

  const upiQrValue = bill.vendorProfile.upiId && bill.total > 0
    ? `upi://pay?pa=${bill.vendorProfile.upiId}&pn=${encodeURIComponent(bill.vendorProfile.businessName || 'Vendor')}&am=${bill.total.toFixed(2)}&cu=INR&tn=BillPayment`
    : '';

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <Button variant="outline" onClick={() => router.back()}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Bill Book
        </Button>
        <Button onClick={() => window.print()}>
          <Printer className="mr-2 h-4 w-4" /> Print Bill
        </Button>
      </div>

      <Card className="p-2 md:p-6 font-sans">
        <div className="max-w-4xl mx-auto p-4 sm:p-6 md:p-8 border-2 border-gray-800 rounded-lg bg-white shadow-lg">
           {/* Header Section */}
          <div className="flex flex-col md:flex-row justify-between items-start pb-5 border-b-2 border-gray-100">
             <div className="flex items-center gap-4 mb-4 md:mb-0">
                {bill.vendorProfile.logoUrl && (
                   <div className="relative h-16 w-16 flex-shrink-0 rounded-full bg-muted overflow-hidden border">
                    <Image src={bill.vendorProfile.logoUrl} alt="Vendor Logo" layout="fill" objectFit="cover" data-ai-hint="company logo"/>
                  </div>
                )}
                <div>
                  <h2 className="text-2xl font-bold text-gray-800">{bill.vendorProfile.businessName || 'Your Business'}</h2>
                  <p className="text-sm text-gray-600">{bill.vendorProfile.address || '123 Business St, City'}</p>
                  <p className="text-sm text-gray-600">Phone: {bill.vendorProfile.phone || '+91 00000 00000'}</p>
                </div>
              </div>
            <div className="w-full md:w-auto space-y-2 text-left md:text-right">
              <p><span className="font-semibold text-gray-700">Invoice #:</span> {bill.invoiceNumber}</p>
              <p><span className="font-semibold text-gray-700">Date:</span> {format(new Date(bill.date), 'PPP')}</p>
              {bill.dueDate && <p><span className="font-semibold text-gray-700">Due Date:</span> {format(new Date(bill.dueDate), 'PPP')}</p>}
            </div>
          </div>
          
           {/* Customer Information */}
          <div className="flex flex-col md:flex-row justify-between items-start py-5 border-b-2 border-gray-100">
             <div className="w-full md:w-1/2 mb-4 md:mb-0">
                <h3 className="font-semibold text-gray-700 mb-2">Billed To:</h3>
                <div className="flex items-start gap-4">
                  <div className="flex-grow space-y-1">
                    <p className="font-bold text-gray-900">{bill.customerName}</p>
                    <p className="text-sm text-gray-600">{bill.customerPhone || 'No phone provided'}</p>
                    <p className="text-sm text-gray-600">{bill.customerAddress}</p>
                  </div>
                  {bill.customerLogoUrl && (
                    <div className="flex-shrink-0">
                        <div className="relative h-20 w-20 rounded-full bg-gray-100 border overflow-hidden">
                         <Image src={bill.customerLogoUrl} alt="Customer Logo" layout="fill" objectFit="cover" data-ai-hint="company logo" />
                        </div>
                    </div>
                  )}
                </div>
            </div>
            <div className="w-full md:w-auto md:text-right">
               <h3 className="font-semibold text-gray-700 mb-1">Payment Mode:</h3>
               <p>{bill.paymentMode}</p>
            </div>
          </div>
          
           {/* Items Table */}
            <div className="w-full mt-6">
                <div className="grid grid-cols-12 bg-gray-800 text-white font-bold p-2 rounded-t-md">
                    <div className="col-span-8 text-left">Item Description</div>
                    <div className="col-span-4 text-right">Price (₹)</div>
                </div>
                <div className="border border-t-0 border-gray-200 rounded-b-md">
                    {bill.items.map((item, index) => (
                        <div key={index} className="grid grid-cols-12 gap-2 p-2 items-center border-b border-gray-100 last:border-b-0">
                            <div className="col-span-8">{item.description}</div>
                            <div className="col-span-4 text-right">₹{item.price.toFixed(2)}</div>
                        </div>
                    ))}
                     <div className="grid grid-cols-12 gap-2 p-2 items-center font-bold text-lg text-gray-800 border-t-2 border-gray-800 mt-2">
                        <div className="col-span-8 text-right">Total:</div>
                        <div className="col-span-4 text-right">₹{bill.total.toFixed(2)}</div>
                    </div>
                </div>
            </div>
            
             <div className="flex flex-col md:flex-row justify-between items-start mt-4 gap-8">
                {/* QR Code */}
                <div className="w-full md:w-1/2 space-y-4">
                  {upiQrValue && (
                    <div className="mt-4 p-4 border rounded-lg w-full max-w-sm text-center self-end md:self-start mx-auto md:mx-0">
                      <h3 className="font-semibold text-gray-700 mb-2">Pay via UPI</h3>
                      <div className="flex justify-center bg-white p-2 rounded-md border shadow-sm my-2">
                        <QRCodeSVG value={upiQrValue} size={140} level="M" includeMargin={true} />
                      </div>
                      <p className="font-mono text-sm tracking-tighter">{bill.vendorProfile.upiId}</p>
                    </div>
                  )}
                </div>

                {/* Notes and Signature */}
                <div className="w-full md:w-1/2 space-y-6">
                    <div>
                        <h3 className="font-semibold text-gray-700">Note:</h3>
                        <p className="text-sm text-muted-foreground">{bill.notes}</p>
                    </div>
                    {bill.signatureDataUrl && (
                        <div>
                        <h3 className="font-semibold text-gray-700 mb-2">Customer Signature:</h3>
                            <div className="border border-dashed border-gray-400 rounded-md bg-gray-50 p-2">
                                <Image src={bill.signatureDataUrl} alt="Customer Signature" width={300} height={100} className="mx-auto" />
                            </div>
                        </div>
                    )}
                </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
