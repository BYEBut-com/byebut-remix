'use client';

import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

const cardVariants = cva(
  [
    'glass',
    'rounded-lg',
    'border border-border-light',
    'transition-all duration-base',
  ],
  {
    variants: {
      variant: {
        default: '',
        elevated: 'shadow-lg hover:shadow-xl',
        flat: 'bg-surface border-border-medium',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface CardProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof cardVariants> {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  animated?: boolean;
}

const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, variant, title, subtitle, actions, animated = false, children, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={`${cardVariants({ variant, className })} ${animated ? 'animate-fade-in' : ''}`}
        {...props}
      >
        {(title || subtitle || actions) && (
          <div className="flex items-start justify-between gap-md border-b border-border-light p-md">
            <div className="flex-1">
              {title && <h3 className="text-base font-semibold text-text-primary">{title}</h3>}
              {subtitle && <p className="text-xs text-text-secondary mt-xs">{subtitle}</p>}
            </div>
            {actions && <div className="flex gap-sm">{actions}</div>}
          </div>
        )}
        <div className="p-md">{children}</div>
      </div>
    );
  }
);

Card.displayName = 'Card';

export { Card, cardVariants };
