'use client';

import { useSyncExternalStore, useCallback } from 'react';

export interface Toast {
  id: string;
  title?: string;
  description?: string;
  variant?: 'default' | 'destructive';
}

type ToastInput = Omit<Toast, 'id'> & { id?: string };

interface UseToastReturn {
  toast: (props: ToastInput) => void;
  dismiss: (toastId?: string) => void;
}

/**
 * Store module-level: antes cada useToast() tenía su propio estado interno
 * y ningún Toaster podía ver los toasts de otros componentes — el feedback
 * nunca se renderizaba. Ahora hay una sola lista compartida suscripta vía
 * useSyncExternalStore; montar <Toaster/> una vez en el root layout
 * alcanza para mostrar todos los toasts de la app.
 */
let toasts: Toast[] = [];
const listeners = new Set<() => void>();
let toastCounter = 0;

const EMPTY: Toast[] = [];

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): Toast[] {
  return toasts;
}

function getServerSnapshot(): Toast[] {
  return EMPTY;
}

export function dismissToast(toastId?: string) {
  if (toastId) {
    toasts = toasts.filter((t) => t.id !== toastId);
  } else {
    toasts = [];
  }
  emit();
}

export function useToast(): UseToastReturn {
  const toast = useCallback((props: ToastInput) => {
    const id = props.id || `toast-${++toastCounter}-${Date.now()}`;
    toasts = [...toasts.filter((t) => t.id !== id), { ...props, id }];
    emit();

    // Auto-dismiss: los destructivos duran más (el usuario necesita leerlos).
    const ttl = props.variant === 'destructive' ? 8000 : 5000;
    setTimeout(() => dismissToast(id), ttl);

    // Fallback a consola: tests e2e y logs dependen de este output.
    if (props.variant === 'destructive') {
      console.error(`[Toast] ${props.title}: ${props.description}`);
    } else {
      console.log(`[Toast] ${props.title}: ${props.description}`);
    }
  }, []);

  const dismiss = useCallback((toastId?: string) => {
    dismissToast(toastId);
  }, []);

  return { toast, dismiss };
}

/**
 * Lista viva de toasts para el componente <Toaster/>.
 */
export function useToasts(): Toast[] {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
