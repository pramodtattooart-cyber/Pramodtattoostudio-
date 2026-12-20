
'use client';

import { useState, useEffect, useCallback } from 'react';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import type { ProfileData } from '@/lib/types';
import { QRCodeSVG } from 'qrcode.react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { AlertTriangle, QrCode as QrCodeIcon, Share2, Phone, Mail } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import Image from 'next/image';
import { Card } from '@/components/ui/card';

const WhatsAppIcon = () => (
   <svg
      role="img"
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
      className="h-5 w-5"
      fill="currentColor"
    >
      <title>WhatsApp</title>
      <path d="M16.75 13.96c.25.42.22.97-.07 1.36-.29.39-.73.6-1.2.6H15c-.2 0-.4-.02-.6-.05-.83-.16-1.63-.48-2.35-.9C11.37 14.5 10.1 13.26 10.1 13.26c-1.38-1.42-2.1-3.04-2.14-4.14-.04-.8.15-1.5.6-2.02.45-.52 1.1-.82 1.8-.82h.35c.2 0 .4.04.58.1l.03.02c.45.18.8.5.96.95.16.45.1.98-.14 1.38l-.6 1.02c-.17.3-.44.5-.78.5-.18 0-.36-.05-.52-.15l-.2-.12c-.18-.1-.38-.14-.58-.14-.48 0-.93.2-1.28.55-.35.35-.55.8-.55 1.28s.2 1.05.55 1.4c.35.35.8.55 1.28.55.2 0 .4-.04.58-.12l.2-.1c.34-.18.72-.18 1.06 0l.6 1.03zM12 2a10 10 0 0 0-9.16 14.65l-1.6 4.84a.5.5 0 0 0 .63.63l4.84-1.6A10 10 0 1 0 12 2Z"/>
    </svg>
);


