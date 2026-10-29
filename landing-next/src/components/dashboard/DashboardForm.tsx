/**
 * DashboardForm.tsx
 * Form wrapper component with design-system styling
 */

import React from 'react';
import { COLORS } from '@/lib/design-system-v2';

export interface DashboardFormProps extends React.FormHTMLAttributes<HTMLFormElement> {
  children: React.ReactNode;
  title?: string;
  description?: string;
}

export default function DashboardForm({
  children,
  title,
  description,
  className = '',
  ...props
}: DashboardFormProps) {
  return (
    <form
      className={`p-6 rounded-lg border border-gray-200 ${className}`}
      style={{ backgroundColor: COLORS.white }}
      {...props}
    >
      {title && (
        <div className="mb-6">
          <h2
            style={{
              color: COLORS.textPrimary,
              marginBottom: '8px',
              fontSize: '20px',
              fontWeight: 'bold',
            }}
          >
            {title}
          </h2>
          {description && (
            <p style={{ color: COLORS.textSecondary, fontSize: '14px' }}>{description}</p>
          )}
        </div>
      )}
      <div className="space-y-4">{children}</div>
    </form>
  );
}

export interface FormFieldProps {
  label: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
}

export function FormField({ label, error, required, children }: FormFieldProps) {
  return (
    <div className="flex flex-col gap-2">
      <label style={{ color: COLORS.textPrimary, fontSize: '14px', fontWeight: 600 }}>
        {label}
        {required && <span style={{ color: '#ef4444' }}>*</span>}
      </label>
      {children}
      {error && <p style={{ color: '#ef4444', fontSize: '12px' }}>{error}</p>}
    </div>
  );
}
