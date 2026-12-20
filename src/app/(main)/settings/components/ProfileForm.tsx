
'use client';

import type { ProfileData } from '@/lib/types';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import { Save, Link as LinkIcon, MessageSquare as WhatsAppIcon, MapPin, KeyRound } from 'lucide-react';
import { useEffect, useCallback, useMemo } from 'react';
import { debounce } from 'lodash';
import { useAuth } from '@/hooks/useAuth';
import { auth } from '@/lib/firebase';

const profileSchema = z.object({
  businessName: z.string().min(1, 'Business name is required').max(100),
  ownerName: z.string().min(1, 'Your name is required').max(100),
  phone: z.string().regex(/^\+?[0-9\s-]{10,15}$/, 'Invalid phone number').optional().or(z.literal('')),
  address: z.string().max(200).optional().or(z.literal('')),
  upiId: z.string().max(50).optional().or(z.literal('')),
  businessDescription: z.string().max(500, "Description too long").optional().or(z.literal('')),
  businessCategory: z.string().max(100, "Category too long").optional().or(z.literal('')),
  whatsappNumber: z.string().regex(/^\+?[0-9\s-]{7,15}$/, 'Invalid WhatsApp number (include country code if applicable, e.g., +91XXXXXXXXXX or XXXXXXXXXX)').optional().or(z.literal('')),
  facebookLink: z.string().url('Invalid Facebook URL').optional().or(z.literal('')),
  instagramLink: z.string().url('Invalid Instagram URL').optional().or(z.literal('')),
  youtubeLink: z.string().url('Invalid YouTube URL').optional().or(z.literal('')),
  googleMapsEmbedUrl: z.string().url('Please enter a valid Google Maps Embed URL').optional().or(z.literal('')),
  password: z.string().min(6, { message: "Password must be at least 6 characters." }).optional().or(z.literal('')),
  confirmPassword: z.string().optional().or(z.literal('')),
}).refine((data) => {
    if (!data.password && !data.confirmPassword) return true;
    return data.password === data.confirmPassword;
  }, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
});


type ProfileFormValues = z.infer<typeof profileSchema>;

interface ProfileFormProps {
  profile: ProfileData;
  onProfileUpdate: (data: ProfileData) => void;
}

