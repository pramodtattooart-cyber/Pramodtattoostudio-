
'use client';

import { useState } from 'react';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import type { SubscriptionPlan } from '@/lib/types';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PlusCircle, Edit, Trash2, CheckCircle, Star } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { SubscriptionPlanForm, type PlanFormData } from './components/SubscriptionPlanForm';

const SUBSCRIPTIONS_KEY = 'dukaango-subscriptions';

const DEFAULT_PLANS: SubscriptionPlan[] = [
    {
        id: 'basic-monthly',
        name: 'Basic',
        price: 499,
        currency: 'INR',
        frequency: 'monthly',
        features: ['5 Product Listings', 'Basic Analytics', 'Standard Support'],
        status: 'active',
        recommended: false,
    },
    {
        id: 'pro-monthly',
        name: 'Pro',
        price: 999,
        currency: 'INR',
        frequency: 'monthly',
        features: ['50 Product Listings', 'Advanced Analytics', 'Priority Support', 'AI Tagline Generator'],
        status: 'active',
        recommended: true,
    },
];

export default function SubscriptionsPage() {
  const [plans, setPlans] = useLocalStorage<SubscriptionPlan[]>(SUBSCRIPTIONS_KEY, DEFAULT_PLANS);
  const { toast } = useToast();

  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [planToEdit, setPlanToEdit] = useState<SubscriptionPlan | null>(null);

  const [planToDelete, setPlanToDelete] = useState<SubscriptionPlan | null>(null);
  const [isDeleteAlertOpen, setIsDeleteAlertOpen] = useState(false);

  const handleOpenAddForm = () => {
    setPlanToEdit(null);
    setIsFormModalOpen(true);
  };

  const handleOpenEditForm = (plan: SubscriptionPlan) => {
    setPlanToEdit(plan);
    setIsFormModalOpen(true);
  };
  
  const handleOpenDeleteAlert = (plan: SubscriptionPlan) => {
    setPlanToDelete(plan);
    setIsDeleteAlertOpen(true);
  };
  
  const confirmDeletePlan = () => {
    if (planToDelete) {
      setPlans(prev => prev.filter(p => p.id !== planToDelete.id));
      toast({ title: 'Plan Deleted', description: `The "${planToDelete.name}" plan has been removed.`, variant: 'destructive'});
    }
    setIsDeleteAlertOpen(false);
    setPlanToDelete(null);
  };

  const handleSavePlan = (data: PlanFormData, planId?: string) => {
    const featuresArray = data.features.split(',').map(f => f.trim()).filter(f => f);

    if (planId) { // Editing
      setPlans(prev => prev.map(p => p.id === planId ? { ...p, ...data, features: featuresArray } : p));
      toast({ title: 'Plan Updated', description: `The "${data.name}" plan has been successfully updated.` });
    } else { // Adding
      const newPlan: SubscriptionPlan = {
        id: crypto.randomUUID(),
        ...data,
        features: featuresArray,
      };
      setPlans(prev => [newPlan, ...prev]);
      toast({ title: 'Plan Created', description: `The "${data.name}" plan has been successfully created.` });
    }
    setIsFormModalOpen(false);
    setPlanToEdit(null);
  };
  
  const getCurrencySymbol = (currency: 'INR' | 'USD') => currency === 'INR' ? '₹' : '$';

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-semibold">Subscription Plans Manager</h1>
          <p className="text-muted-foreground">Create, edit, and manage user subscription plans.</p>
        </div>
        <Button onClick={handleOpenAddForm}>
          <PlusCircle className="mr-2 h-5 w-5" /> Add New Plan
        </Button>
      </div>

      {plans.length === 0 ? (
        <Card className="flex items-center justify-center h-64 border-dashed">
            <CardContent className="text-center p-6">
                <h3 className="text-lg font-medium">No Subscription Plans Found</h3>
                <p className="text-muted-foreground text-sm">Click &quot;Add New Plan&quot; to create your first subscription.</p>
            </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {plans.map((plan) => (
            <Card key={plan.id} className={`flex flex-col ${plan.recommended ? 'border-primary border-2 shadow-lg' : ''}`}>
              {plan.recommended && (
                  <Badge className="w-fit self-center -mt-3 z-10"><Star className="mr-1 h-3 w-3" /> Recommended</Badge>
              )}
              <CardHeader className="text-center">
                <CardTitle className="text-xl">{plan.name}</CardTitle>
                <CardDescription>
                  <span className="text-3xl font-bold text-foreground">{getCurrencySymbol(plan.currency)}{plan.price}</span>
                  <span className="text-muted-foreground">/{plan.frequency}</span>
                </CardDescription>
                 <Badge variant={plan.status === 'active' ? 'default' : 'secondary'} className="w-fit mx-auto mt-2">
                    {plan.status === 'active' ? 'Active' : 'Archived'}
                 </Badge>
              </CardHeader>
              <CardContent className="flex-grow">
                <ul className="space-y-2 text-sm">
                  {plan.features.map((feature, index) => (
                    <li key={index} className="flex items-center">
                      <CheckCircle className="h-4 w-4 mr-2 text-green-500" />
                      {feature}
                    </li>
                  ))}
                </ul>
              </CardContent>
              <CardFooter className="space-x-2">
                <Button variant="outline" className="w-full" onClick={() => handleOpenEditForm(plan)}>
                  <Edit className="mr-2 h-4 w-4" /> Edit
                </Button>
                <Button variant="destructive" className="w-full" onClick={() => handleOpenDeleteAlert(plan)}>
                  <Trash2 className="mr-2 h-4 w-4" /> Delete
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      <SubscriptionPlanForm
        isOpen={isFormModalOpen}
        onOpenChange={setIsFormModalOpen}
        onSubmitForm={handleSavePlan}
        planToEdit={planToEdit}
      />
      
      <AlertDialog open={isDeleteAlertOpen} onOpenChange={setIsDeleteAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the 
              <strong> {planToDelete?.name}</strong> subscription plan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setPlanToDelete(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeletePlan} className="bg-destructive hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
