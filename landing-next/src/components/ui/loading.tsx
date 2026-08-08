import { Suspense } from 'react';
import { Loader2 } from 'lucide-react';

interface LoadingProps {
  size?: 'sm' | 'md' | 'lg';
  text?: string;
}

export function Loading({ size = 'md', text }: LoadingProps) {
  const sizeClasses = {
    sm: 'w-4 h-4',
    md: 'w-8 h-8',
    lg: 'w-12 h-12',
  };

  return (
    <div className="flex flex-col items-center justify-center p-8">
      <Loader2 className={`animate-spin text-emerald-600 ${sizeClasses[size]}`} />
      {text && <p className="mt-4 text-slate-600 dark:text-slate-400 text-sm">{text}</p>}
    </div>
  );
}

export function SuspenseLoading({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<Loading text="Cargando..." />}>
      {children}
    </Suspense>
  );
}
