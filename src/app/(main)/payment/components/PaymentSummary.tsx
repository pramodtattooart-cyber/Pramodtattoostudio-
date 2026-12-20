import type { PaymentRecord, ProfileData } from '@/lib/types';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { format } from 'date-fns';
import Image from 'next/image';

interface PaymentSummaryProps {
  payment: PaymentRecord;
  profile: ProfileData;
}

export function PaymentSummary({ payment, profile }: PaymentSummaryProps) {
  return (
    <Card className="w-full">
      <CardHeader>
        <div className="flex justify-between items-start">
          <div>
            <CardTitle className="font-headline text-2xl text-primary">Payment Recorded</CardTitle>
            <CardDescription>Here is a summary of the payment.</CardDescription>
          </div>
          {profile.shopPhotoUrl && (
            <div className="relative h-16 w-16 rounded-md overflow-hidden border">
              <Image src={profile.shopPhotoUrl} alt={profile.businessName || 'Shop Logo'} layout="fill" objectFit="cover" data-ai-hint="logo business" />
            </div>
          )}
        </div>
        {profile.businessName && <p className="text-lg font-semibold pt-2">{profile.businessName}</p>}
        {profile.address && <p className="text-sm text-muted-foreground">{profile.address}</p>}
        {profile.phone && <p className="text-sm text-muted-foreground">Phone: {profile.phone}</p>}
      </CardHeader>
      <CardContent className="space-y-4">
        <Separator />
        <div className="grid grid-cols-2 gap-2 text-sm">
          <p className="text-muted-foreground">Payment ID:</p>
          <p className="text-right font-mono">{payment.id.slice(0,8)}</p>

          <p className="text-muted-foreground">Date:</p>
          <p className="text-right">{format(new Date(payment.date), 'PPP p')}</p>
          
          <p className="text-muted-foreground">Payment Method:</p>
          <p className="text-right">{payment.method}</p>
        </div>
        <Separator />
        <div className="space-y-1">
          <div className="flex justify-between text-lg font-semibold">
            <p>Amount Paid:</p>
            <p>₹{payment.amount.toFixed(2)}</p>
          </div>
          {payment.note && (
            <div className="text-sm">
              <p className="text-muted-foreground">Note:</p>
              <p>{payment.note}</p>
            </div>
          )}
        </div>
        <Separator />
      </CardContent>
      <CardFooter className="flex-col items-start text-xs text-muted-foreground space-y-1">
        <p>Thank you for your business!</p>
        {profile.tagline && <p className="italic">{profile.tagline}</p>}
      </CardFooter>
    </Card>
  );
}