export default function QrCardPage() {
  const [profileData] = useLocalStorage<ProfileData>('dukaango-profile', {});
  const [isClient, setIsClient] = useState(false);
  const { toast } = useToast();
  
  const [logoSrc, setLogoSrc] = useState<string | undefined>(undefined);
  const [shopUrl, setShopUrl] = useState('');

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (isClient) {
      if (profileData.logoUrl) {
        setLogoSrc(profileData.logoUrl);
      } else if (profileData.shopPhotoUrl) {
        setLogoSrc(profileData.shopPhotoUrl);
      } else {
        setLogoSrc("https://placehold.co/100x100.png");
      }
      if(profileData.myVendorId) {
        setShopUrl(window.location.origin + `/shop/${profileData.myVendorId}`);
      }
    }
  }, [isClient, profileData]);
  
  const copyToClipboard = useCallback(async (text: string, successMessage: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: 'Copied!', description: successMessage });
    } catch (err) {
      console.error('QR card clipboard copy error:', err);
      toast({ title: 'Error', description: 'Could not copy link to clipboard.', variant: 'destructive' });
    }
  }, [toast]);
  
  const handleShareShopLink = useCallback(async () => {
    if (!profileData.myVendorId) return;
    
    const urlToShare = `${window.location.origin}/shop/${profileData.myVendorId}`;

    const shareData = {
      title: profileData.businessName || 'My DukaanGo Shop',
      text: `Check out ${profileData.businessName || 'my shop'} on DukaanGo!\n${urlToShare}`,
      url: urlToShare,
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
      } catch (err) {
        console.error('QR card share error:', err);
        if ((err as Error).name !== 'AbortError') {
          copyToClipboard(urlToShare, 'Shop link copied to clipboard as sharing was not completed.');
        }
      }
    } else {
      copyToClipboard(urlToShare, 'Shop link copied! Web Share API not available.');
    }
  }, [profileData, copyToClipboard, toast]);

  if (!isClient) {
    return (
      <div className="space-y-8 p-4 md:p-6">
        <h1 className="font-headline text-3xl font-semibold text-primary">Your QR Business Card</h1>
        <div className="max-w-md mx-auto mt-10 p-6 bg-card shadow-2xl rounded-2xl border border-border flex items-center justify-center h-96 animate-pulse">
            <QrCodeIcon className="h-16 w-16 text-muted-foreground" />
        </div>
      </div>
    );
  }

  if (!profileData.myVendorId || !profileData.businessName) {
    return (
      <div className="space-y-8 p-4 md:p-6">
        <h1 className="font-headline text-3xl font-semibold text-primary">Your QR Business Card</h1>
        <div className="max-w-md mx-auto mt-10 p-6 bg-amber-50 rounded-2xl border border-amber-500 flex flex-col items-center gap-4 text-center">
            <AlertTriangle className="h-12 w-12 text-amber-700" />
            <h2 className="text-xl font-bold text-amber-800">Profile Not Complete</h2>
            <p className="text-amber-700">
              Please complete your business profile in Settings to generate your QR Business Card.
              Ensure at least your Business Name is set.
            </p>
            <Button asChild variant="default" className="bg-amber-600 hover:bg-amber-700 text-white mt-2">
              <Link href="/settings">Go to Business Settings</Link>
            </Button>
        </div>
      </div>
    );
  }
  
  const whatsappLink = profileData.whatsappNumber ? `https://wa.me/${profileData.whatsappNumber.replace(/\D/g, '')}` : '#';
  const callLink = profileData.phone ? `tel:${profileData.phone}` : '#';

  return (
     <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <h1 className="font-headline text-3xl font-semibold text-primary">Your Digital Business Card</h1>
            <div className="flex gap-2">
                <Button onClick={handleShareShopLink} variant="outline"><Share2 className="mr-2 h-4 w-4" /> Share Link</Button>
            </div>
        </div>

        {/* Redesigned Digital Card */}
        <div className="max-w-md mx-auto bg-gradient-to-br from-gray-900 to-black shadow-2xl rounded-3xl border border-gray-700 p-8 flex flex-col items-center text-center gap-6 text-white overflow-hidden relative">
            <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_top_right,_rgba(128,128,128,0.15),_transparent_40%)]"></div>

            <Image
                src={logoSrc || "https://placehold.co/150x150.png"}
                data-ai-hint="business logo"
                width={128}
                height={128}
                alt="Logo"
                className="w-32 h-32 rounded-full border-4 border-white/80 object-cover shadow-lg bg-gray-800 z-10"
                onError={() => setLogoSrc('https://placehold.co/150x150.png')}
            />

            <div className="z-10">
                <h1 className="text-4xl font-bold font-headline text-white">{profileData.businessName}</h1>
                {profileData.tagline && (
                    <p className="mt-1 text-lg text-gray-300 italic">&quot;{profileData.tagline}&quot;</p>
                )}
            </div>

            {shopUrl && (
                <div className="flex flex-col items-center text-center mt-2 z-10">
                     <div className="bg-white p-3 border-4 border-gray-300 rounded-xl shadow-inner">
                        <QRCodeSVG value={shopUrl} size={160} level="M" includeMargin={true} />
                    </div>
                     <p className="text-sm text-gray-400 mt-4 tracking-wider">SCAN TO VISIT SHOP</p>
                </div>
            )}
            
            <div className="w-full border-t border-gray-700 my-2 z-10"></div>

            <div className="flex flex-col gap-3 w-full z-10">
                {profileData.phone && (
                     <a href={callLink} className="inline-flex items-center justify-center w-full bg-white/10 text-white px-4 py-3 rounded-lg hover:bg-white/20 text-md font-semibold transition-colors">
                        <Phone className="mr-3 h-5 w-5"/> Call Now
                    </a>
                )}
                 {profileData.whatsappNumber && (
                    <a href={whatsappLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center w-full bg-green-500 text-white px-4 py-3 rounded-lg hover:bg-green-600 text-md font-semibold transition-colors">
                        <WhatsAppIcon /> <span className="ml-3">Message on WhatsApp</span>
                    </a>
                )}
            </div>
        </div>
    </div>
  );
}

    