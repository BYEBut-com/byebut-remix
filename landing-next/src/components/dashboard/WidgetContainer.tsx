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
    <Card className="flex flex-col h-full border-[var(--bb-border-subtle,#1F2937)] bg-[var(--bb-bg-surface,#111827)] hover:border-[var(--bb-border-active,rgba(5,150,105,0.45))] hover:-translate-y-0.5 hover:shadow-lg hover:shadow-[#059669]/10 transition-all duration-[180ms] motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 py-3 px-4 border-b border-[var(--bb-border-subtle,#1F2937)]">
        <CardTitle className="text-sm font-semibold text-slate-200">{title}</CardTitle>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0 text-slate-400 hover:text-[#0d9488] hover:bg-[#0d9488]/10 transition-colors duration-[180ms] motion-reduce:transition-none"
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
      {!minimized && (
        <CardContent className="flex-1 animate-fadeIn motion-reduce:animate-none p-4">
          {children}
        </CardContent>
      )}
    </Card>
  );
}
