
'use client';

import type { ProfileData } from '@/lib/types';
import { useState, ChangeEvent, useEffect, useRef } from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { UploadCloud, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { storage } from '@/lib/firebase';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { useAuth } from '@/hooks/useAuth';

interface ShopPhotoUploadProps {
  profile: ProfileData;
  onPhotoUpdate: (photoUrl: string) => void;
}

export function ShopPhotoUpload({ profile, onPhotoUpdate }: ShopPhotoUploadProps) {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isClient, setIsClient] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setIsClient(true);
    setPreviewUrl(profile.shopPhotoUrl || null);
  }, [profile.shopPhotoUrl]);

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
        description: "Please select an image smaller than 5MB.",
      });
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }
    
    setIsUploading(true);
    try {
        const storageRef = ref(storage, `vendors/${currentUser.id}/banner/${file.name}_${Date.now()}`);
        const snapshot = await uploadBytes(storageRef, file);
        const downloadURL = await getDownloadURL(snapshot.ref);
        
        setPreviewUrl(downloadURL);
        onPhotoUpdate(downloadURL);

        toast({
          title: 'Shop Photo Updated!',
          description: 'Your new shop photo has been saved.',
        });
    } catch (error) {
        console.error("Error uploading shop photo: ", error);
        toast({
            title: "Upload Failed",
            description: "There was an error uploading your shop photo. Please try again.",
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
        <CardTitle>Shop Photo (Banner)</CardTitle>
        <CardDescription>Upload a banner photo for your shop. (Max 5MB)</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 flex flex-col items-center">
        <div className="relative aspect-video w-full max-w-md overflow-hidden rounded-md border bg-muted flex items-center justify-center cursor-pointer" onClick={triggerFileSelect}>
          {isUploading ? (
            <Loader2 className="h-16 w-16 animate-spin text-primary" />
          ) : isClient && previewUrl ? (
            <Image
                key={previewUrl}
                src={previewUrl} 
                alt="Shop preview" 
                layout="fill" 
                objectFit="cover" 
                data-ai-hint={(profile.businessCategory || "storefront shop").split(" ").slice(0,2).join(" ").toLowerCase()} />
          ) : (
            <div className="flex flex-col items-center justify-center text-muted-foreground" data-ai-hint="upload placeholder">
              <UploadCloud className="h-16 w-16" />
              <span className="text-xs mt-2">Click to upload</span>
            </div>
          )}
        </div>
        
        <Input 
          ref={fileInputRef}
          id="photo-upload-input" 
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
             <><UploadCloud className="mr-2 h-4 w-4" /> Change Shop Photo</>
          )}
        </Button>
      </CardContent>
    </Card>
  );
}
