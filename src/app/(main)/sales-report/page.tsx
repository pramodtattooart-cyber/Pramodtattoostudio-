
'use client';

import { useState, useEffect, useMemo } from 'react';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import type { Order, Product, ProfileData, CartItem } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PackageSearch, AlertTriangle, DollarSign, ShoppingBag, BarChartBig } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { format } from 'date-fns';
import { INITIAL_PRODUCTS } from '@/lib/data';
import Image from 'next/image';

interface VendorSaleItem extends CartItem {
  orderId: string;
  orderDate: string;
}

interface ProductSalesReport {
  productId: string;
  productName: string;
  photoUrl?: string;
  quantitySold: number;
  totalRevenue: number;
}

const PROFILE_STORAGE_KEY = 'dukaango-profile';
const ORDERS_STORAGE_KEY = 'dukaango-orders';
const PRODUCTS_STORAGE_KEY = 'dukaango-products';

export default function SalesReportPage() {
  const [profileData] = useLocalStorage<ProfileData>(PROFILE_STORAGE_KEY, {});
  const [allOrders] = useLocalStorage<Order[]>(ORDERS_STORAGE_KEY, []);
  const [allProducts] = useLocalStorage<Product[]>(PRODUCTS_STORAGE_KEY, INITIAL_PRODUCTS);

  const [isClientReady, setIsClientReady] = useState(false);

  useEffect(() => {
    setIsClientReady(true);
  }, []);

  const vendorSalesData = useMemo(() => {
    if (!isClientReady || !profileData.myVendorId) {
      return {
        totalSalesAmount: 0,
        totalItemsSold: 0,
        vendorOrderItems: [] as VendorSaleItem[],
        productSales: [] as ProductSalesReport[],
        orderCount: 0,
      };
    }

    let totalSalesAmount = 0;
    let totalItemsSold = 0;
    const vendorOrderItems: VendorSaleItem[] = [];
    const productSalesMap = new Map<string, ProductSalesReport>();
    const vendorOrderIds = new Set<string>();

    allOrders.forEach(order => {
      let orderContributesToVendor = false;
      order.items.forEach(item => {
        if (item.vendorId === profileData.myVendorId) {
          orderContributesToVendor = true;
          const saleAmount = item.effectivePrice * item.quantity;
          totalSalesAmount += saleAmount;
          totalItemsSold += item.quantity;
          vendorOrderItems.push({ ...item, orderId: order.id, orderDate: order.createdAt });

          // Aggregate product sales
          const existingProductSale = productSalesMap.get(item.id);
          const productDetails = allProducts.find(p => p.id === item.id);

          if (existingProductSale) {
            existingProductSale.quantitySold += item.quantity;
            existingProductSale.totalRevenue += saleAmount;
          } else {
            productSalesMap.set(item.id, {
              productId: item.id,
              productName: item.name,
              photoUrl: productDetails?.photoUrls?.[0],
              quantitySold: item.quantity,
              totalRevenue: saleAmount,
            });
          }
        }
      });
      if (orderContributesToVendor) {
        vendorOrderIds.add(order.id);
      }
    });

    const productSales = Array.from(productSalesMap.values()).sort((a, b) => b.quantitySold - a.quantitySold);
    
    vendorOrderItems.sort((a,b) => new Date(b.orderDate).getTime() - new Date(a.orderDate).getTime());


    return {
      totalSalesAmount,
      totalItemsSold,
      vendorOrderItems,
      productSales,
      orderCount: vendorOrderIds.size,
    };
  }, [isClientReady, profileData.myVendorId, allOrders, allProducts]);


  if (!isClientReady) {
    return (
      <div className="space-y-8">
        <h1 className="font-headline text-3xl font-semibold text-primary">Sales Report</h1>
        <p className="text-muted-foreground">Loading sales data...</p>
        <div className="flex justify-center items-center h-64">
          <BarChartBig className="h-16 w-16 text-muted-foreground animate-pulse" />
        </div>
      </div>
    );
  }

  if (!profileData.myVendorId) {
    return (
      <div className="space-y-8">
        <h1 className="font-headline text-3xl font-semibold text-primary">Sales Report</h1>
        <Card className="border-amber-500 bg-amber-50">
          <CardHeader>
            <CardTitle className="flex items-center text-amber-700">
              <AlertTriangle className="mr-2 h-6 w-6" />
              Vendor Profile Not Set
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-amber-700">
              Please set up and save your business profile in Settings to view sales reports.
            </p>
            <Button asChild variant="default" className="bg-amber-600 hover:bg-amber-700 text-white">
              <Link href="/settings">Go to Business Settings</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-headline text-3xl font-semibold text-primary">Your Sales Report</h1>
        <p className="text-muted-foreground">An overview of your sales performance.</p>
      </div>

      <section aria-labelledby="sales-summary">
        <h2 id="sales-summary" className="sr-only">Sales Summary</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">₹{vendorSalesData.totalSalesAmount.toFixed(2)}</div>
              <p className="text-xs text-muted-foreground">
                from {vendorSalesData.orderCount} order(s)
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Items Sold</CardTitle>
              <ShoppingBag className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{vendorSalesData.totalItemsSold}</div>
               <p className="text-xs text-muted-foreground">
                Across all your products
              </p>
            </CardContent>
          </Card>
           <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Unique Products Sold</CardTitle>
              <PackageSearch className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{vendorSalesData.productSales.length}</div>
               <p className="text-xs text-muted-foreground">
                Different types of products
              </p>
            </CardContent>
          </Card>
        </div>
      </section>

      {vendorSalesData.productSales.length > 0 && (
        <section aria-labelledby="product-sales-details">
          <Card>
            <CardHeader>
              <CardTitle>Top Selling Products</CardTitle>
              <CardDescription>Products sold by your shop, ranked by quantity.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead className="text-center">Quantity Sold</TableHead>
                    <TableHead className="text-right">Total Revenue</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vendorSalesData.productSales.slice(0, 10).map((productSale) => ( // Show top 10
                    <TableRow key={productSale.productId}>
                      <TableCell className="font-medium flex items-center gap-3">
                        {productSale.photoUrl ? (
                            <Image src={productSale.photoUrl} alt={productSale.productName} width={40} height={40} className="h-10 w-10 object-cover rounded-md" data-ai-hint="product item"/>
                        ) : (
                          <div className="h-10 w-10 bg-muted rounded-md flex items-center justify-center">
                            <PackageSearch className="h-5 w-5 text-muted-foreground" />
                          </div>
                        )}
                        <span className="truncate max-w-xs">{productSale.productName}</span>
                      </TableCell>
                      <TableCell className="text-center">{productSale.quantitySold}</TableCell>
                      <TableCell className="text-right">₹{productSale.totalRevenue.toFixed(2)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </section>
      )}

      {vendorSalesData.vendorOrderItems.length > 0 ? (
        <section aria-labelledby="order-item-details">
          <Card>
            <CardHeader>
              <CardTitle>Recent Sales Transactions</CardTitle>
              <CardDescription>Detailed list of items sold from your shop in recent orders.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order ID</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Product Name</TableHead>
                    <TableHead className="text-center">Quantity</TableHead>
                    <TableHead className="text-right">Unit Price</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vendorSalesData.vendorOrderItems.slice(0, 20).map((item, index) => ( // Show recent 20 items
                    <TableRow key={`${item.orderId}-${item.id}-${index}`}>
                       <TableCell className="font-mono text-xs">{item.orderId.slice(0, 8)}...</TableCell>
                       <TableCell className="text-xs">{format(new Date(item.orderDate), 'dd/MM/yy')}</TableCell>
                      <TableCell className="font-medium truncate max-w-xs">{item.name}</TableCell>
                      <TableCell className="text-center">{item.quantity}</TableCell>
                      <TableCell className="text-right">₹{item.effectivePrice.toFixed(2)}</TableCell>
                      <TableCell className="text-right font-semibold">₹{(item.effectivePrice * item.quantity).toFixed(2)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
               {vendorSalesData.vendorOrderItems.length > 20 && (
                <p className="text-xs text-muted-foreground text-center mt-4">Showing last 20 sold items. More data available for download (feature coming soon).</p>
              )}
            </CardContent>
          </Card>
        </section>
      ) : (
         !profileData.myVendorId && isClientReady ? null : // Handled by the "Vendor Profile Not Set" card
        <Card className="flex flex-col items-center justify-center min-h-[200px] border-dashed py-10">
          <CardHeader className="text-center">
             <div className="mx-auto bg-secondary p-4 rounded-full w-fit mb-4">
                <PackageSearch className="h-12 w-12 text-muted-foreground" />
             </div>
            <CardTitle className="font-headline text-xl">No Sales Data Found</CardTitle>
            <CardDescription>
              Looks like there are no sales recorded for your products yet.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="link">
                <Link href="/products">Manage Your Products</Link>
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

    
