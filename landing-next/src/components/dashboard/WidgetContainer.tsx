'use client';

import { useState, type ReactNode } from 'react';
import { Minimize2, Maximize2, X } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui';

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
    <Card className="flex flex-col h-full border-white/[0.08] bg-[#151B2E] hover:border-emerald-500/30 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-emerald-500/5 transition-all duration-200">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 py-3 px-4 border-b border-white/[0.08]">
        <CardTitle className="text-sm font-semibold text-slate-200">{title}</CardTitle>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0 text-slate-400 hover:text-emerald-400 hover:bg-emerald-500/10"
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
              className="h-7 w-7 p-0 text-slate-400 hover:text-red-400 hover:bg-red-500/10"
              aria-label={`Remove ${title} widget`}
              onClick={() => onRemove(id)}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          )}
        </div>
      </CardHeader>
      {!minimized && <CardContent className="flex-1 animate-fadeIn p-4">{children}</CardContent>}
    </Card>
  );
}
