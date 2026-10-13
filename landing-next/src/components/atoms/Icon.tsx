'use client';

import React from 'react';
import { LucideIcon } from 'lucide-react';
import { cva, type VariantProps } from 'class-variance-authority';

const iconVariants = cva('', {
  variants: {
    size: {
      xs: 'w-3 h-3',
      sm: 'w-4 h-4',
      md: 'w-5 h-5',
      lg: 'w-6 h-6',
      xl: 'w-8 h-8',
    },
    color: {
      inherit: 'text-current',
      primary: 'text-primary',
      accent: 'text-accent',
      success: 'text-success',
      warning: 'text-warning',
      danger: 'text-danger',
      info: 'text-info',
      muted: 'text-text-secondary',
    },
  },
  defaultVariants: {
    size: 'md',
    color: 'inherit',
  },
});

export interface IconProps extends VariantProps<typeof iconVariants> {
  icon: LucideIcon;
  animated?: boolean;
  className?: string;
}

const Icon = React.forwardRef<HTMLDivElement, IconProps>(
  ({ icon: LucideIcon, size, color, animated = false, className }, ref) => {
    return (
      <div
        ref={ref}
        className={`${iconVariants({ size, color, className })} ${animated ? 'animate-spin' : ''}`}
      >
        <LucideIcon className="w-full h-full" />
      </div>
    );
  }
);

Icon.displayName = 'Icon';

export { Icon, iconVariants };
