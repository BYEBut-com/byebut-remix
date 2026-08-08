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
  it('should render login form by default', () => {
    render(<AuthenticationForm />);
    expect(screen.getByText('Iniciar Sesión')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Contraseña')).toBeInTheDocument();
  });

  it('should toggle to register form', async () => {
    const user = userEvent.setup();
    render(<AuthenticationForm />);
    
    await user.click(screen.getByText('¿No tienes cuenta? Regístrate'));
    expect(screen.getByText('Registrarse')).toBeInTheDocument();
  });

  it('should show validation error for invalid email', async () => {
    const user = userEvent.setup();
    render(<AuthenticationForm />);
    
    const emailInput = screen.getByLabelText('Email');
    await user.type(emailInput, 'invalid-email');
    await user.click(screen.getByRole('button', { name: /Iniciar Sesión/i }));
    
    await waitFor(() => {
      expect(screen.getByText(/Email inválido/)).toBeInTheDocument();
    });
  });

  it('should show validation error for short password', async () => {
    const user = userEvent.setup();
    render(<AuthenticationForm />);
    
    const passwordInput = screen.getByLabelText('Contraseña');
    await user.type(passwordInput, '123');
    await user.click(screen.getByRole('button', { name: /Iniciar Sesión/i }));
    
    await waitFor(() => {
      expect(screen.getByText(/Mínimo 8 caracteres/)).toBeInTheDocument();
    });
  });

  it('should select user type in register mode', async () => {
    const user = userEvent.setup();
    render(<AuthenticationForm />);
    
    await user.click(screen.getByText('¿No tienes cuenta? Regístrate'));
    
    const enterpriseButton = screen.getByText('Empresa');
    await user.click(enterpriseButton);
    
    expect(enterpriseButton).toHaveClass(/bg-gradient-to-br/);
  });
});
