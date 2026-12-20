
'use client';

import { useParams, notFound, useRouter } from 'next/navigation';
import { useState, useEffect, useCallback, useMemo } from 'react';
import type { Product, Vendor } from '@/lib/types';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Store, Phone, MapPin, Facebook, Instagram, Youtube, Share2, Loader2, Star, ImageIcon } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import Slider from "react-slick";
import "slick-carousel/slick/slick.css";
import { useCart } from '@/hooks/useCart';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/hooks/useAuth';
import { generateShareImage } from '@/ai/flows/generate-share-image';

const VENDORS_STORAGE_KEY = 'dukaango-vendors';
const PRODUCTS_STORAGE_KEY = 'dukaango-products';


const WhatsAppIcon = () => (
   <svg
      role="img"
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
      className="h-5 w-5"
      fill="currentColor"
    >
      <title>WhatsApp Business</title>
      <path d="M16.75 13.96c.25.42.22.97-.07 1.36-.29.39-.73.6-1.2.6H15c-.2 0-.4-.02-.6-.05-.83-.16-1.63-.48-2.35-.9C11.37 14.5 10.1 13.26 10.1 13.26c-1.38-1.42-2.1-3.04-2.14-4.14-.04-.8.15-1.5.6-2.02.45-.52 1.1-.82 1.8-.82h.35c.2 0 .4.04.58.1l.03.02c.45.18.8.5.96.95.16.45.1.98-.14 1.38l-.6 1.02c-.17.3-.44.5-.78.5-.18 0-.36-.05-.52-.15l-.2-.12c-.18-.1-.38-.14-.58-.14-.48 0-.93.2-1.28.55-.35.35-.55.8-.55 1.28s.2 1.05.55 1.4c.35.35.8.55 1.28.55.2 0 .4-.04.58-.12l.2-.1c.34-.18.72-.18 1.06 0l.6 1.03zM12 2a10 10 0 0 0-9.16 14.65l-1.6 4.84a.5.5 0 0 0 .63.63l4.84-1.6A10 10 0 1 0 12 2Z"/>
    </svg>
);


