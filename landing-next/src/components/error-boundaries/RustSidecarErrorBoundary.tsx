'use client';

import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, WifiOff, Bug } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  onRetry?: () => void;
  componentName?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  retryCount: number;
}

/**
 * Error Boundary para componentes que dependen del Rust Sidecar
 * 
 * Maneja graceful degradation cuando el sidecar está unavailable:
 * - Muestra UI de fallback clara
 * - Ofrece retry con límite
 * - Distingue entre tipos de error (unavailable, timeout, degraded)
 */
export class RustSidecarErrorBoundary extends Component<Props, State> {
  private maxRetries = 3;

  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      retryCount: 0,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return {
      hasError: true,
      error,
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    this.setState({
      errorInfo,
    });

    // Log error para debugging
    console.error('[RustSidecarErrorBoundary] Error caught:', error);
    console.error('[RustSidecarErrorBoundary] Component stack:', errorInfo.componentStack);

    // Enviar a error monitoring si está configurado
    if (typeof window !== 'undefined' && (window as any).Sentry) {
      (window as any).Sentry.captureException(error, {
        tags: {
          component: this.props.componentName || 'Unknown',
          errorType: 'rust-sidecar',
        },
        extra: {
          componentStack: errorInfo.componentStack,
        },
      });
    }
  }

  handleRetry = () => {
    const { retryCount } = this.state;
    
    if (retryCount < this.maxRetries) {
      this.setState({
        hasError: false,
        error: null,
        errorInfo: null,
        retryCount: retryCount + 1,
      });
    }
  };

  getErrorType(): 'unavailable' | 'timeout' | 'degraded' | 'unknown' {
    const { error } = this.state;
    if (!error) return 'unknown';

    const message = error.message.toLowerCase();
    
    if (message.includes('unavailable') || message.includes('network') || message.includes('econnrefused')) {
      return 'unavailable';
    }
    if (message.includes('timeout') || message.includes('timed out')) {
      return 'timeout';
    }
    if (message.includes('degraded') || message.includes('partial')) {
      return 'degraded';
    }
    
    return 'unknown';
  }

  getErrorIcon() {
    const errorType = this.getErrorType();
    
    switch (errorType) {
      case 'unavailable':
        return <WifiOff className="w-8 h-8 text-red-500" />;
      case 'timeout':
        return <RefreshCw className="w-8 h-8 text-amber-500" />;
      case 'degraded':
        return <AlertTriangle className="w-8 h-8 text-orange-500" />;
      default:
        return <Bug className="w-8 h-8 text-slate-500" />;
    }
  }

  getErrorMessage(): string {
    const errorType = this.getErrorType();
    const { componentName } = this.props;
    
    const messages = {
      unavailable: `El servicio inteligente no está disponible temporalmente. Por favor intenta más tarde.`,
      timeout: `La solicitud tomó demasiado tiempo. Verifica tu conexión e intenta nuevamente.`,
      degraded: `El servicio está funcionando con capacidad reducida. Algunas funciones pueden no estar disponibles.`,
      unknown: `Ocurrió un error inesperado en ${componentName || 'este componente'}.`,
    };
    
    return messages[errorType];
  }

  render() {
    const { hasError, error, retryCount } = this.state;
    const { children, fallback, componentName } = this.props;

    if (!hasError) {
      return children;
    }

    // Si hay un fallback personalizado, usarlo
    if (fallback) {
      return fallback;
    }

    // Renderizar UI de error por defecto
    const errorType = this.getErrorType();
    const canRetry = retryCount < this.maxRetries;

    return (
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center">
        <div className="flex justify-center mb-4">
          {this.getErrorIcon()}
        </div>
        
        <h3 className="text-lg font-semibold text-slate-900 mb-2">
          Servicio Temporalmente Indisponible
        </h3>
        
        <p className="text-sm text-slate-600 mb-4">
          {this.getErrorMessage()}
        </p>

        {error && process.env.NODE_ENV === 'development' && (
          <details className="mb-4 text-left">
            <summary className="text-xs font-mono text-slate-500 cursor-pointer">
              Error details (dev only)
            </summary>
            <pre className="mt-2 text-xs bg-red-50 text-red-900 p-2 rounded overflow-auto max-h-32">
              {error.message}
              {this.state.errorInfo?.componentStack && (
                <>{this.state.errorInfo.componentStack}</>
              )}
            </pre>
          </details>
        )}

        {canRetry && (
          <button
            onClick={this.handleRetry}
            className="inline-flex items-center gap-2 px-4 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600 transition-colors text-sm font-semibold"
          >
            <RefreshCw className="w-4 h-4" />
            Reintentar ({this.maxRetries - retryCount} intentos restantes)
          </button>
        )}

        {!canRetry && (
          <p className="text-xs text-slate-500 mt-2">
            Has alcanzado el máximo de reintentos. Por favor recarga la página.
          </p>
        )}
      </div>
    );
  }
}
