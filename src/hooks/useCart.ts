
'use client';

import { useState, useEffect, useCallback } from 'react';
import type { Product, CartItem } from '@/lib/types';
import { useLocalStorage } from './useLocalStorage';
import { useToast } from './use-toast';

const CART_STORAGE_KEY = 'dukaango-cart';

export function useCart() {
  const [cartItems, setCartItems] = useLocalStorage<CartItem[]>(CART_STORAGE_KEY, []);
  const { toast } = useToast();
  const [isClientReady, setIsClientReady] = useState(false);

  useEffect(() => {
    setIsClientReady(true);
  }, []);

  const addToCart = useCallback((product: Product, quantityToAdd: number = 1) => {
    setCartItems((prevItems) => {
      // Logic to prevent mixed carts of products and services
      if (prevItems.length > 0) {
        const cartHasServices = prevItems.some(item => item.category?.toLowerCase().includes('service'));
        const cartHasProducts = prevItems.some(item => !item.category?.toLowerCase().includes('service'));
        const isNewItemService = !!product.category?.toLowerCase().includes('service');

        if (cartHasServices && !isNewItemService) {
          toast({
            title: 'Mixed Cart Not Allowed',
            description: 'Please complete your service booking before adding products to the cart.',
            variant: 'destructive',
            duration: 5000,
          });
          return prevItems;
        }
        if (cartHasProducts && isNewItemService) {
          toast({
            title: 'Mixed Cart Not Allowed',
            description: 'Please purchase your products before booking a service.',
            variant: 'destructive',
            duration: 5000,
          });
          return prevItems;
        }
      }

      if (product.stock < quantityToAdd && !product.category?.toLowerCase().includes('service')) {
        toast({
          title: 'Out of Stock',
          description: `Cannot add ${product.name}, not enough stock.`,
          variant: 'destructive',
        });
        return prevItems;
      }

      const existingItem = prevItems.find((item) => item.id === product.id);
      const effectivePrice = product.discountPercent && product.discountPercent > 0
        ? product.price * (1 - product.discountPercent / 100)
        : product.price;

      let newItems;
      if (existingItem) {
        const newQuantity = existingItem.quantity + quantityToAdd;
        if (product.stock < newQuantity && !product.category?.toLowerCase().includes('service')) {
          toast({
            title: 'Stock Limit Reached',
            description: `Only ${product.stock - existingItem.quantity} more unit(s) of ${product.name} can be added.`,
            variant: 'destructive',
          });
          newItems = prevItems.map((item) =>
            item.id === product.id ? { ...item, quantity: product.stock } : item
          );
        } else {
          newItems = prevItems.map((item) =>
            item.id === product.id ? { ...item, quantity: newQuantity, effectivePrice, category: product.category } : item
          );
        }
      } else {
        newItems = [...prevItems, { 
          id: product.id, 
          name: product.name, 
          price: product.price, // Original price
          effectivePrice, // Price after discount
          quantity: quantityToAdd, 
          photoUrl: product.photoUrls?.[0],
          vendorId: product.vendorId,
          category: product.category
        }];
      }
      
      toast({
        title: 'Added to Cart',
        description: `${product.name} (${quantityToAdd}) added to your cart.`,
      });

      return newItems;
    });
  }, [setCartItems, toast]);

  const removeFromCart = useCallback((productId: string) => {
    setCartItems((prevItems) => prevItems.filter((item) => item.id !== productId));
    toast({
      title: 'Item Removed',
      description: 'The item has been removed from your cart.',
      variant: 'destructive'
    });
  }, [setCartItems, toast]);

  const updateItemQuantity = useCallback((productId: string, newQuantity: number) => {
    if (newQuantity <= 0) {
      removeFromCart(productId);
      return;
    }
    
    setCartItems((prevItems) => {
       const itemToUpdate = prevItems.find(item => item.id === productId);
       // In a real app, check product stock here before updating quantity
       // For simplicity, we're not re-fetching product stock details in the cart hook itself.
       // This check should ideally happen by looking up the original product's stock.
       // If stock data is not available here directly, this check is limited.

       // Assuming we have stock info on the product object that was used to add to cart (not ideal but for demo)
       // Or we rely on the addToCart check initially.
       // A more robust solution involves having access to product stock in the cart context.
       
      return prevItems.map((item) =>
        item.id === productId ? { ...item, quantity: newQuantity } : item
      );
    });
    toast({
      title: 'Cart Updated',
      description: 'Item quantity has been updated.',
    });
  }, [setCartItems, toast, removeFromCart]);

  const clearCart = useCallback(() => {
    setCartItems([]);
    toast({
      title: 'Cart Cleared',
      description: 'Your shopping cart is now empty.',
    });
  }, [setCartItems, toast]);

  const getCartTotal = useCallback(() => {
    if (!isClientReady) return 0; // Ensure calculations run client-side
    return cartItems.reduce((total, item) => total + item.effectivePrice * item.quantity, 0);
  }, [cartItems, isClientReady]);

  const getItemCount = useCallback(() => {
    if (!isClientReady) return 0;
    return cartItems.reduce((count, item) => count + item.quantity, 0);
  }, [cartItems, isClientReady]);

  // Return clientItems only when isClientReady to avoid hydration issues
  const clientCartItems = isClientReady ? cartItems : [];

  return {
    cartItems: clientCartItems,
    addToCart,
    removeFromCart,
    updateItemQuantity,
    clearCart,
    getCartTotal,
    getItemCount,
    isClientReady // Expose for components that need to know
  };
}
