import { useState, useCallback } from 'react';

interface OnboardingProgress {
  currentStep: number;
  totalSteps: number;
  completedSteps: number[];
  estimatedTimeRemaining: number; // in seconds
}

interface OnboardingData {
  familyName: string;
  deviceCode: string;
  deviceConnected: boolean;
  basicRules: {
    curfewEnabled: boolean;
    curfewTime: string;
    appLimitsEnabled: boolean;
  };
  childProfile: {
    name: string;
    age: number;
    deviceType: string;
  };
}

export function useOnboarding() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<OnboardingProgress>({
    currentStep: 0,
    totalSteps: 6,
    completedSteps: [],
    estimatedTimeRemaining: 180, // 3 minutes estimated
  });

  const rustSidecarUrl = process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || 'http://localhost:8080';

  /**
   * Validar código de dispositivo con Rust Sidecar
   */
  const validateDeviceCode = useCallback(
    async (code: string): Promise<{ valid: boolean; deviceType?: string }> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(`${rustSidecarUrl}/api/devices/validate-code`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code }),
        });

        if (!response.ok) {
          throw new Error('Failed to validate device code');
        }

        const data = await response.json();
        return data;
      } catch (err) {
        // Fallback validación básica
        const isValid = code.length >= 6 && /^[A-Z0-9]+$/.test(code);
        setError('Rust Sidecar unavailable, using basic validation');
        return { valid: isValid };
      } finally {
        setIsLoading(false);
      }
    },
    [rustSidecarUrl]
  );

  /**
   * Conectar dispositivo con Rust Sidecar
   */
  const connectDevice = useCallback(
    async (code: string, userId: string): Promise<{ success: boolean; deviceId: string }> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(`${rustSidecarUrl}/api/devices/connect`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, userId }),
        });

        if (!response.ok) {
          throw new Error('Failed to connect device');
        }

        const data = await response.json();
        return data;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Device connection failed');
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [rustSidecarUrl]
  );

  /**
   * Guardar configuración de reglas con Rust Sidecar
   */
  const saveRules = useCallback(
    async (rules: OnboardingData['basicRules'], userId: string): Promise<{ success: boolean }> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(`${rustSidecarUrl}/api/rules/setup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rules, userId }),
        });

        if (!response.ok) {
          throw new Error('Failed to save rules');
        }

        return await response.json();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to save rules');
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [rustSidecarUrl]
  );

  /**
   * Guardar perfil de hijo con Rust Sidecar
   */
  const saveChildProfile = useCallback(
    async (
      profile: OnboardingData['childProfile'],
      userId: string
    ): Promise<{ success: boolean; childId: string }> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(`${rustSidecarUrl}/api/users/child-profile`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profile, userId }),
        });

        if (!response.ok) {
          throw new Error('Failed to save child profile');
        }

        return await response.json();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to save child profile');
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [rustSidecarUrl]
  );

  /**
   * Completar onboarding con Rust Sidecar
   */
  const completeOnboarding = useCallback(
    async (data: OnboardingData, userId: string): Promise<{ success: boolean }> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(`${rustSidecarUrl}/api/onboarding/complete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data, userId }),
        });

        if (!response.ok) {
          throw new Error('Failed to complete onboarding');
        }

        const result = await response.json();

        // Update progress
        setProgress((prev) => ({
          ...prev,
          completedSteps: [...prev.completedSteps, prev.currentStep],
          currentStep: prev.currentStep + 1,
          estimatedTimeRemaining: Math.max(0, prev.estimatedTimeRemaining - 30),
        }));

        return result;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to complete onboarding');
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [rustSidecarUrl]
  );

  const updateProgress = useCallback((step: number, completed: boolean) => {
    setProgress((prev) => ({
      ...prev,
      currentStep: step,
      completedSteps: completed
        ? [...prev.completedSteps, step]
        : prev.completedSteps.filter((s) => s !== step),
      estimatedTimeRemaining: Math.max(0, prev.estimatedTimeRemaining - (completed ? 30 : -30)),
    }));
  }, []);

  return {
    validateDeviceCode,
    connectDevice,
    saveRules,
    saveChildProfile,
    completeOnboarding,
    updateProgress,
    progress,
    isLoading,
    error,
    clearError: () => setError(null),
  };
}
