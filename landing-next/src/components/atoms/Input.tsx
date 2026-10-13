'use client';

import React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, prefix, suffix, ...props }, ref) => {
    return (
      <div className="flex flex-col gap-xs">
        {label && (
          <label className="text-sm font-medium text-text-primary">
            {label}
          </label>
        )}
        <div className="flex items-center gap-md p-md bg-surface border border-border-light rounded-lg focus-within:border-primary transition-colors duration-base">
          {prefix && <div className="text-text-secondary">{prefix}</div>}
          <input
            ref={ref}
            className={`flex-1 bg-transparent text-text-primary placeholder-text-disabled outline-none ${className || ''}`}
            {...props}
          />
          {suffix && <div className="text-text-secondary">{suffix}</div>}
        </div>
        {error && <p className="text-xs text-danger">{error}</p>}
      </div>
    );
  }
);

Input.displayName = 'Input';

export { Input };
