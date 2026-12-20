
'use client';

import { useState, useEffect } from 'react';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import type { Order, ServiceBooking } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { ShoppingBag, CalendarCheck, User, Truck, Clock } from 'lucide-react';

const ORDERS_STORAGE_KEY = 'dukaango-orders';
const BOOKINGS_STORAGE_KEY = 'dukaango-bookings';

export default function OrdersBookingsPage() {
  const [allOrders, setAllOrders] = useLocalStorage<Order[]>(ORDERS_STORAGE_KEY, []);
  const [allBookings, setAllBookings] = useLocalStorage<ServiceBooking[]>(BOOKINGS_STORAGE_KEY, []);
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  const sortedOrders = isClient ? [...allOrders].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) : [];
  const sortedBookings = isClient ? [...allBookings].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) : [];

  if (!isClient) {
    return <div className="p-4">Loading orders and bookings...</div>;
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
            <ShoppingBag className="mr-3 h-6 w-6 text-primary" />
            Orders & Bookings Management
          </CardTitle>
          <CardDescription>
            Review all product orders and service bookings placed on the platform.
          </CardDescription>
        </CardHeader>
      </Card>
      
      <Tabs defaultValue="orders" className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="orders">
            <Truck className="mr-2 h-4 w-4" /> Product Orders ({sortedOrders.length})
          </TabsTrigger>
          <TabsTrigger value="bookings">
            <CalendarCheck className="mr-2 h-4 w-4" /> Service Bookings ({sortedBookings.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="orders" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>All Product Orders</CardTitle>
            </CardHeader>
            <CardContent>
              {sortedOrders.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">No product orders have been placed yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Customer</TableHead>
                      <TableHead>Order Date</TableHead>
                      <TableHead className="text-right">Total Amount</TableHead>
                      <TableHead className="text-center">Items</TableHead>
                      <TableHead>Payment</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedOrders.map(order => (
                      <TableRow key={order.id}>
                        <TableCell>
                          <div className="font-medium">{order.billingDetails.name}</div>
                          <div className="text-xs text-muted-foreground">{order.billingDetails.email}</div>
                        </TableCell>
                        <TableCell>{format(new Date(order.createdAt), 'dd MMM yyyy, p')}</TableCell>
                        <TableCell className="text-right font-medium">₹{order.totalAmount.toFixed(2)}</TableCell>
                        <TableCell className="text-center">{order.items.reduce((acc, item) => acc + item.quantity, 0)}</TableCell>
                        <TableCell>
                          <Badge variant={order.paymentMethod === 'COD' ? 'secondary' : 'default'}>
                            {order.paymentMethod || 'Online'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                           <Badge variant="default">{order.status}</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="bookings" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>All Service Bookings</CardTitle>
            </CardHeader>
            <CardContent>
              {sortedBookings.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">No service bookings have been made yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Customer</TableHead>
                      <TableHead>Service Booked</TableHead>
                      <TableHead>Booking Date & Time</TableHead>
                      <TableHead className="text-right">Price</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedBookings.map(booking => (
                      <TableRow key={booking.id}>
                        <TableCell>
                           <div className="font-medium">{booking.customerName}</div>
                           <div className="text-xs text-muted-foreground">{booking.customerPhone}</div>
                        </TableCell>
                        <TableCell>{booking.serviceName}</TableCell>
                        <TableCell>
                          {format(new Date(booking.bookingDate), 'PP')} at {booking.bookingTime}
                        </TableCell>
                        <TableCell className="text-right font-medium">₹{booking.price.toFixed(2)}</TableCell>
                        <TableCell>
                          <Badge variant={getStatusVariant(booking.status)}>{booking.status}</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
