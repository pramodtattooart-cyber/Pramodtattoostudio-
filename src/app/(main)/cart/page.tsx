
'use client';

import { useCart } from '@/hooks/useCart';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import Image from 'next/image';
import { Trash2, MinusCircle, PlusCircle, ShoppingCart, ShoppingBag } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import Link from 'next/link';
import type { Product } from '@/lib/types';
import { useState, useEffect, useMemo } from 'react';
import Slider from "react-slick";
import "slick-carousel/slick/slick.css";
import "slick-carousel/slick/slick-theme.css";
import { useToast } from '@/hooks/use-toast';
import { INITIAL_PRODUCTS } from '@/lib/data';
import { useLocalStorage } from '@/hooks/useLocalStorage';


const PRODUCTS_STORAGE_KEY = 'dukaango-products';

export default function CartPage() {
  const { cartItems, removeFromCart, updateItemQuantity, getCartTotal, clearCart, isClientReady, addToCart: addItemToCartHook } = useCart();
  const [allProducts] = useLocalStorage<Product[]>(PRODUCTS_STORAGE_KEY, INITIAL_PRODUCTS);
  const subTotalAfterDiscount = getCartTotal();
  const [suggestedProducts, setSuggestedProducts] = useState<Product[]>([]);
  const { toast } = useToast();


  const totalOriginalPrice = isClientReady
    ? cartItems.reduce((acc, item) => acc + item.price * item.quantity, 0)
    : 0;
  const totalDiscountAmount = isClientReady ? totalOriginalPrice - subTotalAfterDiscount : 0;

  useEffect(() => {
    if (isClientReady && allProducts.length > 0 && cartItems) {
      const cartItemIds = new Set(cartItems.map(item => item.id));
      const recentProducts = allProducts
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .filter(product => !cartItemIds.has(product.id) && product.stock > 0)
        .slice(0, 10); // Take top 10 recent, non-cart items with stock
      setSuggestedProducts(recentProducts);
    }
  }, [isClientReady, cartItems, allProducts]);

  const handleAddToCartSuggestion = (product: Product) => {
    if (product.stock > 0) {
      addItemToCartHook(product, 1);
    } else {
      toast({
        title: "Out of Stock",
        description: `${product.name} is currently out of stock.`,
        variant: "destructive",
      });
    }
  };

  const renderSuggestedProductBox = (product: Product) => (
    <div key={product.id} className="px-2 py-2 h-full">
      <Card className="shadow-sm hover:shadow-lg transition-shadow duration-300 flex flex-col h-full rounded-lg overflow-hidden border border-border/70 group">
        <Link href={`/shop/${product.vendorId || 'unknown'}`} className="block">
          <div className="relative w-full h-[100px]">
            <Image
              src={product.photoUrls?.[0] || "https://placehold.co/200x200.png"}
              alt={product.name}
              fill
              style={{ objectFit: 'cover' }}
              className="rounded-t-lg group-hover:scale-105 transition-transform"
              data-ai-hint={product.name.split(" ").slice(0,2).join(" ").toLowerCase()}
            />
          </div>
        </Link>
        <CardContent className="p-3 flex-grow flex flex-col">
          <Link href={`/shop/${product.vendorId || 'unknown'}`} className="block">
            <h3 className="text-md font-semibold truncate group-hover:text-primary" title={product.name}>{product.name}</h3>
          </Link>
          <p className="text-primary font-semibold text-sm">₹{
             product.discountPercent && product.discountPercent > 0
             ? (product.price * (1 - product.discountPercent / 100)).toFixed(2)
             : product.price.toFixed(2)
          }</p>
          <div className="flex-grow"></div>
          <Button
            className="mt-2 w-full"
            size="sm"
            variant={product.stock > 0 ? "outline" : "secondary"}
            onClick={() => handleAddToCartSuggestion(product)}
            disabled={product.stock <= 0}
          >
            <ShoppingCart className="h-4 w-4 mr-1" /> {product.stock > 0 ? 'Add' : 'Out of Stock'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );

  const suggestionSliderSettings = useMemo(() => ({
    dots: suggestedProducts.length > 1,
    infinite: suggestedProducts.length > Math.min(suggestedProducts.length, 4),
    speed: 500,
    slidesToScroll: 1,
    slidesToShow: Math.min(suggestedProducts.length, 4),
    responsive: [
       {
        breakpoint: 1280, // lg
        settings: { slidesToShow: Math.min(suggestedProducts.length, 3), infinite: suggestedProducts.length > 3, arrows: suggestedProducts.length > 3 }
      },
      {
        breakpoint: 1024, // md
        settings: { slidesToShow: Math.min(suggestedProducts.length, 2), infinite: suggestedProducts.length > 2, arrows: suggestedProducts.length > 2 }
      },
      {
        breakpoint: 768, // sm
        settings: { slidesToShow: Math.min(suggestedProducts.length, 1), infinite: suggestedProducts.length > 1, arrows: suggestedProducts.length > 1 }
      }
    ]
  }), [suggestedProducts.length]);


  if (!isClientReady) {
    return (
      <div className="space-y-8">
        <div className="flex flex-col items-center justify-center pt-10">
          <ShoppingCart className="h-12 w-12 text-muted-foreground mb-4" />
          <h1 className="font-headline text-3xl font-semibold text-primary mb-2">Loading Your Cart...</h1>
          <p className="text-muted-foreground">Please wait a moment.</p>
        </div>
      </div>
    );
  }

  if (cartItems.length === 0) {
    return (
      <div className="space-y-8">
        <div className="flex flex-col items-center justify-center pt-10">
           <ShoppingCart className="h-16 w-16 text-muted-foreground mb-6" />
          <h1 className="font-headline text-3xl font-semibold text-primary mb-2">Your Cart is Empty</h1>
          <p className="text-muted-foreground mb-6">Looks like you haven&apos;t added anything to your cart yet.</p>
          <Button asChild>
            <Link href="/">Start Shopping</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-headline text-3xl font-semibold text-primary">Your Shopping Cart</h1>
        <p className="text-muted-foreground">Review items in your cart and proceed to checkout.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Cart Items ({cartItems.reduce((acc, item) => acc + item.quantity, 0)})</CardTitle>
          <CardDescription>Manage your selected products below.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[80px]">Image</TableHead>
                <TableHead>Product</TableHead>
                <TableHead className="text-center">Quantity</TableHead>
                <TableHead className="text-right">Unit Price</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cartItems.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <div className="relative h-16 w-16 rounded-md overflow-hidden border bg-muted">
                      {item.photoUrl ? (
                        <Image src={item.photoUrl} alt={item.name} layout="fill" objectFit="cover" data-ai-hint="cart item product"/>
                      ) : (
                        <ShoppingCart className="h-full w-full p-4 text-muted-foreground" />
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <p className="font-medium truncate max-w-xs">{item.name}</p>
                    {item.price > item.effectivePrice && (
                         <p className="text-xs text-muted-foreground">
                            Discounted from <span className="line-through">₹{item.price.toFixed(2)}</span>
                        </p>
                    )}
                    {item.vendorId && <p className="text-xs text-muted-foreground">Vendor ID: {item.vendorId.slice(0,6)}...</p>}
                  </TableCell>
                  <TableCell className="text-center">
                    <div className="flex items-center justify-center space-x-2">
                      <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => updateItemQuantity(item.id, item.quantity - 1)} disabled={item.quantity <= 1}>
                        <MinusCircle className="h-4 w-4" />
                      </Button>
                      <Input
                        type="number"
                        value={item.quantity}
                        onChange={(e) => {
                            const newQuantity = parseInt(e.target.value, 10);
                            if (!isNaN(newQuantity) && newQuantity >= 1) {
                                updateItemQuantity(item.id, newQuantity);
                            } else if (e.target.value === "") {
                                // Allow clearing field, then handle on blur or next action
                            }
                        }}
                        onBlur={(e) => {
                            if (item.quantity < 1 || isNaN(item.quantity)) {
                                updateItemQuantity(item.id, 1);
                            }
                        }}
                        className="w-12 h-8 text-center px-1"
                        min="1"
                      />
                      <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => updateItemQuantity(item.id, item.quantity + 1)}>
                        <PlusCircle className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                  <TableCell className="text-right font-medium">₹{item.effectivePrice.toFixed(2)}</TableCell>
                  <TableCell className="text-right font-semibold">₹{(item.effectivePrice * item.quantity).toFixed(2)}</TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" onClick={() => removeFromCart(item.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Suggested Products Section */}
      {isClientReady && suggestedProducts.length > 0 && (
        <section className="my-8">
          <h2 className="text-2xl font-semibold mb-4 font-headline text-primary">You might also like...</h2>
          <Slider {...suggestionSliderSettings}>
            {suggestedProducts.map(renderSuggestedProductBox)}
          </Slider>
        </section>
      )}

      <Separator />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-4">
           {/* Placeholder for Coupon Code or Additional Notes */}
        </div>
        <Card className="md:col-span-1">
          <CardHeader>
            <CardTitle>Order Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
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
            <Separator />
            <div className="flex justify-between font-semibold text-lg">
              <span>Total</span>
              <span>₹{subTotalAfterDiscount.toFixed(2)}</span>
            </div>
          </CardContent>
          <CardFooter className="flex-col space-y-3">
            <Button asChild className="w-full" size="lg">
              <Link href="/checkout">
                <ShoppingBag className="mr-2 h-5 w-5" /> Place Order
              </Link>
            </Button>
            <Button variant="outline" className="w-full" onClick={clearCart}>
              Clear Cart
            </Button>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
