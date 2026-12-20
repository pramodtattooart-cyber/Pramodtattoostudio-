
'use client';

import { useState, useEffect } from 'react';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import type { HomePageSectionConfig, HomePageSectionId, Vendor } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { ArrowUp, ArrowDown, Save, ListFilter } from 'lucide-react';

const DEFAULT_HOME_PAGE_SECTIONS: HomePageSectionConfig[] = [
  { id: 'new-arrivals', title: 'New Arrivals', enabled: true, order: 1, maxItems: 8 },
  { id: 'featured-shops', title: 'Explore Our Shops', enabled: true, order: 2 },
  { id: 'sale-items', title: 'Hot Deals', enabled: true, order: 3, maxItems: 8 },
];

const HOMEPAGE_CONFIG_KEY = 'dukaango-homepage-config';

export default function HomeUIEditorPage() {
  const [storedConfig, setStoredConfig] = useLocalStorage<HomePageSectionConfig[]>(HOMEPAGE_CONFIG_KEY, DEFAULT_HOME_PAGE_SECTIONS);
  const [sections, setSections] = useState<HomePageSectionConfig[]>(DEFAULT_HOME_PAGE_SECTIONS);
  const { toast } = useToast();

  useEffect(() => {
    // Sync with local storage on mount
    const sortedConfig = storedConfig.sort((a, b) => a.order - b.order);
    setSections(sortedConfig);
  }, [storedConfig]);

  const handleToggleEnable = (id: HomePageSectionId) => {
    setSections(prevSections =>
      prevSections.map(section =>
        section.id === id ? { ...section, enabled: !section.enabled } : section
      )
    );
  };
  
  const handleOrderChange = (id: HomePageSectionId, newOrder: number) => {
     setSections(prevSections =>
      prevSections.map(section =>
        section.id === id ? { ...section, order: Math.max(1, newOrder) } : section
      )
    );
  };

  const handleMaxItemsChange = (id: HomePageSectionId, newMaxItems: number) => {
    setSections(prevSections =>
     prevSections.map(section =>
       section.id === id ? { ...section, maxItems: Math.max(1, newMaxItems) } : section
     )
   );
 };
  
  const moveSection = (id: HomePageSectionId, direction: 'up' | 'down') => {
    setSections(prevSections => {
      const sorted = [...prevSections].sort((a, b) => a.order - b.order);
      const currentIndex = sorted.findIndex(s => s.id === id);

      if (currentIndex === -1) return prevSections;

      const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
      if (targetIndex < 0 || targetIndex >= sorted.length) return prevSections;

      // Swap orders
      const tempOrder = sorted[currentIndex].order;
      sorted[currentIndex].order = sorted[targetIndex].order;
      sorted[targetIndex].order = tempOrder;

      return sorted;
    });
  };

  const saveConfiguration = () => {
    const normalizedSections = sections.map((section, index) => ({
        ...section,
        order: index + 1,
    }));
    setStoredConfig(normalizedSections.sort((a, b) => a.order - b.order));
    toast({
      title: 'Configuration Saved',
      description: 'Homepage layout has been updated.',
    });
  };


  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-semibold">Home UI Editor</h1>
        <Button onClick={saveConfiguration}>
          <Save className="mr-2 h-5 w-5" /> Save Configuration
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Homepage Sections</CardTitle>
          <CardDescription>
            Control what appears on the homepage, their visibility, order, and item limits.
            Lower order numbers appear first.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {[...sections].sort((a,b) => a.order - b.order).map((section, index) => (
            <Card key={section.id} className="p-4 shadow-sm">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex-grow">
                  <h3 className="text-lg font-medium text-primary">{section.title}</h3>
                  <p className="text-sm text-muted-foreground">ID: {section.id}</p>
                </div>
                <div className="flex items-center space-x-2 sm:space-x-4 flex-wrap">
                  {(section.id === 'new-arrivals' || section.id === 'sale-items') && (
                    <div className="flex flex-col items-center space-y-1">
                      <Label htmlFor={`maxItems-${section.id}`} className="text-xs">Max Items</Label>
                       <div className="flex items-center gap-1">
                        <ListFilter className="h-4 w-4 text-muted-foreground"/>
                        <Input
                          type="number"
                          id={`maxItems-${section.id}`}
                          value={section.maxItems || ''}
                          onChange={(e) => handleMaxItemsChange(section.id, parseInt(e.target.value, 10) || 0)}
                          className="w-16 h-8 text-center"
                          min="1"
                        />
                       </div>
                    </div>
                  )}
                  <div className="flex flex-col items-center space-y-1">
                    <Label htmlFor={`order-${section.id}`} className="text-xs">Order</Label>
                    <div className="flex items-center gap-1">
                       <Button 
                          variant="outline" 
                          size="icon" 
                          className="h-8 w-8"
                          onClick={() => moveSection(section.id, 'up')}
                          disabled={index === 0}
                          aria-label={`Move ${section.title} up`}
                        >
                          <ArrowUp className="h-4 w-4" />
                        </Button>
                      <Input
                        type="number"
                        id={`order-${section.id}`}
                        value={section.order}
                        onChange={(e) => handleOrderChange(section.id, parseInt(e.target.value, 10))}
                        className="w-16 h-8 text-center"
                        min="1"
                        aria-label={`Order for ${section.title}`}
                      />
                       <Button 
                          variant="outline" 
                          size="icon" 
                          className="h-8 w-8"
                          onClick={() => moveSection(section.id, 'down')}
                          disabled={index === sections.length - 1}
                          aria-label={`Move ${section.title} down`}
                        >
                          <ArrowDown className="h-4 w-4" />
                        </Button>
                    </div>
                  </div>
                  <div className="flex flex-col items-center space-y-1 pt-1">
                    <Label htmlFor={`enabled-${section.id}`} className="text-xs">Visible</Label>
                    <Switch
                      id={`enabled-${section.id}`}
                      checked={section.enabled}
                      onCheckedChange={() => handleToggleEnable(section.id)}
                      aria-label={`Toggle visibility for ${section.title}`}
                    />
                  </div>
                </div>
              </div>
              {section.id === 'featured-shops' && (
                 <div className="mt-4 pt-4 border-t">
                  <p className="text-sm text-muted-foreground">This section automatically displays all active shops.</p>
                 </div>
              )}
            </Card>
          ))}
           {sections.length === 0 && <p className="text-muted-foreground">No sections configured. Saving will reset to defaults.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
