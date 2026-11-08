import React from 'react';

interface ProgressBarProps {
  progress: number; // 0-100
  className?: string;
  showLabel?: boolean;
  size?: 'sm' | 'md' | 'lg';
  color?: 'accent' | 'success' | 'warning' | 'error';
  animated?: boolean;
}

/**
 * ProgressBar Component
 *
 * Visual progress indicator with smooth animations.
 *
 * @param progress - Progress value (0-100)
 * @param showLabel - Display percentage label
 * @param size - Bar height (sm: 1.5px, md: 2.5px, lg: 4px)
 * @param color - Progress bar color theme
 * @param animated - Add stripe animation effect
 *
 * @example
 * <ProgressBar progress={75} showLabel animated />
 */
export const ProgressBar: React.FC<ProgressBarProps> = ({
  progress,
  className = '',
  showLabel = false,
  size = 'md',
  color = 'accent',
  animated = false,
}) => {
  // Clamp progress between 0 and 100
  const clampedProgress = Math.min(Math.max(progress, 0), 100);

  const sizeClasses = {
    sm: 'h-1.5',
    md: 'h-2.5',
    lg: 'h-4',
  };

  const colorClasses = {
    accent: 'bg-accent',
    success: 'bg-green-500',
    warning: 'bg-yellow-500',
    error: 'bg-red-500',
  };

  return (
    <div className={`w-full ${className}`}>
      <div
        className={`w-full bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden ${sizeClasses[size]}`}
      >
        <div
          className={`
            ${colorClasses[color]} 
            ${sizeClasses[size]} 
            rounded-full 
            transition-all 
            duration-500 
            ease-out
            ${animated ? 'animate-progress-stripes' : ''}
          `}
          style={{
            width: `${clampedProgress}%`,
            backgroundImage: animated
              ? 'linear-gradient(45deg, rgba(255,255,255,.2) 25%, transparent 25%, transparent 50%, rgba(255,255,255,.2) 50%, rgba(255,255,255,.2) 75%, transparent 75%, transparent)'
              : undefined,
            backgroundSize: animated ? '1rem 1rem' : undefined,
          }}
          role="progressbar"
          aria-valuenow={clampedProgress}
          aria-valuemin={0}
          aria-valuemax={100}
        />
      </div>
      {showLabel && (
        <p className="text-sm text-gray-600 dark:text-gray-400 mt-2 text-right font-medium">
          {clampedProgress}%
        </p>
      )}
    </div>
  );
};

/**
 * CircularProgress - Circular progress indicator
 */
export const CircularProgress: React.FC<{
  progress: number;
  size?: number;
  strokeWidth?: number;
  showLabel?: boolean;
}> = ({ progress, size = 120, strokeWidth = 8, showLabel = true }) => {
  const clampedProgress = Math.min(Math.max(progress, 0), 100);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clampedProgress / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width={size} height={size} className="transform -rotate-90">
        {/* Background circle */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-gray-200 dark:text-gray-700"
        />
        {/* Progress circle */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="text-accent transition-all duration-500 ease-out"
        />
      </svg>
      {showLabel && (
        <span className="absolute text-xl font-bold text-gray-900 dark:text-white">
          {clampedProgress}%
        </span>
      )}
    </div>
  );
};
