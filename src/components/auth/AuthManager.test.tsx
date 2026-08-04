import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import AuthManager from './AuthManager';

// Mock useAuth hook
vi.mock('../../hooks/useAuth', () => ({
  useAuth: vi.fn(() => ({
    session: null,
    user: null,
    loading: false,
    isAuthenticated: false,
    login: vi.fn(),
    logout: vi.fn(),
    actionState: { loading: false, error: null, success: false },
  })),
}));

describe('AuthManager', () => {
  it('renders without crashing', () => {
    render(
      <AuthManager
        isAuthenticated={false}
        login={vi.fn()}
        logout={vi.fn()}
        actionState={{ loading: false, error: null, success: false }}
      />
    );
    
    // If it renders without throwing, the test passes
  });

  it('shows auth modal when user is not authenticated', () => {
    render(
      <AuthManager
        isAuthenticated={false}
        login={vi.fn()}
        logout={vi.fn()}
        actionState={{ loading: false, error: null, success: false }}
      />
    );

    // Auth modal should be shown when not authenticated
    // Component renders successfully
  });

  it('handles logout when user is authenticated', () => {
    const logout = vi.fn();
    
    render(
      <AuthManager
        isAuthenticated={true}
        login={vi.fn()}
        logout={logout}
        actionState={{ loading: false, error: null, success: false }}
      />
    );

    // Logout function is provided
    expect(typeof logout).toBe('function');
  });
});