import React from 'react';

export type SpinnerSize = 'sm' | 'md' | 'lg' | 'xl';

interface SpinnerProps {
  size?: SpinnerSize;
  className?: string;
  label?: string;
}

/**
 * Spinner Component
 * 
 * Branded loading spinner with ByeBut colors.
 * Supports 4 sizes: sm (16px), md (32px), lg (48px), xl (64px)
 * 
 * @example
 * <Spinner size="md" label="Loading..." />
 */
export const Spinner: React.FC<SpinnerProps> = ({ 
  size = 'md', 
  className = '',
  label 
}) => {
  const sizeClasses = {
    sm: 'w-4 h-4',
    md: 'w-8 h-8',
    lg: 'w-12 h-12',
    xl: 'w-16 h-16',
  };
  
  return (
    <div className="flex flex-col items-center justify-center gap-3">
      <svg
        className={`animate-spin text-accent ${sizeClasses[size]} ${className}`}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="status"
        aria-label={label || 'Loading'}
      >
        <circle
          className="opacity-25"
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="4"
        />
        <path
          className="opacity-75"
          fill="currentColor"
          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
        />
      </svg>
      {label && (
        <p className="text-sm text-gray-600 dark:text-gray-400 animate-pulse">
          {label}
        </p>
      )}
    </div>
  );
};

/**
 * FullPageSpinner - Spinner that covers the entire viewport
 */
export const FullPageSpinner: React.FC<{ label?: string }> = ({ label }) => (
  <div className="fixed inset-0 flex items-center justify-center bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm z-50">
    <Spinner size="xl" label={label} />
  </div>
);
