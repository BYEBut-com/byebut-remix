'use client';

import React, { createContext, useContext, useState, ReactNode, useMemo, useCallback } from 'react';
import { X, CheckCircle, XCircle, Info } from 'lucide-react';

const TOAST_LIMIT = 5;
const TOAST_REMOVE_DELAY = 5000;

type ToastVariant = 'info' | 'success' | 'error' | 'destructive';

interface ToastProps {
  id: string;
  title: string;
  description?: React.ReactNode;
  variant?: ToastVariant;
}

interface ToastContextType {
  toasts: ToastProps[];
  toast: (props: Omit<ToastProps, 'id'>) => void;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextType | null>(null);

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};

export const ToastProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastProps[]>([]);

  const toast = useCallback((props: Omit<ToastProps, 'id'>) => {
    const id = Date.now().toString() + Math.random().toString();
    const newToast: ToastProps = { ...props, id };

    setToasts(prev => [newToast, ...prev].slice(0, TOAST_LIMIT));

    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, TOAST_REMOVE_DELAY);
  }, []);

  const dismiss = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const value = useMemo(() => ({ toasts, toast, dismiss }), [toasts, toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
    </ToastContext.Provider>
  );
};

const ToastIcon: React.FC<{ variant: ToastVariant }> = ({ variant }) => {
    const iconClasses = "h-5 w-5";
    switch(variant) {
        case 'success': return <CheckCircle className={`${iconClasses} text-emerald-500`} />;
        case 'error':
        case 'destructive': return <XCircle className={`${iconClasses} text-red-500`} />;
        case 'info':
        default:
            return <Info className={`${iconClasses} text-blue-500`} />;
    }
}

export const Toaster: React.FC = () => {
  const { toasts, dismiss } = useToast();

  if (!toasts.length) return null;

  return (
    <div className="fixed top-0 right-0 z-[100] p-4 w-full max-w-sm">
      <div className="flex flex-col gap-3">
        {toasts.map(({ id, title, description, variant = 'info' }) => (
          <div
            key={id}
            role="status"
            aria-live="polite"
            className="
              relative flex items-start w-full p-4 pr-10
              border rounded-lg shadow-lg
              bg-zinc-900/80 border-zinc-800 backdrop-blur-md
              animate-enter-from-top
            "
          >
            <div className="shrink-0 mr-3 mt-0.5">
                <ToastIcon variant={variant} />
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-white">{title}</p>
              {description && (
                <div className="mt-1 text-sm text-muted-foreground">{description}</div>
              )}
            </div>
            <button
              onClick={() => dismiss(id)}
              className="absolute top-3 right-3 p-1 rounded-md text-zinc-500 hover:text-white transition-colors"
            >
              <X className="h-4 w-4" />
              <span className="sr-only">Dismiss</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
