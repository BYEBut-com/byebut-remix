/**
 * ErrorBoundary.tsx
 * React error boundary wrapper for dashboard sections
 */

'use client';

import React from 'react';
import ErrorAlert from './ErrorAlert';
import { COLORS } from '@/lib/design-system-v2';

export interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: (error: Error, retry: () => void) => React.ReactNode;
  onError?: (error: Error) => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export default class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  State
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info);
    this.props.onError?.(error);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError && this.state.error) {
      return (
        this.props.fallback ? (
          this.props.fallback(this.state.error, this.handleRetry)
        ) : (
          <div style={{ padding: '20px', backgroundColor: COLORS.lightGray, borderRadius: '8px' }}>
            <ErrorAlert
              title="Something went wrong"
              message={this.state.error.message}
              onRetry={this.handleRetry}
              severity="error"
            />
          </div>
        )
      );
    }

    return this.props.children;
  }
}