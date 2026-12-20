
'use client';

import { useState, useEffect, useMemo } from 'react';
import type { Vendor } from '@/lib/types';
import { VendorCard } from '@/app/components/VendorCard';
import { Input } from '@/components/ui/input';
import { Search, Store } from 'lucide-react';
import { useLocalStorage } from '@/hooks/useLocalStorage';

const VENDORS_STORAGE_KEY = 'dukaango-vendors';

export default function BrowseShopsPage() {
  const [allVendors] = useLocalStorage<Vendor[]>(VENDORS_STORAGE_KEY, []);
  const [isClient, setIsClient] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setIsClient(true);
    // Simulate loading for a moment
    setTimeout(() => setLoading(false), 200);
  }, []);

  const filteredVendors = useMemo(() => {
    if (!isClient) return [];
    
    if (!searchTerm) {
      return allVendors.filter(v => v.status === 'Active');
    }
    
    return allVendors.filter(vendor =>
      vendor.status === 'Active' &&
      (vendor.businessName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (vendor.businessCategory && vendor.businessCategory.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (vendor.address && vendor.address.toLowerCase().includes(searchTerm.toLowerCase())))
    );
  }, [isClient, searchTerm, allVendors]);
  
  const renderContent = () => {
    if (loading) {
       return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 animate-pulse">
            {[...Array(6)].map((_, i) => <div key={i} className="h-72 w-full bg-muted rounded-lg"></div>)}
        </div>
       );
    }
    if (filteredVendors.length > 0) {
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredVendors.map((vendor) => (
            <VendorCard key={vendor.id} vendor={vendor} />
          ))}
        </div>
      );
    }
    return (
      <div className="text-center py-16">
        <Store className="mx-auto h-16 w-16 text-muted-foreground mb-4" />
        <h2 className="text-xl font-semibold">No Shops Found</h2>
        <p className="text-muted-foreground mt-2">
          {searchTerm ? "No shops match your search. Try different keywords." : "There are currently no active shops."}
        </p>
      </div>
    );
  };


  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-headline text-3xl font-semibold text-primary">Explore All Shops</h1>
        <p className="text-muted-foreground">Find the best local shops and services near you.</p>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="text"
          placeholder="Search by shop name, category, or location..."
          className="w-full pl-10 text-base"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      {isClient && renderContent()}
      
    </div>
  );
}
