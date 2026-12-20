
'use client';

import { useCart } from '@/hooks/useCart';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Separator } from '@/components/ui/separator';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { CreditCard, ShoppingBag, CheckCircle, User, Mail, Phone, Home, Landmark, MapPin, NotebookPen, Anchor, Info, Truck, QrCode as QrCodeIcon, Calendar, Clock, MessageSquare, Users } from 'lucide-react';
import Link from 'next/link';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { BillingDetails, ShippingAddress, Order, ProfileData, ServiceBooking, CartItem } from '@/lib/types';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { useEffect, useState, useMemo } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { format } from 'date-fns';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";


const baseSchema = z.object({
  billingName: z.string().min(2, "Name must be at least 2 characters."),
  billingEmail: z.string().email("Invalid email address.").optional().or(z.literal('')),
  billingPhone: z.string().regex(/^\+?[0-9\s-]{10,15}$/, "Invalid phone number."),
});

const productSchema = baseSchema.extend({
  shippingAddressLine1: z.string().min(5, 'Address is required'),
  shippingAddressLine2: z.string().optional(),
  shippingCity: z.string().min(2, 'City is required'),
  shippingPincode: z.string().regex(/^\d{5,6}$/, 'Invalid pincode'),
  shippingState: z.string().min(2, 'State is required'),
});

const serviceSchema = baseSchema.extend({
  serviceAddress: z.string().min(5, 'Address for service is required'),
  bookingDate: z.string().min(1, 'Booking date is required'),
  bookingTime: z.string().min(1, 'Booking time is required'),
  description: z.string().max(200).optional(),
  numberOfPeople: z.preprocess(
    (val) => (val === "" ? undefined : Number(val)), 
    z.coerce
      .number({ invalid_type_error: "Must be a number." })
      .int()
      .positive("Must be a positive number.")
      .optional()
  ),
});

const getCheckoutSchema = (type: 'product' | 'service') => {
    return type === 'service' ? serviceSchema : productSchema;
};


type ProductFormValues = z.infer<typeof productSchema>;
type ServiceFormValues = z.infer<typeof serviceSchema>;
type CheckoutFormValues = ProductFormValues | ServiceFormValues;

const ORDERS_STORAGE_KEY = 'dukaango-orders';
const BOOKINGS_STORAGE_KEY = 'dukaango-bookings';
const PROFILE_STORAGE_KEY = 'dukaango-profile';
const ADVANCE_PERCENTAGE = 0.25; // 25% advance

const getCheckoutType = (cartItems: CartItem[]): 'product' | 'service' => {
  if (!cartItems || cartItems.length === 0) return 'product'; // Default to product if cart is empty
  return cartItems.every(item => item.category?.toLowerCase().includes('service')) ? 'service' : 'product';
};

