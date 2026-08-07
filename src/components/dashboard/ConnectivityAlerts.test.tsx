import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ConnectivityAlerts from './ConnectivityAlerts';

describe('ConnectivityAlerts', () => {
  const mockProps = {
    sidecarDown: false,
    sidecarDownTimestamp: null,
    connectivityAlerts: [],
    onDismissAlert: vi.fn(),
    onRetrySwarm: vi.fn()
  };

  it('renders nothing when sidecar is up and no alerts', () => {
    const { container } = render(<ConnectivityAlerts {...mockProps} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders sidecar down warning when sidecarDown is true', () => {
    render(<ConnectivityAlerts {...mockProps} sidecarDown={true} />);
    expect(screen.getByText('Sistema temporalmente no disponible')).toBeInTheDocument();
    expect(screen.getByText('Conexión perdida')).toBeInTheDocument();
  });

  it('renders connectivity alerts when alerts exist', () => {
    render(
      <ConnectivityAlerts 
        {...mockProps} 
        connectivityAlerts={['Device A está desconectado']} 
      />
    );
    expect(screen.getByText('Device A está desconectado')).toBeInTheDocument();
  });

  it('calls onDismissAlert when alert is dismissed', () => {
    render(
      <ConnectivityAlerts 
        {...mockProps} 
        connectivityAlerts={['Device A está desconectado']} 
      />
    );
    const dismissButton = screen.getByText('✕');
    fireEvent.click(dismissButton);
    expect(mockProps.onDismissAlert).toHaveBeenCalledWith('Device A está desconectado');
  });

  it('calls onRetrySwarm when retry button is clicked', () => {
    render(<ConnectivityAlerts {...mockProps} sidecarDown={true} />);
    const retryButton = screen.getByText('Reintentar');
    fireEvent.click(retryButton);
    expect(mockProps.onRetrySwarm).toHaveBeenCalled();
  });

  it('displays downtime when sidecarDownTimestamp is provided', () => {
    const timestamp = new Date();
    timestamp.setMinutes(timestamp.getMinutes() - 5); // 5 minutes ago
    render(
      <ConnectivityAlerts 
        {...mockProps} 
        sidecarDown={true} 
        sidecarDownTimestamp={timestamp} 
      />
    );
    expect(screen.getByText(/5m/)).toBeInTheDocument();
  });
});