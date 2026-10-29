import { useState, useEffect, useCallback } from 'react';

type DashboardMode = 'simple' | 'advanced';

interface UseDashboardModeProps {
  tenantId?: string;
}

interface UseDashboardModeReturn {
  mode: DashboardMode;
  setMode: (mode: DashboardMode) => void;
  toggleMode: () => void;
  isLoading: boolean;
  savePreference: (mode: DashboardMode) => Promise<void>;
}

const MODE_STORAGE_KEY = 'byebut_dashboard_mode';
const MODE_API_ENDPOINT = '/api/user/preferences';

export function useDashboardMode({ tenantId }: UseDashboardModeProps = {}): UseDashboardModeReturn {
  const [mode, setModeState] = useState<DashboardMode>('simple');
  const [isLoading, setIsLoading] = useState(true);

  // Load mode preference from localStorage on mount
  useEffect(() => {
    const loadModePreference = async () => {
      try {
        // First try localStorage
        const storedMode = localStorage.getItem(MODE_STORAGE_KEY) as DashboardMode;
        if (storedMode && (storedMode === 'simple' || storedMode === 'advanced')) {
          setModeState(storedMode);
        } else {
          // Default to simple mode for new users
          setModeState('simple');
        }

        // If tenantId exists, try to load from backend
        if (tenantId) {
          const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
          const token = localStorage.getItem('token');

          if (token) {
            const response = await fetch(`${backendUrl}${MODE_API_ENDPOINT}`, {
              headers: {
                Authorization: `Bearer ${token}`,
              },
            });

            if (response.ok) {
              const data = await response.json();
              if (
                data.dashboardMode &&
                (data.dashboardMode === 'simple' || data.dashboardMode === 'advanced')
              ) {
                setModeState(data.dashboardMode);
                localStorage.setItem(MODE_STORAGE_KEY, data.dashboardMode);
              }
            }
          }
        }
      } catch (err) {
        console.error('Failed to load dashboard mode preference:', err);
        // Fallback to simple mode
        setModeState('simple');
      } finally {
        setIsLoading(false);
      }
    };

    loadModePreference();
  }, [tenantId]);

  const setMode = useCallback(
    (newMode: DashboardMode | ((prev: DashboardMode) => DashboardMode)) => {
      const modeToSet = typeof newMode === 'function' ? newMode(mode) : newMode;
      setModeState(modeToSet);
      localStorage.setItem(MODE_STORAGE_KEY, modeToSet);

      // Also save to backend if tenantId exists
      if (tenantId) {
        savePreference(modeToSet);
      }
    },
    [tenantId, mode]
  );

  const toggleMode = useCallback(() => {
    setMode((prev: DashboardMode) => (prev === 'simple' ? 'advanced' : 'simple'));
  }, []);

  const savePreference = useCallback(async (newMode: DashboardMode) => {
    try {
      const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
      const token = localStorage.getItem('token');

      if (!token) return;

      const response = await fetch(`${backendUrl}${MODE_API_ENDPOINT}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          dashboardMode: newMode,
        }),
      });

      if (!response.ok) {
        console.error('Failed to save dashboard mode preference to backend');
      }
    } catch (err) {
      console.error('Failed to save dashboard mode preference:', err);
    }
  }, []);

  return {
    mode,
    setMode,
    toggleMode,
    isLoading,
    savePreference,
  };
}
