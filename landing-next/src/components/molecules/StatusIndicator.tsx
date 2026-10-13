'use client';

import React from 'react';
import { Badge } from '@/components/atoms/Badge';

export interface StatusIndicatorProps {
  status: 'idle' | 'running' | 'success' | 'error' | 'warning';
  label?: string;
  details?: string;
}

const statusConfig = {
  idle: { color: 'neutral', label: 'Inactivo' },
  running: { color: 'info', label: 'En ejecución' },
  success: { color: 'success', label: 'Completado' },
  error: { color: 'danger', label: 'Error' },
  warning: { color: 'warning', label: 'Advertencia' },
} as const;

export const StatusIndicator: React.FC<StatusIndicatorProps> = ({
  status,
  label,
  details,
}) => {
  const config = statusConfig[status];

  return (
    <div className="flex flex-col gap-xs">
      <Badge
        color={config.color as any}
        size="md"
        icon={
          status === 'running' && (
            <span className="w-2 h-2 bg-current rounded-full animate-pulse" />
          )
        }
      >
        {label || config.label}
      </Badge>
      {details && <p className="text-xs text-text-secondary">{details}</p>}
    </div>
  );
};
