import { useCallback } from 'react';
import { useLocalStorage } from './useLocalStorage';
import { Settings, SettingsSchema, DEFAULT_SETTINGS } from '../types/settings';

const SETTINGS_STORAGE_KEY = 'studio3d-settings-v1';

/**
 * Hook principal para gestionar ajustes de Studio 3D
 * - Persistencia en localStorage
 * - Validación con Zod
 * - Reseteo a defaults
 * - Export/Import JSON
 */
export function useSettings() {
  // Cargar settings con validación
  const [settings, setSettings, { remove }] = useLocalStorage<Settings>(
    SETTINGS_STORAGE_KEY,
    DEFAULT_SETTINGS,
    {
      serialize: (value: Settings) => JSON.stringify(value),
      deserialize: (value: string) => {
        try {
          const parsed = JSON.parse(value);
          // Validar y merguear con defaults en caso de campos faltantes
          const validated = SettingsSchema.parse(parsed);
          return validated;
        } catch (error) {
          console.warn('Settings validation error, using defaults:', error);
          return DEFAULT_SETTINGS;
        }
      },
    }
  );

  // Actualizar sección específica de settings
  const updateSection = useCallback(
    <K extends keyof Settings>(section: K, newSection: Partial<Settings[K]>) => {
      setSettings((prev) => ({
        ...prev,
        [section]: {
          ...prev[section],
          ...newSection,
        },
      }));
    },
    [setSettings]
  );

  // Resetear una sección a sus defaults
  const resetSection = useCallback(
    <K extends keyof Settings>(section: K) => {
      setSettings((prev) => ({
        ...prev,
        [section]: DEFAULT_SETTINGS[section],
      }));
    },
    [setSettings]
  );

  // Resetear todos los settings
  const resetAll = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, [setSettings]);

  // Exportar settings como JSON
  const exportSettings = useCallback((): string => {
    return JSON.stringify(settings, null, 2);
  }, [settings]);

  // Importar settings desde JSON
  const importSettings = useCallback(
    (jsonString: string): { success: boolean; error?: string } => {
      try {
        const parsed = JSON.parse(jsonString);
        const validated = SettingsSchema.parse(parsed);
        setSettings(validated);
        return { success: true };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Error desconocido';
        return { success: false, error: errorMsg };
      }
    },
    [setSettings]
  );

  // Descargar settings como archivo JSON
  const downloadSettings = useCallback(() => {
    const json = exportSettings();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `studio3d-settings-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [exportSettings]);

  // Cargar settings desde archivo
  const uploadSettings = useCallback(
    (file: File): Promise<{ success: boolean; error?: string }> => {
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => {
          try {
            const content = e.target?.result as string;
            const result = importSettings(content);
            resolve(result);
          } catch (error) {
            const errorMsg = error instanceof Error ? error.message : 'Error al leer archivo';
            resolve({ success: false, error: errorMsg });
          }
        };
        reader.onerror = () => {
          resolve({ success: false, error: 'Error al leer archivo' });
        };
        reader.readAsText(file);
      });
    },
    [importSettings]
  );

  // Limpiar settings
  const clearSettings = useCallback(() => {
    remove();
  }, [remove]);

  return {
    settings,
    updateSection,
    resetSection,
    resetAll,
    exportSettings,
    importSettings,
    downloadSettings,
    uploadSettings,
    clearSettings,
  };
}
