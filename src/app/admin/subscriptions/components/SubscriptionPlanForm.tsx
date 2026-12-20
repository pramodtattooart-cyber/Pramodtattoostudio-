
'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import type { SubscriptionPlan } from '@/lib/types';
import { useEffect } from 'react';

const planSchema = z.object({
  name: z.string().min(3, 'Plan name must be at least 3 characters').max(50),
  price: z.coerce.number().positive('Price must be a positive number'),
  currency: z.enum(['INR', 'USD']),
  frequency: z.enum(['monthly', 'yearly']),
  features: z.string().min(1, 'Please list at least one feature, separated by commas.'),
  recommended: z.boolean(),
  status: z.enum(['active', 'archived']),
});

export type PlanFormData = z.infer<typeof planSchema>;

interface SubscriptionPlanFormProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onSubmitForm: (data: PlanFormData, planId?: string) => void;
  planToEdit?: SubscriptionPlan | null;
}

export function SubscriptionPlanForm({ isOpen, onOpenChange, onSubmitForm, planToEdit }: SubscriptionPlanFormProps) {
  const form = useForm<PlanFormData>({
    resolver: zodResolver(planSchema),
    defaultValues: {
      name: '',
      price: 0,
      currency: 'INR',
      frequency: 'monthly',
      features: '',
      recommended: false,
      status: 'active',
    },
  });

  useEffect(() => {
    if (planToEdit && isOpen) {
      form.reset({
        name: planToEdit.name,
        price: planToEdit.price,
        currency: planToEdit.currency,
        frequency: planToEdit.frequency,
        features: planToEdit.features.join(', '),
        recommended: planToEdit.recommended || false,
        status: planToEdit.status,
      });
    } else if (!planToEdit && isOpen) {
      form.reset({
        name: '',
        price: 0,
        currency: 'INR',
        frequency: 'monthly',
        features: '',
        recommended: false,
        status: 'active',
      });
    }
  }, [planToEdit, isOpen, form]);

  const handleSubmit = (data: PlanFormData) => {
    onSubmitForm(data, planToEdit?.id);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{planToEdit ? 'Edit Subscription Plan' : 'Add New Subscription Plan'}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4 py-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Plan Name</FormLabel>
                  <FormControl><Input placeholder="e.g., Basic, Pro, Enterprise" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="price"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Price</FormLabel>
                    <FormControl><Input type="number" placeholder="e.g., 499" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
               <FormField
                  control={form.control}
                  name="currency"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Currency</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                        <SelectContent>
                          <SelectItem value="INR">INR (₹)</SelectItem>
                          <SelectItem value="USD">USD ($)</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
            </div>
             <FormField
                control={form.control}
                name="frequency"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Billing Frequency</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                      <SelectContent>
                        <SelectItem value="monthly">Monthly</SelectItem>
                        <SelectItem value="yearly">Yearly</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="features"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Features</FormLabel>
                    <FormControl><Textarea placeholder="List features, separated by commas" {...field} /></FormControl>
                    <FormDescription>Enter each feature separated by a comma (e.g., Feature 1, Feature 2).</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="flex items-center space-x-4">
                <FormField
                  control={form.control}
                  name="recommended"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm flex-1">
                      <div className="space-y-0.5"><FormLabel>Recommend this plan?</FormLabel></div>
                      <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                    </FormItem>
                  )}
                />
                 <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                        <SelectContent>
                          <SelectItem value="active">Active</SelectItem>
                          <SelectItem value="archived">Archived</SelectItem>
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
              </div>
            <DialogFooter>
              <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
              <Button type="submit">{planToEdit ? 'Save Changes' : 'Create Plan'}</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
