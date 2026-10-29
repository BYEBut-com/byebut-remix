/**
 * useStorageModeSelector - Hook para selector de modo de almacenamiento
 *
 * Implementa:
 * - Selector de storage mode (local, cloud, hybrid)
 * - Explicación de beneficios/desventajas
 * - Herramienta de migración cloud → local
 * - Indicador visual de modo actual
 */

import { useState, useCallback, useEffect } from 'react';

interface StorageModeSelectorResult {
  // Estado
  currentMode: 'local' | 'cloud' | 'hybrid';
  migrationProgress: number; // 0-100
  isMigrating: boolean;

  // Información de modos
  modeInfo: StorageModeInfo;

  // Acciones
  setStorageMode: (mode: 'local' | 'cloud' | 'hybrid') => Promise<void>;
  startMigration: (from: 'cloud' | 'hybrid', to: 'local') => Promise<void>;
  cancelMigration: () => void;
  getModeRecommendation: () => StorageModeRecommendation;
}

interface StorageModeInfo {
  local: {
    name: string;
    description: string;
    benefits: string[];
    drawbacks: string[];
    useCase: string;
  };
  cloud: {
    name: string;
    description: string;
    benefits: string[];
    drawbacks: string[];
    useCase: string;
  };
  hybrid: {
    name: string;
    description: string;
    benefits: string[];
    drawbacks: string[];
    useCase: string;
  };
}

interface StorageModeRecommendation {
  recommended: 'local' | 'cloud' | 'hybrid';
  reason: string;
  confidence: number;
}

const MODE_INFO: StorageModeInfo = {
  local: {
    name: 'Local-First',
    description: 'Todos los datos viven en el dispositivo del usuario. Máxima privacidad.',
    benefits: [
      'Privacidad total - datos nunca salen del dispositivo',
      'Funciona sin internet',
      'Sin costos de servidor',
      'Cumplimiento perfecto con GDPR/LGPD',
      'Velocidad instantánea',
    ],
    drawbacks: [
      'Datos no accesibles desde otros dispositivos',
      'Pérdida de datos si dispositivo falla',
      'No puede ser backup automatizado',
      'Limitado a un dispositivo por usuario',
    ],
    useCase: 'Máxima privacidad, entornos sensibles, Plan Ceibal',
  },
  cloud: {
    name: 'Cloud',
    description: 'Todos los datos almacenados en la nube. Acceso desde cualquier lugar.',
    benefits: [
      'Acceso desde cualquier dispositivo',
      'Backup automático',
      'Sincronización multi-dispositivo',
      'Colaboración familiar',
      'Análisis centralizado',
    ],
    drawbacks: [
      'Requiere conexión internet',
      'Costos de servidor',
      'Riesgos de privacidad',
      'Dependencia de terceros',
    ],
    useCase: 'Familias multi-dispositivo, colaboración, analytics avanzados',
  },
  hybrid: {
    name: 'Híbrido',
    description:
      'Datos críticos local, analytics en nube. Balance entre privacidad y conveniencia.',
    benefits: [
      'Privacidad de datos sensibles',
      'Conveniencia de analytics en nube',
      'Funciona offline para datos críticos',
      'Backup automático de analytics',
      'Mejor de ambos mundos',
    ],
    drawbacks: [
      'Complejidad de configuración',
      'Costos moderados de servidor',
      'Más complejo de mantener',
      'Requiere sincronización',
    ],
    useCase: 'Balance entre privacidad y conveniencia, analytics avanzados',
  },
};

export function useStorageModeSelector(userId?: string): StorageModeSelectorResult {
  const [currentMode, setCurrentMode] = useState<'local' | 'cloud' | 'hybrid'>('local');
  const [migrationProgress, setMigrationProgress] = useState(0);
  const [isMigrating, setIsMigrating] = useState(false);

  // Cargar modo actual
  useEffect(() => {
    const loadMode = async () => {
      try {
        const response = await fetch('/api/storage/mode');
        if (response.ok) {
          const data = await response.json();
          setCurrentMode(data.mode === 'cloud' || data.mode === 'hybrid' ? data.mode : 'local');
        }
      } catch (err) {
        // A failed storage lookup must not enable remote transfer.
        setCurrentMode('local');
      }
    };

    loadMode();
  }, []);

  // Cambiar modo de almacenamiento
  const setStorageMode = useCallback(
    async (mode: 'local' | 'cloud' | 'hybrid') => {
      try {
        const response = await fetch('/api/storage/mode', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode, user_id: userId }),
        });

        if (response.ok) {
          setCurrentMode(mode);
        } else {
          throw new Error('Storage mode was not accepted by the backend');
        }
      } catch (err) {
        console.error('Storage mode change rejected:', err);
      }
    },
    [userId]
  );

  // Iniciar migración cloud → local
  const startMigration = useCallback(
    async (from: 'cloud' | 'hybrid', to: 'local') => {
      setIsMigrating(true);
      setMigrationProgress(0);

      try {
        const response = await fetch('/api/storage/migrate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from,
            to,
            user_id: userId,
          }),
        });

        if (response.ok) {
          const data = await response.json();

          // Simular progreso de migración
          const progressInterval = setInterval(() => {
            setMigrationProgress((prev) => {
              if (prev >= 100) {
                clearInterval(progressInterval);
                return 100;
              }
              return prev + 10;
            });
          }, 500);

          setCurrentMode('local');
        }
      } catch (err) {
        console.error('Error starting migration:', err);
        setIsMigrating(false);
      }
    },
    [userId]
  );

  const cancelMigration = useCallback(() => {
    setIsMigrating(false);
    setMigrationProgress(0);
  }, []);

  // Obtener recomendación de modo basado en perfil
  const getModeRecommendation = useCallback((): StorageModeRecommendation => {
    // En producción, esto analizaría el perfil del usuario
    // Por ahora, recomendación basada en heurísticas simples

    if (userId?.includes('school') || userId?.includes('plan_ceibal')) {
      return {
        recommended: 'local',
        reason: 'Perfil educativo/Plan Ceibal requiere Local-First para máxima privacidad',
        confidence: 0.95,
      };
    }

    if (userId?.includes('enterprise') || userId?.includes('analytics')) {
      return {
        recommended: 'hybrid',
        reason: 'Perfil enterprise requiere balance entre privacidad y analytics',
        confidence: 0.85,
      };
    }

    return {
      recommended: 'cloud',
      reason: 'Perfil familiar estándar beneficia de conveniencia cloud',
      confidence: 0.75,
    };
  }, [userId]);

  return {
    currentMode,
    migrationProgress,
    isMigrating,
    modeInfo: MODE_INFO,
    setStorageMode,
    startMigration,
    cancelMigration,
    getModeRecommendation,
  };
}
