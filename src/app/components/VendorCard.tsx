
'use client';

import type { Vendor } from '@/lib/types';
import Image from 'next/image';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Store, ArrowRight, MapPin } from 'lucide-react';

interface VendorCardProps {
  vendor: Vendor;
}

export function VendorCard({ vendor }: VendorCardProps) {
  return (
    <div className="group relative flex flex-col overflow-hidden text-left border rounded-lg hover:shadow-lg transition-shadow bg-muted/50 h-full">
      <Link href={`/shop/${vendor.id}`} aria-label={`Visit ${vendor.businessName}'s shop`}>
        <div className="aspect-video w-full relative overflow-hidden bg-secondary">
          {vendor.shopPhotoUrl ? (
            <Image 
              src={vendor.shopPhotoUrl} 
              alt={`${vendor.businessName} shop`} 
              layout="fill" 
              objectFit="cover" 
              className="group-hover:scale-105 transition-transform duration-300"
              data-ai-hint={(vendor.businessCategory || 'storefront shop').split(" ").slice(0,2).join(" ").toLowerCase()}
            />
          ) : (
            <div className="flex items-center justify-center h-full" data-ai-hint="storefront placeholder">
              <Store className="w-16 h-16 text-muted-foreground" />
            </div>
          )}
        </div>
      </Link>
      <div className="p-4 flex-grow flex flex-col">
        <h3 className="text-lg font-semibold text-foreground">
          <Link href={`/shop/${vendor.id}`}>{vendor.businessName}</Link>
        </h3>
        {vendor.address && (
            <p className="flex items-start text-sm text-muted-foreground mt-2" title={vendor.address}>
                <MapPin className="h-4 w-4 mr-2 mt-0.5 flex-shrink-0" />
                <span className="line-clamp-2">{vendor.address}</span>
            </p>
        )}
        <div className="flex-grow"></div>
        <div className="mt-4">
             <Button asChild size="sm" variant="link" className="p-0 h-auto">
                <Link href={`/shop/${vendor.id}`}>
                    Visit Shop <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
            </Button>
        </div>
      </div>
    </div>
  );
}
