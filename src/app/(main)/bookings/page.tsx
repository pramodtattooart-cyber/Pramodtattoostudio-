
'use client';

import { useState, useEffect } from 'react';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import type { ServiceBooking, ProfileData } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { format, differenceInHours, isBefore } from 'date-fns';
import { CalendarCheck, AlertTriangle, BellRing, AlarmClock } from 'lucide-react';

const BOOKINGS_STORAGE_KEY = 'dukaango-bookings';
const PROFILE_STORAGE_KEY = 'dukaango-profile';

export default function BookingsPage() {
  const [allBookings] = useLocalStorage<ServiceBooking[]>(BOOKINGS_STORAGE_KEY, []);
  const [profile] = useLocalStorage<ProfileData>(PROFILE_STORAGE_KEY, {});
  const [vendorBookings, setVendorBookings] = useState<ServiceBooking[]>([]);
  const [isClient, setIsClient] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    setIsClient(true);
    // This timer updates the current time every minute to keep reminders fresh.
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000 * 60);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (isClient && profile.myVendorId) {
      const filteredBookings = allBookings.filter(b => b.vendorId === profile.myVendorId);
      const sortedBookings = filteredBookings.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setVendorBookings(sortedBookings);
    }
  }, [allBookings, profile.myVendorId, isClient]);
  
  const getReminderDetails = (booking: ServiceBooking) => {
    if (booking.status !== 'Pending' && booking.status !== 'Confirmed') {
      return null;
    }

    try {
      const bookingDateTime = new Date(`${booking.bookingDate}T${booking.bookingTime}`);
      
      if (isNaN(bookingDateTime.getTime())) {
        return null; 
      }
      
      if (isBefore(bookingDateTime, currentTime)) {
        return { text: 'Past Due', variant: 'destructive' as const, Icon: AlertTriangle };
      }

      const hoursUntil = differenceInHours(bookingDateTime, currentTime);

      if (hoursUntil <= 2) {
        return { text: 'Due Soon', variant: 'destructive' as const, Icon: AlarmClock };
      }
      if (hoursUntil <= 24) {
        return { text: 'In 24 hours', variant: 'secondary' as const, Icon: BellRing };
      }
    } catch (error) {
        console.error("Error parsing booking date/time:", error);
        return null;
    }

    return null;
  };

  if (!isClient) {
    return <div className="p-4">Loading bookings...</div>;
  }
  
  if (!profile.myVendorId) {
    return (
       <div className="space-y-8">
        <Card className="border-amber-500 bg-amber-50">
          <CardHeader>
            <CardTitle className="flex items-center text-amber-700">
              <AlertTriangle className="mr-2 h-6 w-6" />
              Action Required: Set Up Your Shop
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-amber-700">
              To view your bookings, you first need to save your business profile in Settings.
            </p>
            <Button asChild variant="default" className="bg-amber-600 hover:bg-amber-700 text-white">
              <Link href="/settings">Go to Business Settings</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const getStatusVariant = (status: ServiceBooking['status']) => {
    switch (status) {
      case 'Pending': return 'secondary';
      case 'Confirmed': return 'default';
      case 'Completed': return 'outline';
      case 'Cancelled': return 'destructive';
      default: return 'outline';
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <CalendarCheck className="mr-2 h-6 w-6 text-primary" />
            My Service Bookings
          </CardTitle>
          <CardDescription>
            Here are the service bookings made for your shop. Contact customers to confirm details. Reminders will appear for upcoming bookings.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {vendorBookings.length === 0 ? (
            <div className="text-center py-10">
              <p className="text-muted-foreground">You have no service bookings yet.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer</TableHead>
                  <TableHead>Service</TableHead>
                  <TableHead>Date & Time</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Reminders</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vendorBookings.map((booking) => {
                  const reminder = getReminderDetails(booking);
                  return (
                    <TableRow key={booking.id}>
                      <TableCell>
                        <div className="font-medium">{booking.customerName}</div>
                        <div className="text-sm text-muted-foreground">{booking.customerPhone}</div>
                      </TableCell>
                      <TableCell>{booking.serviceName}</TableCell>
                      <TableCell>
                        {format(new Date(booking.bookingDate), 'PP')} at {booking.bookingTime}
                      </TableCell>
                      <TableCell>
                        <Badge variant={getStatusVariant(booking.status)}>{booking.status}</Badge>
                      </TableCell>
                      <TableCell>
                        {reminder && (
                          <Badge variant={reminder.variant} className="flex items-center gap-1.5 whitespace-nowrap">
                            <reminder.Icon className="h-3.5 w-3.5" />
                            {reminder.text}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-medium">₹{booking.price.toFixed(2)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