export default function CheckoutPage() {
  const { cartItems, getCartTotal, clearCart, isClientReady } = useCart();
  const [orders, setOrders] = useLocalStorage<Order[]>(ORDERS_STORAGE_KEY, []);
  const [bookings, setBookings] = useLocalStorage<ServiceBooking[]>(BOOKINGS_STORAGE_KEY, []);
  const [profileData] = useLocalStorage<ProfileData>(PROFILE_STORAGE_KEY, {});
  const router = useRouter();
  const { toast } = useToast();
  
  const checkoutType = useMemo(() => getCheckoutType(cartItems), [cartItems]);
  const [activeTab, setActiveTab] = useState(checkoutType);

  useEffect(() => {
    setActiveTab(checkoutType);
  }, [checkoutType]);
  
  const [paymentMethod, setPaymentMethod] = useState<'online' | 'cod'>('online');

  const subTotalAfterDiscount = getCartTotal();
  const totalOriginalPrice = isClientReady
    ? cartItems.reduce((acc, item) => acc + item.price * item.quantity, 0)
    : 0;
  const totalDiscountAmount = isClientReady ? totalOriginalPrice - subTotalAfterDiscount : 0;
  const advanceAmount = checkoutType === 'service' ? subTotalAfterDiscount * ADVANCE_PERCENTAGE : 0;
  const balanceAmount = checkoutType === 'service' ? subTotalAfterDiscount - advanceAmount : 0;

  const form = useForm<CheckoutFormValues>({
    resolver: zodResolver(getCheckoutSchema(checkoutType)),
    defaultValues: {
      billingName: '',
      billingEmail: '',
      billingPhone: '',
      // product fields
      shippingAddressLine1: '',
      shippingAddressLine2: '',
      shippingCity: '',
      shippingPincode: '',
      shippingState: '',
      // service fields
      serviceAddress: '',
      bookingDate: format(new Date(), 'yyyy-MM-dd'),
      bookingTime: '',
      description: '',
      numberOfPeople: undefined,
    },
    mode: 'onChange'
  });
  
  const watchedShippingValues = useWatch({
    control: form.control,
    name: ["shippingAddressLine1", "shippingAddressLine2", "shippingCity", "shippingPincode", "shippingState"],
  });

   useEffect(() => {
    if (isClientReady && cartItems) {
      const defaultContactData = {
        billingName: profileData.ownerName || profileData.businessName || '',
        billingEmail: '', 
        billingPhone: profileData.phone || '',
      };
      
      form.reset({
        ...form.getValues(), // preserve existing values
        ...defaultContactData,
        shippingAddressLine1: profileData.address || '',
        serviceAddress: profileData.address || '',
      });
    }
  }, [isClientReady, profileData, cartItems, form]);


  const handleConfirmOrder = (data: CheckoutFormValues) => {
    
    const isCOD = checkoutType === 'product' && paymentMethod === 'cod';

    if(checkoutType === 'service') {
      const serviceData = data as ServiceFormValues;
      const newBookings: ServiceBooking[] = cartItems.map(item => ({
        id: crypto.randomUUID(),
        serviceId: item.id,
        serviceName: item.name,
        vendorId: item.vendorId,
        customerName: serviceData.billingName,
        customerPhone: serviceData.billingPhone,
        customerAddress: serviceData.serviceAddress,
        bookingDate: serviceData.bookingDate,
        bookingTime: serviceData.bookingTime,
        description: serviceData.description || '',
        numberOfPeople: serviceData.numberOfPeople ? Number(serviceData.numberOfPeople) : undefined,
        status: 'Pending',
        createdAt: new Date().toISOString(),
        price: item.effectivePrice,
        advanceAmount: item.effectivePrice * ADVANCE_PERCENTAGE,
        balanceAmount: item.effectivePrice * (1 - ADVANCE_PERCENTAGE),
      }));

      setBookings(prev => [...newBookings, ...prev]);
      toast({
        title: '✅ Done!',
        description: 'Your service booking is confirmed. The vendor will contact you.',
        duration: 7000,
      });

    } else { // Product Order
      const productData = data as ProductFormValues;
      const billingDetails: BillingDetails = {
        name: productData.billingName,
        email: productData.billingEmail || '',
        phone: productData.billingPhone,
      };
      const shippingAddress: ShippingAddress = {
        addressLine1: productData.shippingAddressLine1,
        addressLine2: productData.shippingAddressLine2,
        city: productData.shippingCity,
        pincode: productData.shippingPincode,
        state: productData.shippingState,
      };

      const newOrder: Order = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        billingDetails,
        shippingAddress,
        items: cartItems,
        totalAmount: subTotalAfterDiscount,
        status: 'Confirmed', 
        paymentMethod: paymentMethod === 'cod' ? 'COD' : 'Online',
      };

      setOrders((prevOrders) => [newOrder, ...prevOrders]);
      toast({
        title: '✅ Done!',
        description: 'Your order has been confirmed and will be delivered soon.',
        action: (
          <Button variant="outline" size="sm" asChild>
            <Link href="/browse-shops">Continue Shopping</Link>
          </Button>
        ),
        duration: 7000,
      });
    }

    clearCart();
    router.push('/browse-shops'); 
  };
  
  const [shippingAddressLine1, shippingAddressLine2, shippingCity, shippingPincode, shippingState] = watchedShippingValues;
  const isShippingAddressComplete = shippingAddressLine1 && shippingCity && shippingPincode && shippingState;
  
  const [showUpiPayment, setShowUpiPayment] = useState(false);
  const [upiQrValue, setUpiQrValue] = useState('');

  useEffect(() => {
    if (isClientReady && cartItems.length > 0 && profileData.myVendorId && profileData.upiId) {
      const allItemsFromMyVendor = cartItems.every(item => item.vendorId === profileData.myVendorId);
      if (allItemsFromMyVendor) {
        setShowUpiPayment(true);
        const amount = (checkoutType === 'service' ? advanceAmount : subTotalAfterDiscount).toFixed(2);
        const payeeName = profileData.businessName || profileData.ownerName || 'Vendor';
        setUpiQrValue(`upi://pay?pa=${profileData.upiId}&pn=${encodeURIComponent(payeeName)}&am=${amount}&cu=INR&tn=OrderPayment`);
      } else {
        setShowUpiPayment(false);
      }
    } else {
      setShowUpiPayment(false);
    }
  }, [cartItems, profileData, isClientReady, subTotalAfterDiscount, checkoutType, advanceAmount]);


  if (!isClientReady) {
    return (
      <div className="space-y-8">
        <div className="flex flex-col items-center justify-center pt-10">
          <ShoppingBag className="h-12 w-12 text-muted-foreground mb-4" />
          <h1 className="font-headline text-3xl font-semibold text-primary mb-2">Loading Checkout...</h1>
          <p className="text-muted-foreground">Please wait a moment.</p>
        </div>
      </div>
    );
  }

  if (cartItems.length === 0 && isClientReady) {
    return (
      <div className="space-y-8">
        <div className="flex flex-col items-center justify-center pt-10">
          <ShoppingBag className="h-16 w-16 text-muted-foreground mb-6" />
          <h1 className="font-headline text-3xl font-semibold text-primary mb-2">Your Cart is Empty</h1>
          <p className="text-muted-foreground mb-6">There&apos;s nothing to checkout. Add some products first!</p>
          <Button asChild>
            <Link href="/browse-shops">Start Shopping</Link>
          </Button>
        </div>
      </div>
    );
  }

  const PageTitle = checkoutType === 'service' ? 'Service Booking' : 'Product Checkout';
  const PageDescription = checkoutType === 'service' ? 'Confirm your details to book the service(s).' : 'Review your order and complete your purchase.';

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-headline text-3xl font-semibold text-primary">{PageTitle}</h1>
        <p className="text-muted-foreground">{PageDescription}</p>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(handleConfirmOrder, (errors) => console.log('Validation Errors:', errors))} className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center"><NotebookPen className="mr-2 h-6 w-6 text-primary" />Contact & Delivery Details</CardTitle>
                <CardDescription>Please provide your information below.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <h3 className="text-lg font-medium text-primary flex items-center"><Info className="mr-2 h-5 w-5"/>Contact Information</h3>
                <FormField
                  control={form.control}
                  name="billingName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Full Name</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                          <Input placeholder="Your full name" {...field} />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="billingEmail"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email Address (Optional)</FormLabel>
                      <FormControl>
                         <div className="relative">
                          <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                          <Input type="email" placeholder="you@example.com" {...field} value={field.value || ''} />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="billingPhone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Phone Number</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                          <Input type="tel" placeholder="+91 XXXXX XXXXX" {...field} />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <Separator className="my-6" />

                <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="product" disabled={checkoutType !== 'product'}><Truck className="mr-2 h-4 w-4"/>Product Shipping</TabsTrigger>
                        <TabsTrigger value="service" disabled={checkoutType !== 'service'}><Calendar className="mr-2 h-4 w-4"/>Service Booking</TabsTrigger>
                    </TabsList>
                    <TabsContent value="product" className="pt-6 space-y-4">
                        <h3 className="text-lg font-medium text-primary flex items-center"><Truck className="mr-2 h-5 w-5"/>Shipping Address</h3>
                        <FormField control={form.control} name="shippingAddressLine1" render={({ field }) => ( <FormItem> <FormLabel>Address Line 1</FormLabel> <FormControl>
                          <div className="relative"> <Home className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /> <Input placeholder="House No., Street Name, Area" {...field} /> </div>
                        </FormControl> <FormMessage /> </FormItem> )}/>
                        <FormField control={form.control} name="shippingAddressLine2" render={({ field }) => ( <FormItem> <FormLabel>Address Line 2 (Optional)</FormLabel> <FormControl>
                          <div className="relative"> <Anchor className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /> <Input placeholder="Apartment, Suite, Landmark etc." {...field} /> </div>
                        </FormControl> <FormMessage /> </FormItem> )}/>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <FormField control={form.control} name="shippingCity" render={({ field }) => ( <FormItem> <FormLabel>City</FormLabel> <FormControl>
                              <div className="relative"> <Landmark className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /> <Input placeholder="e.g., Mumbai" {...field} /> </div>
                            </FormControl> <FormMessage /> </FormItem> )}/>
                            <FormField control={form.control} name="shippingPincode" render={({ field }) => ( <FormItem> <FormLabel>Pincode</FormLabel> <FormControl>
                              <div className="relative"> <MapPin className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /> <Input placeholder="e.g., 400001" {...field} /> </div>
                            </FormControl> <FormMessage /> </FormItem> )}/>
                            <FormField control={form.control} name="shippingState" render={({ field }) => ( <FormItem> <FormLabel>State</FormLabel> <FormControl>
                              <div className="relative"> <MapPin className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /> <Input placeholder="e.g., Maharashtra" {...field} /> </div>
                            </FormControl> <FormMessage /> </FormItem> )}/>
                        </div>
                    </TabsContent>
                    <TabsContent value="service" className="pt-6 space-y-4">
                        <h3 className="text-lg font-medium text-primary flex items-center"><Calendar className="mr-2 h-5 w-5"/>Booking Details</h3>
                        <FormField control={form.control} name="serviceAddress" render={({ field }) => ( <FormItem> <FormLabel>Address for Service</FormLabel> <FormControl>
                          <div className="relative"> <Home className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /> <Input placeholder="Full Address where service is needed" {...field} /> </div>
                        </FormControl> <FormMessage /> </FormItem> )}/>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <FormField control={form.control} name="bookingDate" render={({ field }) => ( <FormItem> <FormLabel>Preferred Date</FormLabel> <FormControl>
                              <div className="relative"><Calendar className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input type="date" {...field} /></div>
                            </FormControl> <FormMessage /> </FormItem> )}/>
                            <FormField control={form.control} name="bookingTime" render={({ field }) => ( <FormItem> <FormLabel>Preferred Time</FormLabel> <FormControl>
                              <div className="relative"><Clock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input type="time" {...field} /></div>
                            </FormControl> <FormMessage /> </FormItem> )}/>
                        </div>
                        <FormField control={form.control} name="numberOfPeople" render={({ field }) => ( <FormItem> <FormLabel>Number of People (Optional)</FormLabel> <FormControl>
                          <div className="relative"> <Users className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /> <Input type="number" placeholder="e.g., 2" {...field} value={field.value ?? ''} /> </div>
                        </FormControl> <FormMessage /> </FormItem> )}/>
                        <FormField control={form.control} name="description" render={({ field }) => ( <FormItem> <FormLabel>Service Notes (Optional)</FormLabel> <FormControl>
                          <div className="relative"><MessageSquare className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Textarea placeholder="Any specific details for the vendor..." {...field} /></div>
                        </FormControl> <FormMessage /> </FormItem> )}/>
                    </TabsContent>
                </Tabs>
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-1 space-y-6">
            {checkoutType === 'product' && isShippingAddressComplete && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center"><Truck className="mr-2 h-5 w-5 text-primary" />Shipping To</CardTitle>
                </CardHeader>
                <CardContent className="text-sm space-y-1">
                  <p>{form.getValues('billingName')}</p>
                  <p>{shippingAddressLine1}</p>
                  {shippingAddressLine2 && <p>{shippingAddressLine2}</p>}
                  <p>{shippingCity}, {shippingState} - {shippingPincode}</p>
                  <p>{form.getValues('billingPhone')}</p>
                </CardContent>
              </Card>
            )}
            
            <Card>
                <CardHeader>
                <CardTitle>{checkoutType === 'service' ? "Service(s) in Booking" : "Items in Order"}</CardTitle>
                </CardHeader>
                <CardContent>
                <Table>
                    <TableHeader>
                    <TableRow>
                        <TableHead>Item</TableHead>
                        <TableHead className="text-center w-[60px]">Qty</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                    </TableHeader>
                    <TableBody>
                    {cartItems.map((item) => (
                        <TableRow key={item.id}>
                        <TableCell>
                            <p className="font-medium truncate max-w-[150px] sm:max-w-xs">{item.name}</p>
                             {item.price > item.effectivePrice && (
                                <p className="text-xs text-muted-foreground">
                                    Original: <span className="line-through">₹{item.price.toFixed(2)}</span>
                                </p>
                            )}
                            <p className="text-xs">Price: ₹{item.effectivePrice.toFixed(2)}</p>
                        </TableCell>
                        <TableCell className="text-center">{item.quantity}</TableCell>
                        <TableCell className="text-right font-semibold">₹{(item.effectivePrice * item.quantity).toFixed(2)}</TableCell>
                        </TableRow>
                    ))}
                    </TableBody>
                </Table>
                </CardContent>
            </Card>

            {checkoutType === 'product' && (
              <Card>
                  <CardHeader>
                      <CardTitle className="flex items-center"><CreditCard className="mr-2 h-5 w-5"/>Payment Method</CardTitle>
                  </CardHeader>
                  <CardContent>
                      <RadioGroup value={paymentMethod} onValueChange={(v) => setPaymentMethod(v as 'online' | 'cod')} className="space-y-3">
                          <Label htmlFor="online" className="flex items-center gap-3 p-3 rounded-md border has-[:checked]:border-primary has-[:checked]:bg-muted/50 cursor-pointer transition-colors">
                              <RadioGroupItem value="online" id="online" />
                              <div className="flex flex-col">
                                  <span>Online Payment</span>
                                  <span className="text-xs text-muted-foreground">Pay with UPI, Card, etc.</span>
                              </div>
                          </Label>
                          <Label htmlFor="cod" className="flex items-center gap-3 p-3 rounded-md border has-[:checked]:border-primary has-[:checked]:bg-muted/50 cursor-pointer transition-colors">
                              <RadioGroupItem value="cod" id="cod" />
                              <div className="flex flex-col">
                                  <span>Cash on Delivery (COD)</span>
                                  <span className="text-xs text-muted-foreground">Pay when you receive the order.</span>
                              </div>
                          </Label>
                      </RadioGroup>
                  </CardContent>
              </Card>
            )}

            <Card className="sticky top-20"> 
              <CardHeader>
                <CardTitle>Payment Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                 {checkoutType === 'service' ? (
                  <>
                    <div className="flex justify-between text-muted-foreground">
                      <span>Total Service Cost</span>
                      <span>₹{subTotalAfterDiscount.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between font-semibold text-primary">
                      <span>Advance ({ADVANCE_PERCENTAGE * 100}%)</span>
                      <span>₹{advanceAmount.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>Balance Due</span>
                      <span>₹{balanceAmount.toFixed(2)}</span>
                    </div>
                  </>
                 ) : (
                    <>
                      <div className="flex justify-between text-muted-foreground">
                        <span>Original Price Total</span>
                        <span>₹{totalOriginalPrice.toFixed(2)}</span>
                      </div>
                      {totalDiscountAmount > 0 && (
                        <div className="flex justify-between text-sm text-green-600">
                          <span>Total Savings</span>
                          <span>- ₹{totalDiscountAmount.toFixed(2)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-muted-foreground">
                        <span>Subtotal (After Discount)</span>
                        <span>₹{subTotalAfterDiscount.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-muted-foreground">
                        <span>Shipping</span>
                        <span className="text-green-600">Free</span> 
                      </div>
                    </>
                 )}
                <Separator />
                <div className="flex justify-between font-semibold text-xl">
                  <span>Amount Payable</span>
                  <span>₹{(checkoutType === 'service' ? advanceAmount : subTotalAfterDiscount).toFixed(2)}</span>
                </div>

                {paymentMethod === 'online' && showUpiPayment && profileData.upiId && (
                  <div className="pt-4 space-y-3 text-center">
                    <Separator />
                    <p className="text-sm font-medium text-primary">Pay using UPI:</p>
                    <p className="text-lg font-semibold">{profileData.upiId}</p>
                    {upiQrValue && (
                      <div className="flex justify-center p-2 bg-white rounded-md border shadow-sm my-2 mx-auto max-w-[200px]">
                        <QRCodeSVG value={upiQrValue} size={180} level="M" includeMargin={true} />
                      </div>
                    )}
                    <p className="text-xs text-muted-foreground">Scan the QR code or use the UPI ID to complete the payment.</p>
                  </div>
                )}
                
                {paymentMethod === 'cod' && checkoutType === 'product' && (
                    <div className="pt-4 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
                        <Truck className="h-5 w-5 text-primary" />
                        <span>Pay with cash upon delivery.</span>
                    </div>
                )}


                {paymentMethod === 'online' && !showUpiPayment && (
                  <div className="pt-4 text-center text-xs text-muted-foreground">
                    <CreditCard className="inline-block h-4 w-4 mr-1 text-primary" />
                    Payment processing is simulated for this order.
                  </div>
                )}
              </CardContent>
              <CardFooter>
                <Button type="submit" className="w-full" size="lg" disabled={form.formState.isSubmitting}>
                  <CheckCircle className="mr-2 h-5 w-5" /> 
                  {form.formState.isSubmitting ? 'Processing...' : (checkoutType === 'service' ? 'Confirm Booking' : 'Confirm Order')}
                </Button>
              </CardFooter>
            </Card>
          </div>
        </form>
      </Form>
    </div>
  );
}
