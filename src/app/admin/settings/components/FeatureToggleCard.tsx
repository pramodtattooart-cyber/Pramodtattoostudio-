
'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import type { LucideIcon } from 'lucide-react';

interface FeatureToggleCardProps {
  id: string;
  IconComponent: LucideIcon;
  title: string;
  description: string;
  isEnabled: boolean;
  onToggle: (isEnabled: boolean) => void;
}

export function FeatureToggleCard({ id, IconComponent, title, description, isEnabled, onToggle }: FeatureToggleCardProps) {
  return (
    <Card className="shadow-md hover:shadow-lg transition-shadow">
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <IconComponent className="h-6 w-6 text-primary" />
            <CardTitle className="text-lg">{title}</CardTitle>
          </div>
          <Switch
            id={id}
            checked={isEnabled}
            onCheckedChange={onToggle}
            aria-label={`Toggle ${title}`}
          />
        </div>
      </CardHeader>
      <CardContent>
        <CardDescription>{description}</CardDescription>
      </CardContent>
    </Card>
  );
}
