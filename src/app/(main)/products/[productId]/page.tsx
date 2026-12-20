
'use client';

import { useParams, notFound, useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';
import type { Product, Vendor } from '@/lib/types';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Star, ShoppingCart, ArrowLeft, ZoomIn } from 'lucide-react';
import { useCart } from '@/hooks/useCart';
import {
  Dialog,
  DialogContent,
  DialogTrigger,
} from "@/components/ui/dialog"
import Link from 'next/link';
import { useLocalStorage } from '@/hooks/useLocalStorage';

const PRODUCTS_STORAGE_KEY = 'dukaango-products';
const VENDORS_STORAGE_KEY = 'dukaango-vendors';


export default function ProductDetailPage() {
  const params = useParams();
  const router = useRouter();
  const productId = params.productId as string;
  
  const [allProducts] = useLocalStorage<Product[]>(PRODUCTS_STORAGE_KEY, []);
  const [allVendors] = useLocalStorage<Vendor[]>(VENDORS_STORAGE_KEY, []);

  const [product, setProduct] = useState<Product | null>(null);
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [selectedImage, setSelectedImage] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const { addToCart } = useCart();

  useEffect(() => {
    if (!productId) return;

    setIsLoading(true);
    const foundProduct = allProducts.find(p => p.id === productId);
    
    if (foundProduct) {
        setProduct(foundProduct);
        if (foundProduct.photoUrls?.[0]) {
            setSelectedImage(foundProduct.photoUrls[0]);
        }
        if (foundProduct.vendorId) {
            const foundVendor = allVendors.find(v => v.id === foundProduct.vendorId);
            setVendor(foundVendor || null);
        }
    } else {
        setProduct(null);
    }
    setIsLoading(false);

  }, [productId, allProducts, allVendors]);

  const handleAddToCart = () => {
    if (product) {
      addToCart(product, 1);
    }
  };
  
  if (isLoading) {
    return <div className="flex items-center justify-center h-screen">Loading Product...</div>;
  }

  if (!product) {
    notFound();
    return null;
  }
  
  const discountedPrice = product.discountPercent && product.discountPercent > 0
    ? product.price * (1 - product.discountPercent / 100)
    : product.price;
  const isService = product.category?.toLowerCase().includes('service');

  return (
    <div className="container mx-auto px-4 py-8">
       <Button variant="outline" onClick={() => router.back()} className="mb-4">
          <ArrowLeft className="mr-2 h-4 w-4" /> Back
        </Button>
      <Card>
        <div className="grid md:grid-cols-2 gap-8 p-4 md:p-8">
          {/* Image Gallery */}
          <div className="space-y-4">
             <Dialog>
                <DialogTrigger asChild>
                    <div className="group aspect-square w-full relative overflow-hidden rounded-lg border cursor-zoom-in bg-muted">
                        <Image
                            src={selectedImage || "https://placehold.co/600x600.png"}
                            alt={product.name}
                            layout="fill"
                            objectFit="contain"
                            className="transition-transform duration-300 group-hover:scale-105 p-2"
                            data-ai-hint={product.name.split(" ").slice(0,2).join(" ").toLowerCase()}
                        />
                         <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                            <ZoomIn className="h-16 w-16 text-white" />
                        </div>
                    </div>
                </DialogTrigger>
                <DialogContent className="max-w-3xl h-auto p-0 bg-transparent border-0 shadow-none">
                   <Image
                        src={selectedImage || "https://placehold.co/800x800.png"}
                        alt={product.name}
                        width={800}
                        height={800}
                        className="w-full h-full object-contain rounded-lg"
                        data-ai-hint={product.name.split(" ").slice(0,2).join(" ").toLowerCase()}
                    />
                </DialogContent>
            </Dialog>

            {product.photoUrls && product.photoUrls.length > 1 && (
              <div className="grid grid-cols-5 gap-2">
                {product.photoUrls.map((url, index) => (
                  <div
                    key={index}
                    className={`relative aspect-square rounded-md overflow-hidden border-2 cursor-pointer bg-muted ${selectedImage === url ? 'border-primary' : 'border-transparent'}`}
                    onClick={() => setSelectedImage(url)}
                  >
                    <Image
                      src={url}
                      alt={`${product.name} thumbnail ${index + 1}`}
                      layout="fill"
                      objectFit="cover"
                      data-ai-hint={product.name.split(" ").slice(0,2).join(" ").toLowerCase()}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Product Details */}
          <div className="space-y-6">
            <div>
              <div className="flex justify-between items-start">
                  {product.category && <Badge variant="secondary">{product.category}</Badge>}
                  {vendor && (
                    <Button variant="link" asChild className="p-0 h-auto">
                        <Link href={`/shop/${vendor.id}`}>Visit {vendor.businessName}</Link>
                    </Button>
                  )}
              </div>
              <h1 className="text-3xl font-bold font-headline mt-2">{product.name}</h1>
              {product.rating && (
                 <div className="flex items-center gap-2 text-sm text-muted-foreground mt-2">
                    <div className="flex items-center text-amber-500">
                        {[...Array(5)].map((_, i) => (
                            <Star key={i} className={`h-5 w-5 ${i < Math.round(product.rating || 0) ? 'fill-amber-500 stroke-amber-600' : 'fill-muted stroke-muted-foreground'}`} />
                        ))}
                    </div>
                    <span>{product.rating.toFixed(1)}</span>
                    <span>({product.reviewCount || 0} reviews)</span>
                    <span>·</span>
                    <span>{product.likes || 0} likes</span>
                 </div>
              )}
            </div>

            <p className="text-muted-foreground">{product.description}</p>
            
            <div className="flex items-baseline gap-4">
              <span className="text-4xl font-bold text-primary">₹{discountedPrice.toFixed(2)}</span>
              {product.discountPercent && product.discountPercent > 0 && (
                <span className="text-xl text-muted-foreground line-through">₹{product.price.toFixed(2)}</span>
              )}
            </div>
            
            <Button size="lg" className="w-full" onClick={handleAddToCart} disabled={!isService && product.stock <= 0}>
              <ShoppingCart className="mr-2 h-5 w-5" />
              {isService ? 'Book Service' : (product.stock > 0 ? 'Add to Cart' : 'Out of Stock')}
            </Button>
            
            {product.videoUrl && (
                 <div className="aspect-video w-full mt-6">
                    <iframe 
                        width="100%" 
                        height="100%" 
                        src={product.videoUrl} 
                        title="Product video"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" 
                        allowFullScreen
                        className="rounded-lg border"
                    ></iframe>
                 </div>
            )}

          </div>
        </div>
      </Card>
    </div>
  );
}
