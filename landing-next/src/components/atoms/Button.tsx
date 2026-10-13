'use client';

import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { designTokens } from '@/config/design-tokens';

const buttonVariants = cva(
  [
    'inline-flex items-center justify-center',
    'rounded-lg font-medium',
    'transition-all duration-base',
    'focus-visible:outline-2 focus-visible:outline-offset-2',
    'disabled:opacity-50 disabled:cursor-not-allowed',
    'gap-2',
  ],
  {
    variants: {
      variant: {
        primary: [
          'bg-primary text-white',
          'hover:brightness-110',
          'active:brightness-95',
          'focus-visible:outline-primary',
        ],
        secondary: [
          'bg-surface border border-border-medium text-text-primary',
          'hover:bg-overlay',
          'active:brightness-95',
          'focus-visible:outline-primary',
        ],
        ghost: [
          'text-text-primary',
          'hover:bg-overlay',
          'active:bg-surface',
          'focus-visible:outline-primary',
        ],
        danger: [
          'bg-danger text-white',
          'hover:brightness-110',
          'active:brightness-95',
          'focus-visible:outline-danger',
        ],
      },
      size: {
        sm: ['px-3 py-1.5', 'text-xs', 'h-8'],
        md: ['px-4 py-2', 'text-sm', 'h-10'],
        lg: ['px-6 py-3', 'text-base', 'h-12'],
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  loading?: boolean;
  icon?: React.ReactNode;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, loading = false, icon, children, disabled, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={buttonVariants({ variant, size, className })}
        disabled={disabled || loading}
        style={
          {
            '--duration-base': designTokens.animations.duration.base,
            '--easing': designTokens.animations.easing,
          } as React.CSSProperties
        }
        {...props}
      >
        {loading && (
          <span className="animate-spin h-4 w-4 border-2 border-current border-t-transparent rounded-full" />
        )}
        {icon && !loading && icon}
        {children}
      </button>
    );
  }
);

Button.displayName = 'Button';

export { Button, buttonVariants };
