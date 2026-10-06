import { CheckCircle, AlertTriangle } from 'lucide-react';

interface ToastNotificationProps {
  message: string;
  type: 'success' | 'error';
  onClose: () => void;
}

export default function ToastNotification({ message, type, onClose }: ToastNotificationProps) {
  return (
    <div
      className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-xl border shadow-lg animate-fadeInRight max-w-md
        ${
          type === 'success'
            ? 'bg-emerald-50/90 border-emerald-500/40 text-emerald-700 dark:bg-emerald-950/90 dark:border-emerald-500/40 dark:text-emerald-200'
            : 'bg-danger-50/90 border-danger-500/40 text-danger-700 dark:bg-danger-950/90 dark:border-danger-500/40 dark:text-danger-200'
        }`}
    >
      <div className="flex items-center gap-2">
        {type === 'success' ? (
          <CheckCircle className="w-4 h-4 text-brand-teal-500" />
        ) : (
          <AlertTriangle className="w-4 h-4" />
        )}
        {message}
      </div>
    </div>
  );
}
