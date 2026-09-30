/**
 * DashboardButton.tsx
 * Unified button component using simple design-system tokens
 */

import React from 'react';
import { COLORS, MOTION } from '@/lib/design-system-v2';

export interface DashboardButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'urgency';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: React.ReactNode;
}

export default function DashboardButton({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  children,
  disabled,
  className = '',
  ...props
}: DashboardButtonProps) {
  const variantStyles: Record<string, { bg: string; text: string; border: string }> = {
    primary: {
      bg: COLORS.cta,
      text: COLORS.white,
      border: 'none',
    },
    secondary: {
      bg: COLORS.white,
      text: COLORS.primary,
      border: `2px solid ${COLORS.primary}`,
    },
    ghost: {
      bg: 'transparent',
      text: COLORS.primary,
      border: 'none',
    },
    urgency: {
      bg: '#ef4444',
      text: COLORS.white,
      border: 'none',
    },
  };

  const sizeClasses = {
    sm: 'px-3 py-1 text-sm',
    md: 'px-4 py-2 text-base',
    lg: 'px-6 py-3 text-lg',
  };

  const style = variantStyles[variant];
  const baseStyle: React.CSSProperties = {
    backgroundColor: style.bg,
    color: style.text,
    border: style.border,
    borderRadius: '6px',
    fontWeight: 600,
    cursor: disabled || loading ? 'not-allowed' : 'pointer',
    opacity: disabled || loading ? 0.6 : 1,
    transition: `all ${MOTION.fast.durationMs} ease`,
  };

  return (
    <button
      disabled={disabled || loading}
      className={`flex items-center gap-2 ${sizeClasses[size]} ${className}`}
      style={baseStyle}
      {...props}
    >
      {loading && (
        <span
          style={{
            display: 'inline-block',
            width: '16px',
            height: '16px',
            border: '2px solid currentColor',
            borderRadius: '50%',
            borderTopColor: 'transparent',
            animation: 'spin 0.6s linear infinite',
          }}
        />
      )}
      {icon && !loading && icon}
      {children}
    </button>
  );
}