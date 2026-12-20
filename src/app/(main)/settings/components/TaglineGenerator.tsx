'use client';

import type { ProfileData } from '@/lib/types';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { generateTagline } from '@/ai/flows/generate-tagline';
import { useToast } from '@/hooks/use-toast';
import { Wand2, Save } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';


interface TaglineGeneratorProps {
  profile: ProfileData;
  onTaglineUpdate: (tagline: string) => void;
}

export function TaglineGenerator({ profile, onTaglineUpdate }: TaglineGeneratorProps) {
  const [taglines, setTaglines] = useState<string[]>([]);
  const [selectedTagline, setSelectedTagline] = useState<string>(profile.tagline || '');
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

  const handleGenerateTaglines = async () => {
    if (!profile.businessName || !profile.businessDescription || !profile.businessCategory) {
      toast({
        title: 'Missing Information',
        description: 'Please fill in Business Name, Description, and Category in your profile to generate taglines.',
        variant: 'destructive',
      });
      return;
    }

    setIsLoading(true);
    setTaglines([]);
    try {
      const result = await generateTagline({
        businessName: profile.businessName,
        businessDescription: profile.businessDescription,
        businessCategory: profile.businessCategory,
      });
      setTaglines(result.taglines || []);
      if (result.taglines && result.taglines.length > 0) {
        setSelectedTagline(result.taglines[0]);
      }
    } catch (error) {
      console.error('Error generating taglines:', error);
      toast({
        title: 'Error',
        description: 'Failed to generate taglines. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveTagline = () => {
    if (selectedTagline) {
      onTaglineUpdate(selectedTagline);
      toast({
        title: 'Tagline Saved',
        description: 'Your new tagline has been updated.',
      });
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tagline Generator</CardTitle>
        <CardDescription>Let AI help you create a catchy tagline for your business.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Button onClick={handleGenerateTaglines} disabled={isLoading} className="w-full md:w-auto">
          <Wand2 className="mr-2 h-4 w-4" />
          {isLoading ? 'Generating...' : 'Generate Taglines'}
        </Button>

        {isLoading && (
          <div className="space-y-2">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        )}

        {!isLoading && taglines.length > 0 && (
          <RadioGroup value={selectedTagline} onValueChange={setSelectedTagline} className="space-y-2">
            {taglines.map((tagline, index) => (
              <div key={index} className="flex items-center space-x-2 rounded-md border p-3 hover:bg-muted/50">
                <RadioGroupItem value={tagline} id={`tagline-${index}`} />
                <Label htmlFor={`tagline-${index}`} className="flex-1 cursor-pointer">{tagline}</Label>
              </div>
            ))}
          </RadioGroup>
        )}

        {profile.tagline && !taglines.length && !isLoading && (
           <p className="text-sm text-muted-foreground">Current tagline: <strong className="text-foreground">{profile.tagline}</strong></p>
        )}


        {taglines.length > 0 && !isLoading && (
          <Button onClick={handleSaveTagline} disabled={!selectedTagline} className="w-full md:w-auto">
            <Save className="mr-2 h-4 w-4" /> Save Selected Tagline
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
