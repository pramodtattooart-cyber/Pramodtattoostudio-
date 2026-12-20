
'use client';

import { useState, useEffect, useRef } from 'react';
import type { Product, Vendor } from '@/lib/types';
import { ProductForm } from './components/ProductForm';
import { ProductCard } from './components/ProductCard';
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/hooks/use-toast';
import { PackageSearch, AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { storage } from '@/lib/firebase';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';


const PRODUCTS_STORAGE_KEY = 'dukaango-products';

export default function ProductsPage() {
  const { currentUser, loading: authLoading } = useAuth();
  const { toast } = useToast();

  const [products, setProducts] = useLocalStorage<Product[]>(PRODUCTS_STORAGE_KEY, []);
  const [isClientReady, setIsClientReady] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const productFormRef = useRef<HTMLDivElement>(null);
  const [loadingProducts, setLoadingProducts] = useState(true);
  
  const userProducts = products.filter(p => p.vendorId === currentUser?.myVendorId);

  useEffect(() => {
    setIsClientReady(true);
    setLoadingProducts(false);
  }, []);
  
  const handleSaveProduct = async (
    productData: Omit<Product, 'id' | 'createdAt' | 'photoUrls' | 'vendorId'>,
    photoFiles?: File[]
  ) => {
     if (!currentUser?.myVendorId) {
        toast({
            title: 'Action Required: Save Your Profile',
            description: "To add or edit products, please go to Settings and save your business profile first.",
            variant: 'destructive',
        });
        return;
    }

    try {
        let photoUrlsToSave: string[] = editingProduct?.photoUrls || [];

        if (photoFiles && photoFiles.length > 0) {
            // Delete old photos if editing and new photos are provided
            if (editingProduct && editingProduct.photoUrls && editingProduct.photoUrls.length > 0) {
                 for (const url of editingProduct.photoUrls) {
                    try {
                        const oldImageRef = ref(storage, url);
                        await deleteObject(oldImageRef);
                    } catch (storageError: any) {
                        if (storageError.code !== 'storage/object-not-found') {
                            console.error(`Could not delete old image ${url}:`, storageError);
                        }
                    }
                }
            }

            photoUrlsToSave = await Promise.all(
                photoFiles.map(async (file) => {
                    const storageRef = ref(storage, `products/${currentUser.myVendorId}/${Date.now()}_${file.name}`);
                    const snapshot = await uploadBytes(storageRef, file);
                    return getDownloadURL(snapshot.ref);
                })
            );
        }
        
        if (editingProduct) {
             const updatedProduct = {
                ...editingProduct,
                ...productData,
                photoUrls: photoUrlsToSave,
                vendorId: currentUser.myVendorId,
            };
            setProducts(prev => prev.map(p => p.id === editingProduct.id ? updatedProduct : p));
            
            toast({
                title: 'Product Updated!',
                description: `'${productData.name}' has been updated.`,
            });
            setEditingProduct(null);
        } else {
            const newProduct: Product = {
                id: crypto.randomUUID(),
                ...productData,
                createdAt: new Date().toISOString(),
                photoUrls: photoUrlsToSave,
                vendorId: currentUser.myVendorId,
            };
            setProducts(prev => [...prev, newProduct]);

            toast({
                title: 'Product Added!',
                description: `'${productData.name}' is now in your inventory.`,
            });
        }
    } catch (error) {
        console.error("Error saving product:", error);
        toast({
            title: 'Error Saving Product',
            description: 'An unexpected error occurred. Please try again.',
            variant: 'destructive',
        });
    }
  };

 const handleDeleteProduct = async (productId: string) => {
    try {
      const productToDelete = products.find(p => p.id === productId);
      if(!productToDelete) {
        toast({ title: 'Error', description: 'Product not found.', variant: 'destructive' });
        return;
      }
     
      // Delete images from Storage
      if (productToDelete.photoUrls && productToDelete.photoUrls.length > 0) {
        for (const url of productToDelete.photoUrls) {
          try {
            const imageRef = ref(storage, url);
            await deleteObject(imageRef);
          } catch (storageError: any) {
            if (storageError.code !== 'storage/object-not-found') {
              console.error(`Could not delete image ${url}:`, storageError);
            }
          }
        }
      }

      setProducts(prev => prev.filter(p => p.id !== productId));

      if (editingProduct?.id === productId) {
          setEditingProduct(null);
      }
      toast({
          title: 'Product Deleted',
          description: 'The product has been removed.',
          variant: 'destructive',
      });
    } catch(error) {
       console.error('Error deleting product:', error);
       toast({
          title: 'Error Deleting Product',
          description: 'Could not delete product.',
          variant: 'destructive',
      });
    }
  };

  
  const handleEditProduct = (product: Product) => {
    setEditingProduct(product);
    productFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    toast({
        title: "Editing Product",
        description: `You are now editing '${product.name}'. Make your changes in the form below.`
    });
  };

  const handleCancelEdit = () => {
    setEditingProduct(null);
    toast({
      title: "Edit Cancelled",
      description: "No changes were made to the product.",
      variant: "default"
    });
  };

  if (!isClientReady || authLoading) {
    return (
      <div className="space-y-8 animate-pulse">
        <div className="h-10 w-1/2 bg-muted rounded-md"></div>
        <div className="h-96 w-full bg-muted rounded-md"></div>
      </div>
    );
  }

  const canAddProducts = !!currentUser?.myVendorId;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-headline text-3xl font-semibold text-primary">My Products</h1>
        <p className="text-muted-foreground">Manage your product listings here. Data is saved to your device.</p>
      </div>

      {!canAddProducts && isClientReady && (
        <Card className="border-amber-500 bg-amber-50">
          <CardHeader>
            <CardTitle className="flex items-center text-amber-700">
              <AlertTriangle className="mr-2 h-6 w-6" />
              Action Required: Set Up Business Profile
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-amber-700">
              To add or manage products, you first need to **save your business profile in Settings**. This creates a unique Vendor ID for your shop.
            </p>
            <Button asChild variant="default" className="bg-amber-600 hover:bg-amber-700 text-white">
              <Link href="/settings">Go to Business Settings</Link>
            </Button>
          </CardContent>
        </Card>
      )}
      
      <div ref={productFormRef}>
        <ProductForm 
          key={editingProduct ? editingProduct.id : 'new-product-form'}
          onSubmitProduct={handleSaveProduct} 
          existingProduct={editingProduct}
          disabled={!canAddProducts} 
          onCancelEdit={editingProduct ? handleCancelEdit : undefined}
        />
      </div>

      <Separator className="my-8" />

      <section aria-labelledby="product-list-heading">
        <h2 id="product-list-heading" className="font-headline text-2xl font-medium mb-4">
          Your Listed Products ({loadingProducts ? '...' : userProducts.length})
        </h2>
        {loadingProducts ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                 {[...Array(3)].map((_, i) => <div key={i} className="h-96 w-full bg-muted rounded-lg animate-pulse"></div>)}
            </div>
        ) : userProducts.length === 0 ? (
          <Card className="flex flex-col items-center justify-center min-h-[300px] border-dashed">
            <CardHeader className="text-center">
                <div className="mx-auto bg-secondary p-4 rounded-full w-fit">
                    <PackageSearch className="h-16 w-16 text-muted-foreground" />
                </div>
              <CardTitle className="mt-4 font-headline text-2xl">No Products Yet</CardTitle>
              <CardDescription>
                {canAddProducts ? "Add your first product using the form above." : "Set up your Business Profile in Settings to start adding products."}
              </CardDescription>
            </CardHeader>
            <CardContent>
               <p className="text-sm text-muted-foreground">Your added products will appear here.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {userProducts.map((product) => (
              <ProductCard 
                key={product.id} 
                product={product} 
                onDelete={handleDeleteProduct}
                onEdit={handleEditProduct} 
                viewMode="owner" 
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
