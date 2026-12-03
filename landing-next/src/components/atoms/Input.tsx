'use client';

import React from 'react';

export interface InputProps {
  className?: string;
  label?: string;
  error?: string;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
  ref?: React.Ref<HTMLInputElement>;
  type?: string;
  placeholder?: string;
  value?: string | number | readonly string[];
  onChange?: React.ChangeEventHandler<HTMLInputElement>;
  disabled?: boolean;
  name?: string;
  id?: string;
  autoComplete?: string;
  required?: boolean;
  readOnly?: boolean;
  maxLength?: number;
  minLength?: number;
  pattern?: string;
  title?: string;
  [key: string]: any;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, prefix, suffix, id, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    return (
      <div className="flex flex-col gap-xs">
        {label && (
          <label htmlFor={inputId} className="text-sm font-medium text-text-primary">
            {label}
          </label>
        )}
        <div className="flex items-center gap-md p-md bg-surface border border-border-light rounded-lg focus-within:border-primary transition-colors duration-base">
          {prefix && <div className="text-text-secondary">{prefix}</div>}
          <input
            ref={ref}
            id={inputId}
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
