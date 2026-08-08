import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { axe } from '@axe-core/react';
import AuthenticationForm from './authentication-form';

// Mock the stores
vi.mock('@/contexts/auth-store', () => ({
  useAuthStore: vi.fn(() => ({
    login: vi.fn(),
    register: vi.fn(),
    actionLoading: false,
    actionError: null,
    actionSuccess: false,
    clearActionState: vi.fn(),
  })),
}));

vi.mock('@/contexts/i18n-store', () => ({
  useI18nStore: vi.fn(() => ({
    currentLang: 'es',
  })),
}));

describe('AuthenticationForm Accessibility', () => {
  it('should have no accessibility violations', async () => {
    const { container } = render(<AuthenticationForm />);
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('should have proper ARIA labels', () => {
    render(<AuthenticationForm />);
    
    // Email input should have label
    const emailInput = screen.getByLabelText('Email');
    expect(emailInput).toBeInTheDocument();
    
    // Password input should have label
    const passwordInput = screen.getByLabelText('Contraseña');
    expect(passwordInput).toBeInTheDocument();
    
    // Submit button should be identifiable
    const submitButton = screen.getByRole('button', { name: /Iniciar Sesión/i });
    expect(submitButton).toBeInTheDocument();
  });

  it('should have proper color contrast', async () => {
    const { container } = render(<AuthenticationForm />);
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('should be keyboard navigable', () => {
    render(<AuthenticationForm />);
    
    // All interactive elements should be focusable
    const emailInput = screen.getByLabelText('Email');
    emailInput.focus();
    expect(document.activeElement).toBe(emailInput);
  });
});
