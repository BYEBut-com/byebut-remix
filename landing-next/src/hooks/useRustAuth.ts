import { useState, useCallback } from 'react';

interface RustAuthValidation {
  isValid: boolean;
  strength: number;
  errors: string[];
  suggestions: string[];
}

interface RustAuthResponse {
  valid: boolean;
  strength_score: number;
  security_level: string;
  errors: string[];
  suggestions: string[];
}

export function useRustAuth() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rustSidecarUrl = process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || 'http://localhost:8080';

  /**
   * Validar contraseña con Rust Sidecar
   * Usa el motor de seguridad de Rust para validaciones criptográficas
   */
  const validatePassword = useCallback(
    async (password: string): Promise<RustAuthValidation> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(`${rustSidecarUrl}/api/auth/validate-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password }),
        });

        if (!response.ok) {
          throw new Error('Failed to validate password with Rust Sidecar');
        }

        const data: RustAuthResponse = await response.json();

        return {
          isValid: data.valid,
          strength: data.strength_score,
          errors: data.errors,
          suggestions: data.suggestions,
        };
      } catch (err) {
        // Fallback a validación client-side si Rust Sidecar no está disponible
        const clientValidation = validatePasswordClientSide(password);
        setError('Rust Sidecar unavailable, using client-side validation');
        return clientValidation;
      } finally {
        setIsLoading(false);
      }
    },
    [rustSidecarUrl]
  );

  /**
   * Validar email con Rust Sidecar
   */
  const validateEmail = useCallback(
    async (email: string): Promise<boolean> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(`${rustSidecarUrl}/api/auth/validate-email`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        });

        if (!response.ok) {
          throw new Error('Failed to validate email with Rust Sidecar');
        }

        const data = await response.json();
        return data.valid;
      } catch (err) {
        // Fallback a validación básica client-side
        const isValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
        setError('Rust Sidecar unavailable, using client-side validation');
        return isValid;
      } finally {
        setIsLoading(false);
      }
    },
    [rustSidecarUrl]
  );

  /**
   * Registrar usuario con Rust Sidecar
   */
  const registerWithRust = useCallback(
    async (userData: {
      email: string;
      password: string;
      fullName: string;
      userType: string;
      country: string;
    }) => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(`${rustSidecarUrl}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(userData),
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.message || 'Registration failed');
        }

        return await response.json();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Registration failed');
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [rustSidecarUrl]
  );

  return {
    validatePassword,
    validateEmail,
    registerWithRust,
    isLoading,
    error,
    clearError: () => setError(null),
  };
}

/**
 * Validación client-side fallback para passwords
 */
function validatePasswordClientSide(password: string): RustAuthValidation {
  const errors: string[] = [];
  const suggestions: string[] = [];
  let strength = 0;

  if (password.length < 8) {
    errors.push('Password must be at least 8 characters');
    suggestions.push('Add more characters');
  } else {
    strength += 25;
  }

  if (!/[A-Z]/.test(password)) {
    errors.push('Password must contain uppercase letters');
    suggestions.push('Add uppercase letters');
  } else {
    strength += 25;
  }

  if (!/[0-9]/.test(password)) {
    errors.push('Password must contain numbers');
    suggestions.push('Add numbers');
  } else {
    strength += 25;
  }

  if (!/[^A-Za-z0-9]/.test(password)) {
    errors.push('Password must contain special characters');
    suggestions.push('Add special characters');
  } else {
    strength += 25;
  }

  return {
    isValid: errors.length === 0,
    strength,
    errors,
    suggestions,
  };
}
