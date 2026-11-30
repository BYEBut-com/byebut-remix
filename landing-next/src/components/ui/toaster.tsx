'use client';

import { useToasts, dismissToast, type Toast } from '@/hooks/use-toast';

function ToastCard({ toast }: { toast: Toast }) {
  const destructive = toast.variant === 'destructive';
  return (
    <div
      role={destructive ? 'alert' : 'status'}
      className={`pointer-events-auto w-full max-w-sm rounded-lg border px-4 py-3 shadow-lg backdrop-blur-sm transition-all ${
        destructive
          ? 'border-red-500/40 bg-red-950/90 text-red-50'
          : 'border-emerald-500/30 bg-zinc-900/90 text-zinc-50'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {toast.title && <p className="text-sm font-semibold leading-tight">{toast.title}</p>}
          {toast.description && (
            <p className="mt-0.5 text-xs leading-snug opacity-80">{toast.description}</p>
          )}
        </div>
        <button
          type="button"
          aria-label="Cerrar notificación"
          onClick={() => dismissToast(toast.id)}
          className="shrink-0 rounded p-0.5 text-current opacity-60 transition-opacity hover:opacity-100"
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
            <path
              d="M1 1l12 12M13 1L1 13"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
    </div>
  );
}

/**
 * Montar UNA vez en el root layout. Renderiza los toasts del store
 * compartido de use-toast.ts (antes era un stub sin renderer — ningún
 * toast de la app era visible).
 */
export function Toaster() {
  const toasts = useToasts();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-4 right-4 z-[10000] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
    >
      {toasts.map((t) => (
        <ToastCard key={t.id} toast={t} />
      ))}
    </div>
  );
}
