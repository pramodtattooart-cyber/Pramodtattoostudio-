
'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { useEffect, useState } from 'react';
import { Smartphone, Loader2, Download, AlertTriangle } from 'lucide-react';
import Link from 'next/link';

const generateApkSchema = z.object({
  businessName: z.string().min(1, { message: 'Business name is required.' }),
  logoUrl: z.string().url({ message: 'A valid logo URL is required.' }),
  shopUrl: z.string().url({ message: 'A valid shop URL is required.' }),
  themeColor: z.string().regex(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/, { message: 'Invalid hex color.' }).optional().default('#29ABE2'),
});

type GenerateApkFormValues = z.infer<typeof generateApkSchema>;

export default function GenerateApkPage() {
  const { currentUser } = useAuth();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isClient, setIsClient] = useState(false);
  const [responseMessage, setResponseMessage] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);

  useEffect(() => {
    setIsClient(true);
  }, []);

  const form = useForm<GenerateApkFormValues>({
    resolver: zodResolver(generateApkSchema),
    defaultValues: {
      businessName: '',
      logoUrl: '',
      shopUrl: '',
      themeColor: '#29ABE2',
    },
  });

  useEffect(() => {
    if (currentUser && typeof window !== 'undefined' && currentUser.myVendorId) {
      form.reset({
        businessName: currentUser.businessName || '',
        logoUrl: currentUser.logoUrl || '',
        shopUrl: `${window.location.origin}/shop/${currentUser.myVendorId}`,
        themeColor: '#29ABE2',
      });
    }
  }, [currentUser, form]);

  const onSubmit = async (data: GenerateApkFormValues) => {
    setIsSubmitting(true);
    setResponseMessage(null);
    setDownloadUrl(null);

    try {
      const response = await fetch('/api/v1/generate-apk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
      });

      const result = await response.json();

      if (response.ok) {
        toast({
          title: 'Process Started!',
          description: result.message,
        });
        setResponseMessage(`Success! Your APK generation process has started. You will be notified upon completion.`);
        setDownloadUrl(result.downloadUrl);
      } else {
        toast({
          title: 'Error',
          description: result.message || 'An unexpected error occurred.',
          variant: 'destructive',
        });
        setResponseMessage(result.message || 'An unexpected error occurred.');
      }
    } catch (error) {
      console.error('APK generation request error:', error);
      toast({
        title: 'Network Error',
        description: 'Could not connect to the server. Please try again.',
        variant: 'destructive',
      });
      setResponseMessage('Could not connect to the server. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };
  
  if (!isClient) {
    return <div className="p-4">Loading...</div>;
  }
  
  if (!currentUser?.myVendorId) {
     return (
        <Card className="border-amber-500 bg-amber-50">
          <CardHeader>
            <CardTitle className="flex items-center text-amber-700">
              <AlertTriangle className="mr-2 h-6 w-6" />
              Action Required: Set Up Your Shop
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-amber-700">
              To use this feature, you first need to save your business profile in Settings.
            </p>
            <Button asChild variant="default" className="bg-amber-600 hover:bg-amber-700 text-white">
              <Link href="/settings">Go to Business Settings</Link>
            </Button>
          </CardContent>
        </Card>
    );
  }

  return (
    <Card className="max-w-2xl mx-auto">
      <CardHeader>
        <CardTitle className="flex items-center">
          <Smartphone className="mr-2 h-6 w-6 text-primary" />
          Generate Android App (APK)
        </CardTitle>
        <CardDescription>
          Create a dedicated Android app for your shop. This feature simulates the APK generation process.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <FormField
              control={form.control}
              name="businessName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>App Name (Business Name)</FormLabel>
                  <FormControl>
                    <Input placeholder="Your Shop's Name" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="logoUrl"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>App Icon (Logo URL)</FormLabel>
                  <FormControl>
                    <Input placeholder="https://example.com/logo.png" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
             <FormField
              control={form.control}
              name="shopUrl"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Shop URL (Initial Page)</FormLabel>
                  <FormControl>
                    <Input placeholder="https://yourapp.com/shop/your-id" {...field} readOnly />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="themeColor"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>App Theme Color</FormLabel>
                  <FormControl>
                    <div className="flex items-center gap-2">
                      <Input type="color" {...field} className="w-12 h-10 p-1" />
                      <Input placeholder="#29ABE2" {...field} />
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Starting Process...</>
              ) : (
                <>Generate APK</>
              )}
            </Button>
          </form>
        </Form>
        
        {responseMessage && (
            <div className="mt-6 p-4 bg-secondary rounded-lg text-sm text-secondary-foreground space-y-4">
                <div>
                    <p className="font-semibold">Process Status:</p>
                    <p>{responseMessage}</p>
                </div>
                {downloadUrl && (
                    <Button asChild className="w-full bg-green-600 hover:bg-green-700">
                        <a href={downloadUrl} target="_blank" rel="noopener noreferrer">
                            <Download className="mr-2 h-4 w-4" />
                            Download Your APK (Simulated)
                        </a>
                    </Button>
                )}
            </div>
        )}
      </CardContent>
    </Card>
  );
}