export function ProfileForm({ profile, onProfileUpdate }: ProfileFormProps) {
  const { toast } = useToast();
  const { updateCurrentUser } = useAuth();

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { ...profile, password: '', confirmPassword: '' },
    mode: 'onBlur', // Save on blur to avoid excessive updates
  });
  
  const { control, formState: { dirtyFields } } = form;

  // This debounced function will be called to save data
  const debouncedUpdate = useMemo(
    () =>
      debounce((data: Partial<ProfileData>) => {
        updateCurrentUser(data, false); // No toast on every small change
      }, 700), // 700ms debounce delay
    [updateCurrentUser]
  );
  
  useEffect(() => {
    const subscription = form.watch((value, { name, type }) => {
      if (type === 'change' && name && dirtyFields[name as keyof typeof dirtyFields] && name !== 'password' && name !== 'confirmPassword') {
        debouncedUpdate({ [name]: value[name as keyof typeof value] });
      }
    });
    return () => subscription.unsubscribe();
  }, [form, debouncedUpdate, dirtyFields]);
  

  useEffect(() => {
    form.reset({
      ...profile,
      password: '',
      confirmPassword: '',
    });
  }, [profile, form]);


  const onSubmit = (formData: ProfileFormValues) => {
    const { confirmPassword, ...profileDataFromForm } = formData;
    
    // updateCurrentUser handles password separately if it exists
    updateCurrentUser(profileDataFromForm, true); // Final save, show toast
    
    // Clear password fields in the form after submission for security
    form.reset({ ...profile, ...profileDataFromForm, password: '', confirmPassword: '' });
  };
  
  const hasPasswordProvider = !!auth.currentUser?.providerData.some(p => p.providerId === 'password');

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <FormField
          control={form.control}
          name="businessName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Business Name</FormLabel>
              <FormControl>
                <Input placeholder="e.g., My Awesome Store" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="ownerName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Your Name</FormLabel>
              <FormControl>
                <Input placeholder="e.g., John Doe" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="phone"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Phone Number (for Calls)</FormLabel>
              <FormControl>
                <Input type="tel" placeholder="e.g., +91 9876543210" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="address"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center">
                <MapPin className="h-4 w-4 mr-2" />
                Business Address (for Map & Shipping)
              </FormLabel>
              <FormControl>
                <Textarea placeholder="Enter the full, specific address to be shown on Google Maps" {...field} />
              </FormControl>
              <FormDescription>
                This address will be used to display a map on your QR Business Card if a specific Embed URL is not provided below.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="upiId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>UPI ID</FormLabel>
              <FormControl>
                <Input placeholder="e.g., yourname@bank" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
         <FormField
          control={form.control}
          name="businessDescription"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Business Description</FormLabel>
              <FormControl>
                <Textarea placeholder="Describe your business in a few sentences." {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="businessCategory"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Business Category</FormLabel>
              <FormControl>
                <Input placeholder="e.g., Retail, Cafe, Electronics" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <h3 className="text-lg font-medium pt-4 border-t">Social & Contact Links</h3>
        <FormField
          control={form.control}
          name="whatsappNumber"
          render={({ field }) => (
            <FormItem>
              <FormLabel>WhatsApp Number</FormLabel>
              <FormControl>
                <div className="relative">
                  <WhatsAppIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input type="tel" placeholder="e.g., 919876543210" {...field} className="pl-10" />
                </div>
              </FormControl>
              <FormDescription>Enter number with country code if applicable, without spaces or special characters for best results (e.g., 91xxxxxxxxxx).</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="facebookLink"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Facebook Page URL</FormLabel>
               <FormControl>
                <div className="relative">
                  <LinkIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input type="url" placeholder="https://facebook.com/yourpage" {...field} className="pl-10" />
                </div>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="instagramLink"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Instagram Profile URL</FormLabel>
              <FormControl>
                 <div className="relative">
                  <LinkIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input type="url" placeholder="https://instagram.com/yourprofile" {...field} className="pl-10" />
                </div>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="youtubeLink"
          render={({ field }) => (
            <FormItem>
              <FormLabel>YouTube Channel URL</FormLabel>
              <FormControl>
                 <div className="relative">
                  <LinkIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input type="url" placeholder="https://youtube.com/yourchannel" {...field} className="pl-10" />
                </div>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        
        <h3 className="text-lg font-medium pt-4 border-t">Map Location</h3>
        <FormField
          control={form.control}
          name="googleMapsEmbedUrl"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center">
                <LinkIcon className="h-4 w-4 mr-2" />
                Google Maps Embed URL (Optional)
              </FormLabel>
              <FormControl>
                <Textarea placeholder="Paste the 'src' URL from the Google Maps embed code here" {...field} />
              </FormControl>
              <FormDescription>
                To get this, go to Google Maps, find your location, click Share &gt; Embed a map &gt; Copy HTML. From the copied code, extract and paste only the URL from the `src=&quot;...&quot;` part. This provides a more accurate map than the address field.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <h3 className="text-lg font-medium pt-4 border-t">Security</h3>
         <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
             <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>New Password</FormLabel>
                    <FormControl>
                        <div className="relative">
                        <KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input type="password" placeholder={hasPasswordProvider ? "Leave blank to keep current" : "Set a password"} {...field} className="pl-10" />
                        </div>
                    </FormControl>
                    <FormDescription>Set a password for email login or to protect your settings page.</FormDescription>
                    <FormMessage />
                    </FormItem>
                )}
                />
            <FormField
                control={form.control}
                name="confirmPassword"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>Confirm New Password</FormLabel>
                    <FormControl>
                        <div className="relative">
                        <KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input type="password" placeholder="Confirm your new password" {...field} className="pl-10" />
                        </div>
                    </FormControl>
                    <FormMessage />
                    </FormItem>
                )}
            />
        </div>

        <Button type="submit" className="w-full md:w-auto">
          <Save className="mr-2 h-4 w-4" /> Save & Confirm All Changes
        </Button>
      </form>
    </Form>
  );
}
