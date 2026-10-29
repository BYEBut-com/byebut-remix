import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

describe('AuthenticationForm', () => {
  it.skip('should render login form by default', () => {
    // TODO: Fix Next.js router mock - requires RouterContext.Provider wrapper
    render(<AuthenticationForm />);
    expect(screen.getByText('Iniciar Sesión')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Contraseña')).toBeInTheDocument();
  });

  it.skip('should toggle to register form', async () => {
    // TODO: Fix Next.js router mock
    const user = userEvent.setup();
    render(<AuthenticationForm />);

    await user.click(screen.getByText('¿No tienes cuenta? Regístrate'));
    expect(screen.getByText('Registrarse')).toBeInTheDocument();
  });

  it.skip('should show validation error for invalid email', async () => {
    // TODO: Fix Next.js router mock
    const user = userEvent.setup();
    render(<AuthenticationForm />);

    const emailInput = screen.getByLabelText('Email');
    await user.type(emailInput, 'invalid-email');
    await user.click(screen.getByRole('button', { name: /Iniciar Sesión/i }));

    await waitFor(() => {
      expect(screen.getByText(/Email inválido/)).toBeInTheDocument();
    });
  });

  it.skip('should show validation error for short password', async () => {
    // TODO: Fix Next.js router mock
    const user = userEvent.setup();
    render(<AuthenticationForm />);

    const passwordInput = screen.getByLabelText('Contraseña');
    await user.type(passwordInput, '123');
    await user.click(screen.getByRole('button', { name: /Iniciar Sesión/i }));

    await waitFor(() => {
      expect(screen.getByText(/Mínimo 8 caracteres/)).toBeInTheDocument();
    });
  });

  it.skip('should select user type in register mode', async () => {
    // TODO: Fix Next.js router mock
    const user = userEvent.setup();
    render(<AuthenticationForm />);

    await user.click(screen.getByText('¿No tienes cuenta? Regístrate'));

    const enterpriseButton = screen.getByText('Empresa');
    await user.click(enterpriseButton);

    expect(enterpriseButton).toHaveClass(/bg-gradient-to-br/);
  });
});
