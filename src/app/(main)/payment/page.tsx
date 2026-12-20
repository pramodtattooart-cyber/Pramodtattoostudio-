
'use client';

import { useState, useEffect } from 'react';
import type { PaymentRecord, ProfileData } from '@/lib/types';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { PaymentForm } from './components/PaymentForm';
import { PaymentSummary } from './components/PaymentSummary';
import { PaymentHistory } from './components/PaymentHistory';
import { PaymentAggregates } from './components/PaymentAggregates'; // New import
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/hooks/use-toast';

export default function PaymentPage() {
  const [payments, setPayments] = useLocalStorage<PaymentRecord[]>('dukaango-payments', []);
  const [profile] = useLocalStorage<ProfileData>('dukaango-profile', {});
  const [lastPayment, setLastPayment] = useState<PaymentRecord | null>(null);
  const { toast } = useToast();
  
  const [clientPayments, setClientPayments] = useState<PaymentRecord[]>([]);
  useEffect(() => {
    setClientPayments(payments);
  }, [payments]);


  const handleNewPayment = (paymentData: Omit<PaymentRecord, 'id' | 'date'>) => {
    const newPayment: PaymentRecord = {
      ...paymentData,
      id: crypto.randomUUID(),
      date: new Date().toISOString(),
    };
    setPayments((prevPayments) => [newPayment, ...prevPayments]);
    setLastPayment(newPayment);
    toast({
      title: 'Payment Recorded!',
      description: `Payment of ₹${newPayment.amount} via ${newPayment.method} noted.`,
    });
  };

  const handleDeletePayment = (id: string) => {
    setPayments((prevPayments) => prevPayments.filter((p) => p.id !== id));
    if (lastPayment?.id === id) {
      setLastPayment(null);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-headline text-3xl font-semibold text-primary">Record Payment</h1>
        <p className="text-muted-foreground">Easily note down payments received.</p>
      </div>

      <PaymentAggregates payments={clientPayments} />

      <PaymentForm onSubmitPayment={handleNewPayment} />

      {lastPayment && (
        <section aria-labelledby="payment-summary-heading" className="mt-8">
           <h2 id="payment-summary-heading" className="font-headline text-2xl font-medium mb-4">Last Payment Summary</h2>
          <PaymentSummary payment={lastPayment} profile={profile} />
        </section>
      )}
      
      <Separator />

      <section aria-labelledby="payment-history-heading" className="mt-8">
        <PaymentHistory payments={clientPayments} onDeletePayment={handleDeletePayment} />
      </section>
    </div>
  );
}
