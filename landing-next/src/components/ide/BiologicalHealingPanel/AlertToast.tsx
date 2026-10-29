'use client';
import { useEffect, useState } from 'react';
import { AlertTriangle, AlertCircle, Info, X } from 'lucide-react';

export interface AlertToastData {
  id: string;
  severity: 'CRITICAL' | 'WARNING' | 'INFO';
  message: string;
  timestamp: string;
}

interface AlertToastProps {
  alerts: AlertToastData[];
  onDismiss: (id: string) => void;
}

const SEVERITY_STYLES: Record<
  string,
  { bg: string; border: string; text: string; icon: React.FC<any> }
> = {
  CRITICAL: {
    bg: 'bg-red-900',
    border: 'border-red-500',
    text: 'text-red-100',
    icon: AlertTriangle,
  },
  WARNING: {
    bg: 'bg-yellow-900',
    border: 'border-yellow-500',
    text: 'text-yellow-100',
    icon: AlertCircle,
  },
  INFO: {
    bg: 'bg-blue-900',
    border: 'border-blue-500',
    text: 'text-blue-100',
    icon: Info,
  },
};

export function AlertToast({ alerts, onDismiss }: AlertToastProps) {
  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm"
      aria-label="System alerts"
    >
      {alerts.map((alert) => {
        const style = SEVERITY_STYLES[alert.severity] ?? SEVERITY_STYLES.INFO;
        const IconComponent = style.icon;

        return (
          <div
            key={alert.id}
            role="alert"
            aria-live="polite"
            aria-atomic="true"
            className={`border rounded-lg p-4 flex items-start gap-3 shadow-lg ${style.bg} ${style.border} ${style.text}`}
          >
            <IconComponent className="shrink-0 mt-0.5" size={20} aria-hidden="true" />
            <div className="flex-1 min-w-0">
              <div className="text-xs font-bold uppercase opacity-90">{alert.severity}</div>
              <div className="text-sm mt-1 break-words">{alert.message}</div>
              <div className="text-xs opacity-75 mt-1">
                {new Date(alert.timestamp).toLocaleTimeString()}
              </div>
            </div>
            <button
              onClick={() => onDismiss(alert.id)}
              aria-label={`Dismiss ${alert.severity} alert: ${alert.message}`}
              className="shrink-0 opacity-70 hover:opacity-100 transition-opacity focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-current rounded"
            >
              <X size={18} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
