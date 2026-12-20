
'use client';

import type { Product } from '@/lib/types';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useCart } from '@/hooks/useCart';
import { Badge } from '@/components/ui/badge';
import { Star, Heart, ShoppingCart, Calendar, Store as VendorIcon } from 'lucide-react';
import Link from 'next/link';

interface ProductCardProps {
  product: Product;
  viewMode?: 'owner' | 'public';
  onDelete?: (productId: string) => void;
  onEdit?: (product: Product) => void;
}

export function ProductCard({ product, viewMode = 'public', onDelete, onEdit }: ProductCardProps) {
  const { toast } = useToast();
  const { addToCart } = useCart();

  const isService = product.category?.toLowerCase().includes('service');

  const discountedPrice = product.discountPercent && product.discountPercent > 0
    ? product.price * (1 - product.discountPercent / 100)
    : product.price;

  const handleAddToCart = () => {
    if (isService) {
        addToCart(product, 1);
        toast({
          title: 'Service Added to Cart',
          description: `Booking for '${product.name}' has been added. Proceed to checkout to finalize.`
        });
        return;
    }
    if (product.stock > 0) {
      addToCart(product, 1);
    } else {
      toast({
        title: "Out of Stock",
        description: `${product.name} is currently out of stock.`,
        variant: "destructive",
      });
    }
  };
  
  const handleLike = () => {
      toast({
          title: "Liked!",
          description: `You liked ${product.name}.`
      })
  }

  const primaryPhoto = product.photoUrls?.[0] || "https://placehold.co/400x400.png";

  return (
    <div className="group relative flex flex-col overflow-hidden rounded-lg border bg-card text-card-foreground shadow-sm transition-all duration-300 hover:shadow-lg h-full">
      <Link href={`/products/${product.id}`} className="block">
        <div className="relative aspect-square w-full bg-secondary overflow-hidden">
          <Image
            src={primaryPhoto}
            alt={product.name}
            fill
            style={{ objectFit: 'contain' }}
            className="group-hover:scale-105 transition-transform duration-300 p-2"
            data-ai-hint={product.name.split(" ").slice(0,2).join(" ").toLowerCase()}
          />
           {isService && (
              <Badge variant="secondary" className="absolute top-2 left-2 rounded-md">Service</Badge>
           )}
           {product.discountPercent && product.discountPercent > 0 && !isService && (
              <Badge variant="destructive" className="absolute top-2 left-2 rounded-md">-{product.discountPercent}%</Badge>
           )}
        </div>
      </Link>

      <div className="p-4 flex-grow flex flex-col">
        <h3 className="text-md font-semibold text-foreground min-h-[40px] line-clamp-2" title={product.name}>
          <Link href={`/products/${product.id}`} className="hover:text-primary">{product.name}</Link>
        </h3>

        <div className="mt-2 text-sm text-muted-foreground min-h-[48px] line-clamp-2">
            {product.description}
        </div>
        
        <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
          {product.rating && (
            <div className="flex items-center gap-1 text-amber-600">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
              <span className="font-semibold pt-px">{product.rating.toFixed(1)}</span>
              <span className="text-muted-foreground">({product.reviewCount || 0})</span>
            </div>
          )}
          {product.likes !== undefined && (
            <div className="flex items-center gap-1 text-rose-600">
               <Heart className="w-3.5 h-3.5 fill-rose-100 text-rose-500" />
               <span className="font-semibold pt-px">{product.likes}</span>
            </div>
          )}
        </div>
        
        <div className="mt-3 pt-3 border-t flex-grow flex flex-col justify-end">
            <div className="flex items-baseline gap-2">
                <p className="text-xl font-bold text-primary">₹{discountedPrice.toFixed(2)}</p>
                {product.discountPercent && product.discountPercent > 0 && !isService && (
                    <s className="text-sm font-normal text-muted-foreground">
                        ₹{product.price.toFixed(2)}
                    </s>
                )}
            </div>
        </div>
      </div>
      
      <div className="p-4 pt-0 flex flex-col gap-2">
         {viewMode === 'owner' ? (
             <div className="flex gap-2">
                <Button variant="outline" size="sm" className="flex-1" onClick={() => onEdit?.(product)}>Edit</Button>
                <Button variant="destructive" size="sm" className="flex-1" onClick={() => onDelete?.(product.id)}>Delete</Button>
            </div>
         ) : (
            <div className="flex items-center gap-2">
             <Button
                variant={product.stock > 0 || isService ? 'default' : 'secondary'}
                size="sm"
                className="w-full"
                onClick={handleAddToCart}
                disabled={product.stock <= 0 && !isService}
            >
                {isService 
                  ? <><Calendar className="mr-2 h-4 w-4" /> Book Service</>
                  : (product.stock > 0 ? <><ShoppingCart className="mr-2 h-4 w-4" /> Add to Cart</> : 'Sold Out')}
            </Button>
             <Button variant="outline" size="icon" onClick={handleLike} className="flex-shrink-0">
                <Heart className="w-4 h-4" />
            </Button>
            </div>
         )}
      </div>
    </div>
  );
}
