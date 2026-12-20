
'use client';

import { useState, useEffect, type FormEvent } from 'react';
import type { ProfileData } from '@/lib/types';
import { ProfileForm } from './components/ProfileForm';
import { ShopPhotoUpload } from './components/ShopPhotoUpload';
import { LogoUpload } from './components/LogoUpload';
import { TaglineGenerator } from './components/TaglineGenerator';
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { QrCode as QrCodeIcon, Package, BarChart3, Receipt, ScrollText, HelpCircle, Lock, Smartphone } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { useVendorAuth } from '@/hooks/useVendorAuth';
import { useRouter } from 'next/navigation';

const SETTINGS_UNLOCKED_KEY = 'dukaango-settings-unlocked';

export default function SettingsPage() {
  const { currentUser, updateCurrentUser, loading: authLoading } = useVendorAuth();
  const { toast } = useToast();
  const router = useRouter();

  const [isUnlocked, setIsUnlocked] = useState(false);
  const [passwordAttempt, setPasswordAttempt] = useState('');
  
  useEffect(() => {
    if (typeof window === 'undefined' || authLoading) return;

    if (currentUser) {
      const sessionIsUnlocked = sessionStorage.getItem(SETTINGS_UNLOCKED_KEY) === 'true';
      if (!currentUser.password || sessionIsUnlocked) {
        setIsUnlocked(true);
      } else {
        setIsUnlocked(false);
      }
    } else {
      router.push('/login');
    }
  }, [currentUser, authLoading, router]);


  const handleProfileFormSave = (data: ProfileData) => {
    if (!currentUser) return;
    updateCurrentUser(data, false);
    toast({ title: 'Profile Saved' });
  };
  
  const handleTaglineUpdate = (tagline: string) => {
    if (!currentUser) return;
    updateCurrentUser({ tagline }, true);
  };
  
  const handleShopPhotoUpdate = (photoUrl: string) => {
    if (!currentUser) return;
    updateCurrentUser({ shopPhotoUrl: photoUrl }, true);
  };

  const handleLogoUpdate = (logoUrl: string) => {
     if (!currentUser) return;
     updateCurrentUser({ logoUrl }, true);
  };

  const handlePasswordSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (passwordAttempt === currentUser?.password) {
        setIsUnlocked(true);
        sessionStorage.setItem(SETTINGS_UNLOCKED_KEY, 'true');
        toast({ title: 'Success!', description: 'Settings unlocked.' });
    } else {
        toast({ title: 'Incorrect Password', variant: 'destructive' });
        setPasswordAttempt('');
    }
  };

  const handleForgotPassword = () => {
    if (!currentUser) return;
    const { password, ...rest } = currentUser as any;
    const updatedUser = { ...rest, password: undefined };
    updateCurrentUser(updatedUser, false); 
    setIsUnlocked(true); 
    sessionStorage.setItem(SETTINGS_UNLOCKED_KEY, 'true');
  };

  if (authLoading || !currentUser) {
    return <div className="space-y-8 animate-pulse"><div className="h-10 w-1/2 bg-muted rounded-md"></div><div className="h-96 w-full bg-muted rounded-md"></div></div>;
  }
  
  if (!isUnlocked) {
     return (
        <div className="flex items-center justify-center min-h-[60vh]">
            <Card className="w-full max-w-md shadow-lg">
                <CardHeader className="text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 mb-4">
                        <Lock className="h-6 w-6 text-primary"/>
                    </div>
                    <CardTitle>Settings Locked</CardTitle>
                    <CardDescription>Please enter your password to view or edit your business settings.</CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handlePasswordSubmit} className="space-y-4">
                        <Input 
                            type="password" 
                            placeholder="Enter password" 
                            value={passwordAttempt} 
                            onChange={(e) => setPasswordAttempt(e.target.value)} 
                            required 
                        />
                        <Button type="submit" className="w-full">Unlock</Button>
                    </form>
                </CardContent>
                <CardFooter>
                    <AlertDialog>
                        <AlertDialogTrigger asChild>
                            <Button variant="link" className="text-xs text-muted-foreground mx-auto">Forgot Password?</Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                <AlertDialogDescription>
                                    This will remove your current password.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={handleForgotPassword} className="bg-destructive">Continue</AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                </CardFooter>
            </Card>
        </div>
     )
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-headline text-3xl font-semibold text-primary">Partner Settings</h1>
        <p className="text-muted-foreground">Manage your agency profile and assets.</p>
      </div>
      
      <Separator />

      <section aria-labelledby="profile-details-heading">
        <h2 id="profile-details-heading" className="font-headline text-2xl font-medium mb-4">Profile Details</h2>
        <ProfileForm profile={currentUser as unknown as ProfileData} onProfileUpdate={handleProfileFormSave} />
      </section>
      
      <Separator />
      
      <section aria-labelledby="business-images-heading">
        <h2 id="business-images-heading" className="font-headline text-2xl font-medium mb-4">Business Images</h2>
         <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <ShopPhotoUpload profile={currentUser as unknown as ProfileData} onPhotoUpdate={handleShopPhotoUpdate} />
          <LogoUpload profile={currentUser as unknown as ProfileData} onPhotoUpdate={handleLogoUpdate} />
        </div>
      </section>

      <Separator />

      <section aria-labelledby="tagline-generator-heading">
        <h2 id="tagline-generator-heading" className="font-headline text-2xl font-medium mb-4">Tagline Generator</h2>
        <TaglineGenerator profile={currentUser as unknown as ProfileData} onTaglineUpdate={handleTaglineUpdate} />
      </section>
    </div>
  );
}
