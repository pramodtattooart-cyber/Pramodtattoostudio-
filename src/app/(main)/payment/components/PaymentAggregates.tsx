
'use client';

import type { PaymentRecord } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Sun, CalendarDays, TrendingUp } from 'lucide-react';
import { isToday, isThisMonth, isThisYear, parseISO } from 'date-fns';

// Helper function to sum amounts
const sumAmounts = (payments: PaymentRecord[]): number => {
  return payments.reduce((acc, payment) => acc + payment.amount, 0);
};

interface PaymentAggregatesProps {
  payments: PaymentRecord[];
}

export function PaymentAggregates({ payments }: PaymentAggregatesProps) {
  const now = new Date(); // Use a single reference for 'now' for consistency

  const todayPayments = payments.filter(p => isToday(parseISO(p.date)));
  const monthPayments = payments.filter(p => isThisMonth(parseISO(p.date)));
  const yearPayments = payments.filter(p => isThisYear(parseISO(p.date)));

  const dailyTotal = sumAmounts(todayPayments);
  const monthlyTotal = sumAmounts(monthPayments);
  const yearlyTotal = sumAmounts(yearPayments);

  return (
    <section aria-labelledby="payment-aggregates-heading" className="mb-8">
      <h2 id="payment-aggregates-heading" className="sr-only">Payment Summaries</h2>
      <div className="grid gap-4 md:grid-cols-3 sm:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Today&apos;s Earnings</CardTitle>
            <Sun className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">₹{dailyTotal.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground">
              {todayPayments.length} payment(s) today
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">This Month</CardTitle>
            <CalendarDays className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">₹{monthlyTotal.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground">
              {monthPayments.length} payment(s) this month
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">This Year</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">₹{yearlyTotal.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground">
              {yearPayments.length} payment(s) this year
            </p>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
