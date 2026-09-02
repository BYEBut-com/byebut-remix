import { useState, useCallback } from 'react';

export interface Toast {
  id?: string;
  title?: string;
  description?: string;
  variant?: 'default' | 'destructive';
}

interface UseToastReturn {
  toast: (props: Toast) => void;
  dismiss: (toastId?: string) => void;
}

export function useToast(): UseToastReturn {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const toast = useCallback((props: Toast) => {
    const id = props.id || Date.now().toString();
    const newToast = { ...props, id };

    setToasts((prev) => [...prev, newToast]);

    // Auto-dismiss after 3 seconds
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);

    // Log to console as fallback
    if (props.variant === 'destructive') {
      console.error(`[Toast] ${props.title}: ${props.description}`);
    } else {
      console.log(`[Toast] ${props.title}: ${props.description}`);
    }
  }, []);

  const dismiss = useCallback((toastId?: string) => {
    if (toastId) {
      setToasts((prev) => prev.filter((t) => t.id !== toastId));
    } else {
      setToasts([]);
    }
  }, []);

  return {
    toast,
    dismiss,
  };
}
