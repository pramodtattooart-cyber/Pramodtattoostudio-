
'use client';

import { useState, useEffect } from 'react';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import type { AdPlacement } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Save, Tv2 } from 'lucide-react';

const AD_SETTINGS_KEY = 'dukaango-ad-settings';

// Define the ad placements available in the app
const DEFAULT_AD_PLACEMENTS: AdPlacement[] = [
  {
    id: 'homepage-banner',
    name: 'Homepage Banner Ad',
    description: 'A banner ad displayed prominently on the main homepage.',
    adUnitId: '',
    enabled: false,
  },
  {
    id: 'product-list-footer',
    name: 'Product List Footer Ad',
    description: 'An ad shown at the bottom of product listing pages.',
    adUnitId: '',
    enabled: false,
  },
  {
    id: 'shop-page-header',
    name: 'Vendor Shop Page Header Ad',
    description: 'An ad displayed at the top of an individual vendor\'s shop page.',
    adUnitId: '',
    enabled: false,
  },
];

export default function AdManagementPage() {
  const [storedAdSettings, setStoredAdSettings] = useLocalStorage<AdPlacement[]>(AD_SETTINGS_KEY, DEFAULT_AD_PLACEMENTS);
  const [adSettings, setAdSettings] = useState<AdPlacement[]>(DEFAULT_AD_PLACEMENTS);
  const { toast } = useToast();

  useEffect(() => {
    // Sync local state with stored settings on mount, ensuring all default placements are present
    const syncedSettings = DEFAULT_AD_PLACEMENTS.map(defaultPlacement => {
      const storedPlacement = storedAdSettings.find(p => p.id === defaultPlacement.id);
      return storedPlacement ? { ...defaultPlacement, ...storedPlacement } : defaultPlacement;
    });
    setAdSettings(syncedSettings);
  }, [storedAdSettings]);

  const handleInputChange = (id: string, field: 'adUnitId', value: string) => {
    setAdSettings(prev =>
      prev.map(placement =>
        placement.id === id ? { ...placement, [field]: value } : placement
      )
    );
  };
  
  const handleToggleChange = (id: string, enabled: boolean) => {
    setAdSettings(prev =>
      prev.map(placement =>
        placement.id === id ? { ...placement, enabled } : placement
      )
    );
  };

  const handleSaveChanges = () => {
    setStoredAdSettings(adSettings);
    toast({
      title: 'Ad Settings Saved',
      description: 'Your AdMob configurations have been updated.',
    });
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <Tv2 className="mr-2 h-6 w-6 text-primary" />
            Ad Management (AdMob)
          </CardTitle>
          <CardDescription>
            Configure and manage AdMob ad units for different placements within the app.
            Enter your AdMob Ad Unit IDs below and enable the placements you want to activate.
          </CardDescription>
        </CardHeader>
      </Card>
      
      <div className="space-y-4">
        {adSettings.map(placement => (
          <Card key={placement.id}>
            <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-4">
               <div>
                <CardTitle className="text-lg">{placement.name}</CardTitle>
                <CardDescription className="pt-1">{placement.description}</CardDescription>
               </div>
               <div className="flex items-center space-x-2 pt-1">
                  <Label htmlFor={`switch-${placement.id}`} className="text-sm">
                    {placement.enabled ? 'Enabled' : 'Disabled'}
                  </Label>
                  <Switch
                    id={`switch-${placement.id}`}
                    checked={placement.enabled}
                    onCheckedChange={(checked) => handleToggleChange(placement.id, checked)}
                    aria-label={`Toggle ${placement.name}`}
                  />
                </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <Label htmlFor={`input-${placement.id}`}>AdMob Ad Unit ID</Label>
                <Input
                  id={`input-${placement.id}`}
                  placeholder="ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX"
                  value={placement.adUnitId}
                  onChange={(e) => handleInputChange(placement.id, 'adUnitId', e.target.value)}
                  disabled={!placement.enabled}
                />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      
      <div className="flex justify-end">
        <Button onClick={handleSaveChanges}>
          <Save className="mr-2 h-4 w-4" />
          Save Ad Configurations
        </Button>
      </div>

    </div>
  );
}
