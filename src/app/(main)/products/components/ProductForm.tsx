
'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { PackagePlus, ImageUp, Percent, Archive, RotateCcw, LayoutList, Video } from 'lucide-react';
import type { Product } from '@/lib/types';
import { ChangeEvent, useState, useEffect } from 'react';
import Image from 'next/image';
import { useToast } from '@/hooks/use-toast';

const productSchema = z.object({
  name: z.string().min(3, 'Product name must be at least 3 characters').max(100),
  description: z.string().min(10, 'Description must be at least 10 characters').max(500),
  category: z.string().max(100, "Category name too long").optional().or(z.literal('')),
  price: z.coerce.number().positive('Price must be a positive number'),
  discountPercent: z.coerce.number().min(0, 'Discount cannot be negative').max(100, 'Discount cannot exceed 100%').optional().or(z.literal('')),
  stock: z.coerce.number().int().nonnegative('Stock must be a non-negative integer'),
  videoUrl: z.string().url({ message: "Please enter a valid URL." }).optional().or(z.literal('')),
});

type ProductFormValues = z.infer<typeof productSchema>;

interface ProductFormProps {
  onSubmitProduct: (productData: Omit<Product, 'id' | 'createdAt' | 'photoUrls' | 'vendorId'>, photoFiles?: File[]) => void;
  existingProduct?: Product | null;
  disabled?: boolean;
  onCancelEdit?: () => void;
}

