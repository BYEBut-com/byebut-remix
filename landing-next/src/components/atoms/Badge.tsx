'use client';

import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

const badgeVariants = cva(
  [
    'inline-flex items-center justify-center',
    'rounded-full font-medium',
    'whitespace-nowrap',
    'gap-1',
  ],
  {
    variants: {
      color: {
        success: 'bg-success/20 text-success border border-success/30',
        warning: 'bg-warning/20 text-warning border border-warning/30',
        danger: 'bg-danger/20 text-danger border border-danger/30',
        info: 'bg-info/20 text-info border border-info/30',
        primary: 'bg-primary/20 text-primary border border-primary/30',
        neutral: 'bg-border-light text-text-secondary border border-border-medium',
      },
      size: {
        sm: 'px-2 py-1 text-xs',
        md: 'px-3 py-1.5 text-sm',
        lg: 'px-4 py-2 text-base',
      },
    },
    defaultVariants: {
      color: 'primary',
      size: 'md',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {
  icon?: React.ReactNode;
}

const Badge = React.forwardRef<HTMLDivElement, BadgeProps>(
  ({ className, color, size, icon, children, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={badgeVariants({ color, size, className })}
        {...props}
      >
        {icon && icon}
        {children}
      </div>
    );
  }
);

Badge.displayName = 'Badge';

export { Badge, badgeVariants };
