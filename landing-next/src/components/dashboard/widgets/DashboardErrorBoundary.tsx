'use client';

import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class DashboardErrorBoundary extends Component<Props, State> {
  public override state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public override componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Dashboard Widget Error:', error, errorInfo);
  }

  public override render() {
    if (this.state.hasError) {
      return (
        <div className="p-8 rounded-2xl border border-rose-900/40 bg-rose-950/20 text-center flex flex-col items-center justify-center gap-3">
          <AlertCircle className="w-10 h-10 text-rose-400" />
          <h3 className="text-white font-semibold text-base">
            {this.props.fallbackTitle || 'Error al cargar este panel'}
          </h3>
          <p className="text-slate-400 text-xs max-w-md">
            {this.state.error?.message ||
              'Ocurrió un error inesperado al renderizar los datos del dashboard.'}
          </p>
          <button
            onClick={() => this.setState({ hasError: false, error: null })}
            className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium transition-colors border border-slate-700"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Reintentar componente
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
export default DashboardErrorBoundary;
