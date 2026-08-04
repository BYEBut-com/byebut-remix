import { motion } from 'motion/react';

interface SkeletonProps {
  className?: string;
  variant?: 'card' | 'text' | 'avatar' | 'button' | 'list-item';
  width?: string;
  height?: string;
  lines?: number;
}

export default function Skeleton({ 
  className = '', 
  variant = 'text',
  width,
  height,
  lines = 1
}: SkeletonProps) {
  const baseStyles = "bg-muted-200/50 dark:bg-muted-800/50 rounded-lg overflow-hidden relative";
  
  const variantStyles = {
    card: "rounded-xl h-32",
    text: "h-4 rounded-md",
    avatar: "w-10 h-10 rounded-full",
    button: "h-10 rounded-lg w-24",
    'list-item': "h-16 rounded-lg"
  };

  const style = {
    width: width || undefined,
    height: height || undefined
  };

  return (
    <div className={`${baseStyles} ${variantStyles[variant]} ${className}`} style={style}>
      <motion.div
        className="absolute inset-0 bg-gradient-to-r from-transparent via-brand-teal-300/30 to-transparent dark:via-brand-teal-700/30"
        animate={{
          x: ['-100%', '100%']
        }}
        transition={{
          duration: 1.5,
          repeat: Infinity,
          ease: 'linear'
        }}
      />
    </div>
  );
}

// Pre-built skeleton components for common use cases
export function DeviceCardSkeleton() {
  return (
    <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 space-y-3">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <Skeleton variant="avatar" />
          <div className="space-y-2">
            <Skeleton variant="text" width="120px" />
            <Skeleton variant="text" width="80px" height="12px" />
          </div>
        </div>
        <Skeleton variant="button" width="60px" />
      </div>
      <div className="flex gap-2 mt-2">
        <Skeleton variant="button" width="70px" height="24px" />
        <Skeleton variant="button" width="70px" height="24px" />
      </div>
    </div>
  );
}

export function SwarmDecisionSkeleton() {
  return (
    <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Skeleton variant="avatar" />
          <Skeleton variant="text" width="150px" />
        </div>
        <Skeleton variant="button" width="80px" />
      </div>
      <div className="space-y-2">
        <Skeleton variant="text" width="100%" />
        <Skeleton variant="text" width="80%" />
        <Skeleton variant="text" width="60%" />
      </div>
      <div className="flex gap-2 mt-4">
        <Skeleton variant="button" width="100px" />
        <Skeleton variant="button" width="100px" />
      </div>
    </div>
  );
}

export function MetricsSkeleton() {
  return (
    <div className="grid grid-cols-3 gap-4">
      {[1, 2, 3].map((i) => (
        <div key={i} className="bg-slate-900/60 border border-slate-800 rounded-xl p-4">
          <Skeleton variant="text" width="60px" height="16px" />
          <Skeleton variant="text" width="80px" height="24px" className="mt-2" />
        </div>
      ))}
    </div>
  );
}

export function ActivityLogSkeleton() {
  return (
    <div className="space-y-3">
      {[1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-3 p-3 bg-slate-900/60 border border-slate-800 rounded-lg">
          <Skeleton variant="avatar" />
          <div className="flex-1 space-y-2">
            <Skeleton variant="text" width="70%" />
            <Skeleton variant="text" width="40%" height="12px" />
          </div>
        </div>
      ))}
    </div>
  );
}