export default function VendorShopPage() {
  const params = useParams();
  const router = useRouter();
  const vendorId = params.vendorId as string;
  
  const [allVendors] = useLocalStorage<Vendor[]>(VENDORS_STORAGE_KEY, []);
  const [allProducts] = useLocalStorage<Product[]>(PRODUCTS_STORAGE_KEY, []);

  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [vendorProducts, setVendorProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isMounted, setIsMounted] = useState(false);
  const { toast } = useToast();
  const { addToCart } = useCart();
  
  const { currentUser } = useAuth();
  const [isGenerating, setIsGenerating] = useState(false);
  
  const isOwner = isMounted && currentUser?.myVendorId === vendorId;

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (vendorId && isMounted) {
      const foundVendor = allVendors.find(v => v.id === vendorId);
      setVendor(foundVendor || null);

      const foundProducts = allProducts.filter(p => p.vendorId === vendorId);
      setVendorProducts(foundProducts);
      
      setIsLoading(false);
    }
  }, [vendorId, isMounted, allVendors, allProducts]);

  const categorizedProducts = useMemo(() => {
    if (!vendorProducts) return [];

    const categories: { [key: string]: Product[] } = {};

    vendorProducts.forEach(product => {
        const categoryArray = (product.category || 'Uncategorized').split(',').map(c => c.trim());
        categoryArray.forEach(categoryName => {
            if (!categories[categoryName]) {
                categories[categoryName] = [];
            }
            if (!categories[categoryName].find(p => p.id === product.id)) {
                 categories[categoryName].push(product);
            }
        });
    });

    return Object.entries(categories).map(([title, products]) => ({
        title,
        products,
    }));
  }, [vendorProducts]);
  
  const sliderSettings = useMemo(() => ({
    dots: false,
    infinite: false,
    speed: 500,
    slidesToShow: 5.5,
    slidesToScroll: 2,
    arrows: true,
    responsive: [
        { breakpoint: 1280, settings: { slidesToShow: 4.5, slidesToScroll: 2 } },
        { breakpoint: 1024, settings: { slidesToShow: 3.5, slidesToScroll: 1 } },
        { breakpoint: 768, settings: { slidesToShow: 2.5, slidesToScroll: 1 } },
        { breakpoint: 640, settings: { slidesToShow: 2.2, slidesToScroll: 1 } },
    ]
  }), []);

  const handleShareShopLink = useCallback(async () => {
    if (!vendor) return;
    const urlToShare = window.location.href;
    const shareData = {
      title: vendor.businessName,
      text: `Check out ${vendor.businessName} on DukaanGo!`,
      url: urlToShare,
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(urlToShare);
        toast({ title: 'Link Copied!', description: 'Shop link copied to clipboard.' });
      }
    } catch (err) {
      console.error("Sharing failed:", err);
      if ((err as Error).name !== 'AbortError') {
        toast({ title: 'Error', description: 'Could not share the link.', variant: 'destructive' });
      }
    }
  }, [vendor, toast]);

  const handleGenerateCard = useCallback(async () => {
    if (!vendor || !vendor.businessName || !vendor.logoUrl) {
        toast({
            title: "Profile Incomplete",
            description: "Please ensure your shop has a business name and logo before generating a card.",
            variant: "destructive",
        });
        return;
    }
    setIsGenerating(true);
    try {
        const instagramHandle = vendor.instagramLink ? `@${vendor.instagramLink.split('/').filter(Boolean).pop()}` : undefined;
        const result = await generateShareImage({
            businessName: vendor.businessName,
            tagline: vendor.tagline,
            logoDataUri: vendor.logoUrl,
            shopUrl: window.location.href,
            address: vendor.address,
            phone: vendor.phone,
            instagramHandle: instagramHandle,
            youtubeHandle: vendor.youtubeLink,
        });

        const imageToShare = result.imageDataUri;
        const response = await fetch(imageToShare);
        const blob = await response.blob();
        const file = new File([blob], `${vendor.businessName}-card.png`, { type: blob.type });

        if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
                title: vendor.businessName,
                text: `Check out ${vendor.businessName} on DukaanGo!`,
                files: [file],
                url: window.location.href,
            });
        } else {
           await handleShareShopLink();
           toast({ title: "Card Generated", description: "Sharing card images isn't supported on this browser, but the link has been shared/copied." });
        }
    } catch (error) {
        console.error('Error generating/sharing shop card:', error);
        if ((error as Error).name !== 'AbortError') {
             toast({
                title: "Generation Failed",
                description: "Could not generate or share the card. Please try again.",
                variant: "destructive"
            });
        }
    } finally {
        setIsGenerating(false);
    }
  }, [vendor, toast, handleShareShopLink]);


  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="animate-pulse space-y-6">
          <div className="h-64 w-full bg-muted rounded-lg"></div>
          <div className="h-8 w-1/3 bg-muted rounded"></div>
          <div className="flex space-x-4">
             {[...Array(4)].map((_, i) => <div key={i} className="h-48 w-40 bg-muted rounded-lg"></div>)}
          </div>
        </div>
      </div>
    );
  }

  if (!vendor || vendor.status !== 'Active') { 
    notFound();
    return null; 
  }
  
  const displayVendor = vendor;

  const SimplifiedProductCard = ({ product }: { product: Product }) => {
    const discountedPrice = product.discountPercent ? product.price * (1 - product.discountPercent / 100) : product.price;

    return (
      <div className="p-2 h-full">
        <Card className="h-full overflow-hidden shadow-sm hover:shadow-lg transition-shadow border rounded-lg flex flex-col">
          <Link href={`/products/${product.id}`} className="block">
            <div className="relative aspect-square w-full">
              <Image
                src={product.photoUrls?.[0] || 'https://placehold.co/200x200.png'}
                alt={product.name}
                fill
                style={{ objectFit: 'contain' }}
                className="rounded-t-lg"
                data-ai-hint={product.name.split(" ").slice(0,2).join(" ").toLowerCase()}
              />
              {product.discountPercent && (
                <Badge variant="destructive" className="absolute top-2 left-2">
                  {product.discountPercent}% OFF
                </Badge>
              )}
            </div>
          </Link>
          <CardContent className="p-2 text-center flex-grow flex flex-col justify-between">
             <div>
                <Link href={`/products/${product.id}`} className="hover:text-primary">
                  <h3 className="text-sm font-semibold h-10 line-clamp-2">{product.name}</h3>
                </Link>
                 {product.rating && (
                    <div className="flex items-center justify-center gap-1 text-xs text-amber-600 mt-1">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                        <span className="font-semibold pt-px">{product.rating.toFixed(1)}</span>
                        <span className="text-muted-foreground">({product.reviewCount || 0})</span>
                    </div>
                )}
                <div className="mt-1">
                  <span className="text-md font-bold text-green-700">₹{discountedPrice.toFixed(0)}</span>
                  {product.discountPercent && (
                    <span className="line-through text-gray-400 text-xs ml-2">₹{product.price.toFixed(0)}</span>
                  )}
                </div>
             </div>
            <Button size="sm" className="w-full mt-2" onClick={() => addToCart(product)}>
                Add
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  };

  return (
    <div className="bg-background min-h-screen">
      <div className="p-1 md:p-4 space-y-8">
        <div className="relative bg-black rounded-lg shadow-md overflow-hidden">
            <Image
                src={displayVendor.shopPhotoUrl || "https://placehold.co/1464x600.png"}
                alt={`${displayVendor.businessName} Banner`}
                width={1464}
                height={600}
                className="w-full h-48 md:h-64 object-cover opacity-90"
                data-ai-hint="shop storefront banner"
            />
            {displayVendor.logoUrl && (
                 <Image
                    src={displayVendor.logoUrl}
                    alt={`${displayVendor.businessName} Logo`}
                    width={80}
                    height={80}
                    className="absolute top-2 left-2 w-14 h-14 md:w-20 md:h-20 bg-white p-1 rounded-full border-2 border-primary shadow-lg"
                    data-ai-hint="business logo"
                />
            )}
            <div className="absolute bottom-4 left-4 text-white">
                <h1 className="text-2xl md:text-3xl font-bold [text-shadow:_2px_2px_4px_rgb(0_0_0_/_70%)]">{displayVendor.businessName}</h1>
                {displayVendor.tagline && <p className="text-sm md:text-md italic [text-shadow:_1px_1px_2px_rgb(0_0_0_/_70%)]">{displayVendor.tagline}</p>}
            </div>
        </div>
        
        {isOwner && (
            <Card>
                <CardHeader>
                    <CardTitle>My Vendor Tools</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-4">
                    <Button onClick={handleGenerateCard} disabled={isGenerating} className="font-bold">
                        {isGenerating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ImageIcon className="mr-2 h-4 w-4" />}
                        {isGenerating ? 'Generating...' : 'Generate & Share Card'}
                    </Button>
                    <Button onClick={handleShareShopLink} variant="outline">
                        <Share2 className="mr-2 h-4 w-4" /> Share Shop Link
                    </Button>
                </CardContent>
            </Card>
        )}

        <Card>
            <CardContent className="p-4 space-y-3">
                 {displayVendor.businessDescription && (
                    <p className="text-sm text-muted-foreground">{displayVendor.businessDescription}</p>
                 )}
                 {displayVendor.address && (
                    <div className="flex items-start text-sm">
                        <MapPin className="h-4 w-4 mr-2 text-primary flex-shrink-0 mt-0.5" />
                        <span>{displayVendor.address}</span>
                    </div>
                 )}
                 <div className="flex flex-wrap gap-4 items-center">
                    {displayVendor.phone && (
                        <a href={`tel:${displayVendor.phone}`}>
                            <Button variant="outline" size="sm"><Phone className="h-4 w-4 mr-2"/> Call Now</Button>
                        </a>
                    )}
                     {displayVendor.whatsappNumber && (
                        <a href={`https://wa.me/${displayVendor.whatsappNumber.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer">
                           <Button variant="outline" size="sm" className="text-green-600 border-green-500 hover:bg-green-50"><WhatsAppIcon /> <span className="ml-2">WhatsApp</span></Button>
                        </a>
                     )}
                     {displayVendor.facebookLink && (
                        <a href={displayVendor.facebookLink} target="_blank" rel="noopener noreferrer">
                            <Button variant="ghost" size="icon"><Facebook className="h-5 w-5 text-blue-600"/></Button>
                        </a>
                     )}
                     {displayVendor.instagramLink && (
                        <a href={displayVendor.instagramLink} target="_blank" rel="noopener noreferrer">
                            <Button variant="ghost" size="icon"><Instagram className="h-5 w-5 text-pink-600"/></Button>
                        </a>
                     )}
                     {displayVendor.youtubeLink && (
                        <a href={displayVendor.youtubeLink} target="_blank" rel="noopener noreferrer">
                            <Button variant="ghost" size="icon"><Youtube className="h-5 w-5 text-red-600"/></Button>
                        </a>
                     )}
                 </div>
            </CardContent>
        </Card>
        
        <div className="space-y-8">
           {categorizedProducts.length > 0 ? categorizedProducts.map((section, idx) => (
              <div key={idx}>
                <h2 className="text-xl font-semibold mb-2 text-gray-800">{section.title}</h2>
                <Slider {...sliderSettings}>
                  {section.products.map((product) => (
                    <SimplifiedProductCard key={product.id} product={product} />
                  ))}
                </Slider>
              </div>
            )) : (
                <p className="text-center text-muted-foreground py-8">This shop has no products yet.</p>
            )}
        </div>
      </div>
    </div>
  );
}
