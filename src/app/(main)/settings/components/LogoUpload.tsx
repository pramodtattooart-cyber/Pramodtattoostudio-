
'use client';

import type { ProfileData } from '@/lib/types';
import { useState, ChangeEvent, useEffect, useRef } from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { UploadCloud, Image as ImageIcon, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { storage } from '@/lib/firebase';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { useAuth } from '@/hooks/useAuth';

interface LogoUploadProps {
  profile: ProfileData;
  onLogoUpdate: (logoUrl: string) => void;
}

export function LogoUpload({ profile, onLogoUpdate }: LogoUploadProps) {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isClient, setIsClient] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setIsClient(true);
    setPreviewUrl(profile.logoUrl || null);
  }, [profile.logoUrl]);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!currentUser) {
        toast({ title: "Authentication Error", description: "You must be logged in to upload images.", variant: "destructive" });
        return;
    }

    if (file.size > 5 * 1024 * 1024) { // 5MB limit
      toast({
        variant: "destructive",
        title: "Image too large",
        description: "Please select an image smaller than 5MB for the logo.",
      });
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }
    
    setIsUploading(true);
    try {
        const storageRef = ref(storage, `vendors/${currentUser.id}/logo/${file.name}_${Date.now()}`);
        const snapshot = await uploadBytes(storageRef, file);
        const downloadURL = await getDownloadURL(snapshot.ref);
        
        setPreviewUrl(downloadURL);
        onLogoUpdate(downloadURL);

        toast({
          title: 'Logo Updated!',
          description: 'Your new business logo has been saved.',
        });
    } catch (error) {
        console.error("Error uploading logo: ", error);
        toast({
            title: "Upload Failed",
            description: "There was an error uploading your logo. Please try again.",
            variant: "destructive"
        });
    } finally {
        setIsUploading(false);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
    }
  };

  const triggerFileSelect = () => {
    fileInputRef.current?.click();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Business Logo</CardTitle>
        <CardDescription>Upload a square logo for your business. (Max 5MB)</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 flex flex-col items-center">
        <div className="relative h-40 w-40 rounded-full overflow-hidden border-2 border-primary/50 shadow-md bg-muted flex items-center justify-center cursor-pointer" onClick={triggerFileSelect}>
          {isUploading ? (
            <Loader2 className="h-16 w-16 animate-spin text-primary" />
          ) : isClient && previewUrl ? (
            <Image
                key={previewUrl}
                src={previewUrl} 
                alt="Logo preview" 
                layout="fill" 
                objectFit="cover" 
                data-ai-hint={(profile.businessName || "business logo").split(" ").slice(0,2).join(" ").toLowerCase()} />
          ) : (
            <div className="flex flex-col items-center justify-center text-muted-foreground" data-ai-hint="upload placeholder">
              <ImageIcon className="h-16 w-16" />
              <span className="text-xs mt-2">Click to upload</span>
            </div>
          )}
        </div>
        
        <Input 
          ref={fileInputRef}
          id="logo-upload-input" 
          type="file" 
          accept="image/*" 
          onChange={handleFileChange} 
          className="hidden"
          disabled={isUploading}
        />

        <Button onClick={triggerFileSelect} variant="outline" disabled={isUploading}>
          {isUploading ? (
             <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Uploading...</>
          ) : (
             <><UploadCloud className="mr-2 h-4 w-4" /> Change Logo</>
          )}
        </Button>
      </CardContent>
    </Card>
  );
}
