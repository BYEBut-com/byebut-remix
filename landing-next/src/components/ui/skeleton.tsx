import React from 'react';

interface SkeletonProps {
  className?: string;
  width?: string | number;
  height?: string | number;
  circle?: boolean;
}

/**
 * Skeleton Component
 *
 * Placeholder loading state with pulse animation.
 * Automatically adapts to dark/light theme.
 *
 * @example
 * <Skeleton className="h-4 w-3/4" />
 * <Skeleton circle width={40} height={40} />
 */
export const Skeleton: React.FC<SkeletonProps> = ({
  className = '',
  width,
  height,
  circle = false,
}) => {
  const style: React.CSSProperties = {};
  if (width) style.width = typeof width === 'number' ? `${width}px` : width;
  if (height) style.height = typeof height === 'number' ? `${height}px` : height;

  return (
    <div
      className={`animate-pulse bg-gray-200 dark:bg-gray-700 ${circle ? 'rounded-full' : 'rounded'} ${className}`}
      style={style}
      role="status"
      aria-label="Loading..."
    />
  );
};

/**
 * SkeletonCard - Pre-configured skeleton for card layouts
 */
export const SkeletonCard: React.FC = () => (
  <div className="border border-zinc-800 dark:border-gray-700 rounded-lg p-6 space-y-4">
    <Skeleton className="h-6 w-3/4" />
    <Skeleton className="h-4 w-1/2" />
    <Skeleton className="h-24 w-full" />
    <div className="flex gap-2">
      <Skeleton className="h-10 w-20" />
      <Skeleton className="h-10 w-20" />
    </div>
  </div>
);

/**
 * SkeletonText - Multiple lines of skeleton text
 */
export const SkeletonText: React.FC<{ lines?: number }> = ({ lines = 3 }) => (
  <div className="space-y-2">
    {Array.from({ length: lines }).map((_, i) => (
      <Skeleton key={i} className={`h-4 ${i === lines - 1 ? 'w-2/3' : 'w-full'}`} />
    ))}
  </div>
);

/**
 * SkeletonAvatar - Circular skeleton for avatars
 */
export const SkeletonAvatar: React.FC<{ size?: number }> = ({ size = 40 }) => (
  <Skeleton circle width={size} height={size} />
);

/**
 * SkeletonTable - Skeleton for table layouts
 */
export const SkeletonTable: React.FC<{ rows?: number; cols?: number }> = ({
  rows = 5,
  cols = 4,
}) => (
  <div className="space-y-3">
    {/* Header */}
    <div className="flex gap-4 pb-3 border-b border-zinc-800 dark:border-gray-700">
      {Array.from({ length: cols }).map((_, i) => (
        <Skeleton key={`header-${i}`} className="h-4 flex-1" />
      ))}
    </div>
    {/* Rows */}
    {Array.from({ length: rows }).map((_, rowIdx) => (
      <div key={`row-${rowIdx}`} className="flex gap-4">
        {Array.from({ length: cols }).map((_, colIdx) => (
          <Skeleton key={`cell-${rowIdx}-${colIdx}`} className="h-6 flex-1" />
        ))}
      </div>
    ))}
  </div>
);

/**
 * DeviceCardSkeleton - Placeholder for child device cards in dashboard lists
 */
export const DeviceCardSkeleton: React.FC = () => (
  <div className="bg-zinc-900 dark:bg-gray-800 rounded-2xl border border-zinc-800 dark:border-gray-700 p-5 space-y-4">
    <div className="flex items-center gap-4">
      <Skeleton circle width={48} height={48} />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3 w-1/3" />
      </div>
    </div>
    <div className="space-y-2">
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-4/5" />
    </div>
    <div className="flex gap-2">
      <Skeleton className="h-8 flex-1 rounded-xl" />
      <Skeleton className="h-8 flex-1 rounded-xl" />
    </div>
  </div>
);
