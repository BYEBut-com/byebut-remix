import { useState, useCallback } from 'react';

interface ToastMessage {
  message: string;
  type: 'success' | 'error';
}

interface UseToastNotificationsReturn {
  toast: ToastMessage | null;
  showToast: (message: string, type: 'success' | 'error') => void;
  hideToast: () => void;
}

export function useToastNotifications(): UseToastNotificationsReturn {
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error') => {
    setToast({ message, type });
    // Auto-hide after 3.5 seconds
    setTimeout(() => {
      setToast(null);
    }, 3500);
  }, []);

  const hideToast = useCallback(() => {
    setToast(null);
  }, []);

  return {
    toast,
    showToast,
    hideToast,
  };
}