export function ProductForm({ onSubmitProduct, existingProduct, disabled = false, onCancelEdit }: ProductFormProps) {
  const { toast } = useToast();
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([]);
  const [selectedPhotoFiles, setSelectedPhotoFiles] = useState<File[]>([]);

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: '',
      description: '',
      category: '',
      price: 0,
      discountPercent: '',
      stock: 0,
      videoUrl: '',
    },
  });

  useEffect(() => {
    if (disabled) {
      form.reset({ name: '', description: '', category: '', price: 0, discountPercent: '', stock: 0, videoUrl: '' });
      setPhotoPreviews([]);
      setSelectedPhotoFiles([]);
      const fileInput = document.getElementById('photoUrl') as HTMLInputElement;
      if (fileInput) fileInput.value = '';
    } else if (existingProduct) {
        form.reset({
            name: existingProduct.name,
            description: existingProduct.description,
            category: existingProduct.category || '',
            price: existingProduct.price,
            discountPercent: existingProduct.discountPercent || '',
            stock: existingProduct.stock,
            videoUrl: existingProduct.videoUrl || '',
        });
        setPhotoPreviews(existingProduct.photoUrls || []);
        setSelectedPhotoFiles([]); 
    } else { 
        form.reset({ name: '', description: '', category: '', price: 0, discountPercent: '', stock: 0, videoUrl: '' });
        setPhotoPreviews([]);
        setSelectedPhotoFiles([]);
    }
  }, [disabled, existingProduct, form]);

  const handlePhotoChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (disabled) return;
    const files = Array.from(event.target.files || []);

    if (files.length > 4) {
      toast({
        variant: "destructive",
        title: "Too many files",
        description: "You can upload a maximum of 4 photos. Please select again.",
      });
      event.target.value = ''; 
      return;
    }

    for (const file of files) {
        if (file.size > 5 * 1024 * 1024) { // 5MB per file limit
            toast({
                variant: "destructive",
                title: `Image Too Large`,
                description: `"${file.name}" is over 5MB. Please upload smaller images.`,
            });
            event.target.value = ''; // Reset file input
            return;
        }
    }

    setSelectedPhotoFiles(files);

    if (files.length > 0) {
      const newPreviews: string[] = [];
      const readerPromises = files.map(file => {
        return new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      });

      Promise.all(readerPromises)
        .then(previews => {
          setPhotoPreviews(previews);
        })
        .catch(error => {
          console.error("Error reading files:", error);
          toast({ variant: "destructive", title: "File Read Error", description: "Could not preview some images." });
        });
    } else {
      // If user cancels file selection, revert to existing photos
      setPhotoPreviews(existingProduct?.photoUrls || []);
    }
  };


  const handleSubmit = (data: ProductFormValues) => {
    if (disabled) return;
    const productDataToSubmit = {
        ...data,
        videoUrl: data.videoUrl || undefined,
        category: data.category || undefined,
        discountPercent: data.discountPercent ? Number(data.discountPercent) : undefined,
    };
    onSubmitProduct(productDataToSubmit, selectedPhotoFiles);
    if (!existingProduct) {
      form.reset({ name: '', description: '', category: '', price: 0, discountPercent: '', stock: 0, videoUrl: '' });
      setPhotoPreviews([]);
      setSelectedPhotoFiles([]);
      const fileInput = document.getElementById('photoUrl') as HTMLInputElement;
      if (fileInput) fileInput.value = '';
    }
  };

  return (
    <Card className={disabled ? 'opacity-50 pointer-events-none' : ''}>
      <CardHeader>
        <CardTitle className="flex items-center">
          <PackagePlus className="mr-2 h-6 w-6 text-primary" />
          {existingProduct ? 'Edit Product' : 'Add New Product'}
        </CardTitle>
        <CardDescription>
            {existingProduct 
                ? `Editing '${existingProduct.name}'. Update the details below.`
                : 'Fill in the details to add a new product to your inventory.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
            <fieldset disabled={disabled} className="space-y-6">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Product Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., Premium Quality T-Shirt" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Product Description</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Describe the product, its features, materials, etc." {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Product Category</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <LayoutList className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input placeholder="e.g., Electronics, Apparel, Books, Service" {...field} className="pl-10" />
                      </div>
                    </FormControl>
                     <FormDescription>
                       To list a service, type &quot;Service&quot; or any category including the word &quot;Service&quot;.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />


              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="price"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Price (₹)</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">₹</span>
                          <Input type="number" placeholder="0.00" {...field} className="pl-8" step="0.01" />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="discountPercent"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Discount (%)</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Percent className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                          <Input type="number" placeholder="0-100" {...field} className="pl-8" />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="stock"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Stock / Capacity</FormLabel>
                      <FormControl>
                      <div className="relative">
                          <Archive className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                          <Input type="number" placeholder="0" {...field} className="pl-8" />
                        </div>
                      </FormControl>
                      <FormDescription>For services, this can be set to a high number like 999.</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

               <FormField
                control={form.control}
                name="videoUrl"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Promotional Video URL (Optional)</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <Video className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input placeholder="e.g., https://www.youtube.com/embed/VIDEO_ID" {...field} className="pl-10" />
                      </div>
                    </FormControl>
                    <FormDescription>
                      Paste the full embed URL for your video (e.g., from YouTube&apos;s &quot;Embed&quot; option).
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <FormItem>
                <FormLabel>Product Photos (up to 4)</FormLabel>
                <FormControl>
                  <div className="flex items-center space-x-4">
                    <Input id="photoUrl" type="file" accept="image/*" multiple onChange={handlePhotoChange} className="flex-1"/>
                    <ImageUp className="h-6 w-6 text-muted-foreground" />
                  </div>
                </FormControl>
                <FormDescription>You can upload up to 4 photos. The first photo will be the main one.</FormDescription>
                {photoPreviews.length > 0 && (
                  <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4">
                    {photoPreviews.map((preview, index) => (
                      <div key={index} className="relative aspect-square w-full overflow-hidden rounded-md border">
                        <Image src={preview} alt={`Product preview ${index + 1}`} layout="fill" objectFit="cover" data-ai-hint={(form.getValues('name') || "product item").split(" ").slice(0,2).join(" ").toLowerCase()} />
                      </div>
                    ))}
                  </div>
                )}
                 {photoPreviews.length === 0 && existingProduct?.photoUrls && existingProduct.photoUrls.length > 0 && (
                  <p className="text-xs text-muted-foreground mt-2">Currently using existing product images. Select new files to replace them.</p>
                )}
                <FormMessage />
              </FormItem>
            </fieldset>
            <div className="flex space-x-2">
                <Button type="submit" className="flex-1 md:flex-none" disabled={disabled || form.formState.isSubmitting}>
                <PackagePlus className="mr-2" /> 
                {form.formState.isSubmitting ? (existingProduct ? 'Saving...' : 'Adding...') : (existingProduct ? 'Save Changes' : 'Add Product')}
                </Button>
                {existingProduct && onCancelEdit && (
                <Button type="button" variant="outline" onClick={onCancelEdit} className="flex-1 md:flex-none" disabled={form.formState.isSubmitting}>
                    <RotateCcw className="mr-2 h-4 w-4" /> Cancel Edit
                </Button>
                )}
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
