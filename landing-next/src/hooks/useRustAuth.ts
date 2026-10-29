import { useState, useCallback } from 'react';

interface RustAuthValidation {
  available: false;
  isValid: false;
  strength: 0;
  errors: string[];
  suggestions: string[];
}

const RUST_AUTH_UNAVAILABLE = 'Rust auth endpoints are not mounted in the active runtime';
const PASSWORD_VALIDATION_UNAVAILABLE =
  `${RUST_AUTH_UNAVAILABLE}; the displayed strength is only a local estimate.`;

export function useRustAuth() {
  const [error, setError] = useState<string | null>(null);

  /**
   * Rust auth routes are not mounted by the active rust-sidecar-core runtime.
   * Keep the hook API for its existing UI consumer, but do not call those routes
   * or present a local estimate as a Rust validation result.
   */
  const validatePassword = useCallback(async (_password: string): Promise<RustAuthValidation> => {
    setError(RUST_AUTH_UNAVAILABLE);
    return {
      available: false,
      isValid: false,
      strength: 0,
      errors: [],
      suggestions: [PASSWORD_VALIDATION_UNAVAILABLE],
    };
  }, []);

  const validateEmail = useCallback(async (_email: string): Promise<boolean | null> => {
    setError(RUST_AUTH_UNAVAILABLE);
    return null;
  }, []);

  const registerWithRust = useCallback(
    async (_userData: {
      email: string;
      password: string;
      fullName: string;
      userType: string;
      country: string;
    }) => {
      setError(RUST_AUTH_UNAVAILABLE);
      throw new Error(RUST_AUTH_UNAVAILABLE);
    },
    []
  );

  return {
    validatePassword,
    validateEmail,
    registerWithRust,
    isLoading: false,
    error,
    clearError: () => setError(null),
  };
}
