import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import DashboardHeader from './DashboardHeader';

// Mock theme context
vi.mock('@/contexts/context-theme', () => ({
  useContextTheme: vi.fn(() => ({
    config: {
      terminology: 'parental',
      option: {
        palette: 'blue',
        icon: 'Shield',
        label: 'Parental',
      },
    },
    setConfig: vi.fn(),
  })),
}));

// Mock next-intl
vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
}));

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
    onShowNativeSetup: vi.fn(),
  };

  it('renders user name correctly', () => {
    render(<DashboardHeader {...mockProps} />);
    // Since useTranslations is mocked to return the key, expect the key text
    expect(screen.getByText('dashboard.welcome, Test User')).toBeInTheDocument();
  });

  it('shows loading spinner when refreshing', () => {
    render(<DashboardHeader {...mockProps} isRefreshing={true} />);
    // Loading spinner is rendered via RefreshCw with animate-spin class; check for it
    const spinner = screen.getByTestId('refresh-spinner');
    expect(spinner).toBeInTheDocument();
  });

  it('calls onRefresh when refresh button is clicked', () => {
    render(<DashboardHeader {...mockProps} />);
    const refreshButton = screen.getByTitle('Sincronizar');
    refreshButton.click();
    expect(mockProps.onRefresh).toHaveBeenCalled();
  });

  it('calls onAddChild when agregar hijo button is clicked', () => {
    render(<DashboardHeader {...mockProps} />);
    const addButton = screen.getByText('Agregar colaborador');
    addButton.click();
    expect(mockProps.onAddChild).toHaveBeenCalled();
  });
});
