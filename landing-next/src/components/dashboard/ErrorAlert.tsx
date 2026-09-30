/**
 * ErrorAlert.tsx
 * Error message display component with retry button
 */

import React from 'react';
import { COLORS } from '@/lib/design-system-v2';

export interface ErrorAlertProps {
  title: string;
  message: string;
  onRetry?: () => void;
  onDismiss?: () => void;
  severity?: 'error' | 'warning' | 'info';
}

export default function ErrorAlert({
  title,
  message,
  onRetry,
  onDismiss,
  severity = 'error',
}: ErrorAlertProps) {
  const severityConfig: Record<string, { backgroundColor: string; borderColor: string; icon: string }> = {
    error: { backgroundColor: '#fee2e2', borderColor: '#fca5a5', icon: '⚠️' },
    warning: { backgroundColor: '#fef3c7', borderColor: '#fcd34d', icon: '⚡' },
    info: { backgroundColor: '#dbeafe', borderColor: '#93c5fd', icon: 'ℹ️' },
  };

  const config = severityConfig[severity];

  return (
    <div
      className="p-4 rounded-lg border-l-4 mb-4 flex justify-between items-start"
      style={{
        backgroundColor: config.backgroundColor,
        borderColor: config.borderColor,
      }}
    >
      <div className="flex gap-3 flex-1">
        <span style={{ fontSize: '20px' }}>{config.icon}</span>
        <div>
          <h4 style={{ color: COLORS.textPrimary, fontWeight: 600, marginBottom: '4px' }}>
            {title}
          </h4>
          <p style={{ color: COLORS.textSecondary, fontSize: '14px' }}>
            {message}
          </p>
        </div>
      </div>
      <div className="flex gap-2 ml-4">
        {onRetry && (
          <button
            onClick={onRetry}
            style={{
              padding: '6px 12px',
              backgroundColor: 'rgba(0, 0, 0, 0.1)',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: 600,
            }}
          >
            Retry
          </button>
        )}
        {onDismiss && (
          <button
            onClick={onDismiss}
            style={{
              padding: '6px 12px',
              backgroundColor: 'transparent',
              border: 'none',
              cursor: 'pointer',
              fontSize: '18px',
            }}
          >
            ×
          </button>
        )}
      </div>
    </div>
  );
}