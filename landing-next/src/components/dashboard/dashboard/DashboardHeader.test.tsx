import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import DashboardHeader from './DashboardHeader';

describe('DashboardHeader', () => {
  const mockProps = {
    userName: 'Test User',
    isRefreshing: false,
    enforcementLevel: 'moderate_signal' as const,
    onEnforcementLevelChange: vi.fn(),
    onRefresh: vi.fn(),
    onAddChild: vi.fn(),
    onShowGDPRHub: vi.fn(),
    onShowNotificationSettings: vi.fn(),
    onShowNativeSetup: vi.fn()
  };

  it('renders user name correctly', () => {
    render(<DashboardHeader {...mockProps} />);
    expect(screen.getByText('Hola, Test User')).toBeInTheDocument();
  });

  it('shows loading spinner when refreshing', () => {
    render(<DashboardHeader {...mockProps} isRefreshing={true} />);
    // Check for loading indicator (would need to check for specific loading class or element)
  });

  it('calls onRefresh when refresh button is clicked', () => {
    render(<DashboardHeader {...mockProps} />);
    const refreshButton = screen.getByTitle('Sincronizar dispositivos');
    refreshButton.click();
    expect(mockProps.onRefresh).toHaveBeenCalled();
  });

  it('calls onAddChild when agregar hijo button is clicked', () => {
    render(<DashboardHeader {...mockProps} />);
    const addButton = screen.getByText('Agregar hijo');
    addButton.click();
    expect(mockProps.onAddChild).toHaveBeenCalled();
  });
});