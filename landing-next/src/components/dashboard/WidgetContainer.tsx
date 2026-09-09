'use client';

import { useState, type ReactNode } from 'react';
import { Minimize2, Maximize2, X } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/Button';

interface WidgetContainerProps {
  id: string;
  title: string;
  children: ReactNode;
  onRemove?: (id: string) => void;
  defaultMinimized?: boolean;
}

export function WidgetContainer({
  id,
  title,
  children,
  onRemove,
  defaultMinimized = false,
}: WidgetContainerProps) {
  const [minimized, setMinimized] = useState(defaultMinimized);

  return (
    <Card className="flex flex-col h-full border-[#E2E8F0] hover:border-[#1A5F1A]/30 transition-colors">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 py-3 px-4 border-b border-[#E2E8F0]">
        <CardTitle className="text-sm font-semibold text-[#0D1117]">{title}</CardTitle>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0 text-[#6B7280] hover:text-[#1A5F1A] hover:bg-[#1A5F1A]/10"
            aria-label={minimized ? 'Expand widget' : 'Minimize widget'}
            onClick={() => setMinimized((v) => !v)}
          >
            {minimized ? (
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </Button>
          {onRemove && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0 text-[#6B7280] hover:text-red-500 hover:bg-red-50"
              aria-label={`Remove ${title} widget`}
              onClick={() => onRemove(id)}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          )}
        </div>
      </CardHeader>
      {!minimized && (
        <CardContent className="flex-1 p-4">{children}</CardContent>
      )}
    </Card>
  );
}
