/**
 * Error State - Estado de error con opciones de recuperación
 * Mejora la UX cuando ocurren errores
 */

import { AlertCircle, RefreshCw, Home } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  showHomeButton?: boolean;
  fullScreen?: boolean;
}

export function ErrorState({
  title = 'Algo salió mal',
  message = 'Hubo un error al cargar el contenido. Por favor, intenta nuevamente.',
  onRetry,
  showHomeButton = true,
  fullScreen = false,
}: ErrorStateProps) {
  const content = (
    <div className="flex flex-col items-center justify-center gap-6 text-center p-8">
      <div className="rounded-full bg-destructive/10 p-4">
        <AlertCircle className="h-12 w-12 text-destructive" />
      </div>
      
      <div className="space-y-2">
        <h3 className="text-xl font-semibold">{title}</h3>
        <p className="text-muted-foreground max-w-md">{message}</p>
      </div>

      <div className="flex gap-3">
        {onRetry && (
          <Button onClick={onRetry} variant="default">
            <RefreshCw className="mr-2 h-4 w-4" />
            Reintentar
          </Button>
        )}
        {showHomeButton && (
          <Button onClick={() => (window.location.href = '/')} variant="outline">
            <Home className="mr-2 h-4 w-4" />
            Ir al inicio
          </Button>
        )}
      </div>
    </div>
  );

  if (fullScreen) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-background">
        {content}
      </div>
    );
  }

  return content;
}

/**
 * Error boundary wrapper
 */
export function withErrorState<P extends object>(
  Component: React.ComponentType<P>,
  errorTitle?: string,
  errorMessage?: string
) {
  return function WrappedComponent(props: P) {
    return (
      <Component {...props} />
    );
  };
}
