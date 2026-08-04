import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import CurfewManager from './CurfewManager';

// Mock WebSocket hook
vi.mock('../../lib/websocketClient', () => ({
  useWebSocket: vi.fn(() => ({
    connectionStatus: 'disconnected',
    clientId: null,
    requestCurfewStatus: vi.fn(),
    completeHabit: vi.fn(),
    calculateXp: vi.fn(),
    calculateCo2Savings: vi.fn(),
    subscribeToCurfewUpdates: vi.fn(),
    subscribeToHabitUpdates: vi.fn(),
    subscribeToXpUpdates: vi.fn(),
    unsubscribeFromUpdates: vi.fn(),
  })),
}));

describe('CurfewManager', () => {
  it('renders without crashing', () => {
    render(
      <CurfewManager
        wsStatus="disconnected"
        subscribeToCurfewUpdates={vi.fn()}
        unsubscribeFromUpdates={vi.fn()}
        userId={undefined}
      />
    );
    
    // If it renders without throwing, the test passes
  });

  it('subscribes to curfew updates when userId is provided and connected', () => {
    const subscribeToCurfewUpdates = vi.fn();
    
    render(
      <CurfewManager
        wsStatus="connected"
        subscribeToCurfewUpdates={subscribeToCurfewUpdates}
        unsubscribeFromUpdates={vi.fn()}
        userId="user-123"
      />
    );

    // Subscribe should be called when connected and userId exists
    expect(subscribeToCurfewUpdates).toHaveBeenCalledWith('user-123');
  });

  it('does not subscribe when userId is not provided', () => {
    const subscribeToCurfewUpdates = vi.fn();
    
    render(
      <CurfewManager
        wsStatus="connected"
        subscribeToCurfewUpdates={subscribeToCurfewUpdates}
        unsubscribeFromUpdates={vi.fn()}
        userId={undefined}
      />
    );

    expect(subscribeToCurfewUpdates).not.toHaveBeenCalled();
  });

  it('does not subscribe when WebSocket is not connected', () => {
    const subscribeToCurfewUpdates = vi.fn();
    
    render(
      <CurfewManager
        wsStatus="disconnected"
        subscribeToCurfewUpdates={subscribeToCurfewUpdates}
        unsubscribeFromUpdates={vi.fn()}
        userId="user-123"
      />
    );

    expect(subscribeToCurfewUpdates).not.toHaveBeenCalled();
  });
});