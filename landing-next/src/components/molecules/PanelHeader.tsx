'use client';

import React from 'react';
import { Badge } from '@/components/atoms/Badge';

export interface PanelHeaderProps {
  title: string;
  subtitle?: string;
  status?: 'idle' | 'running' | 'success' | 'error';
  actions?: React.ReactNode;
  icon?: React.ReactNode;
}

const statusConfig = {
  idle: { color: 'neutral', label: 'Inactivo' },
  running: { color: 'info', label: 'En ejecución' },
  success: { color: 'success', label: 'Completado' },
  error: { color: 'danger', label: 'Error' },
} as const;

export const PanelHeader: React.FC<PanelHeaderProps> = ({
  title,
  subtitle,
  status = 'idle',
  actions,
  icon,
}) => {
  const config = statusConfig[status];

  return (
    <div className="flex items-start justify-between gap-md border-b border-border-light p-md">
      <div className="flex items-start gap-md flex-1">
        {icon && <div className="text-primary mt-1">{icon}</div>}
        <div className="flex-1 min-w-0">
          <h3 className="text-base font-semibold text-text-primary truncate">{title}</h3>
          {subtitle && <p className="text-xs text-text-secondary mt-xs truncate">{subtitle}</p>}
          <div className="mt-md flex items-center gap-sm">
            <Badge
              color={config.color as any}
              size="sm"
              icon={
                status === 'running' && (
                  <span className="w-1.5 h-1.5 bg-current rounded-full animate-pulse" />
                )
              }
            >
              {config.label}
            </Badge>
          </div>
        </div>
      </div>
      {actions && <div className="flex gap-sm">{actions}</div>}
    </div>
  );
};
