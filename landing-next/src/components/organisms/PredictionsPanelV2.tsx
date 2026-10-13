'use client';

import React, { useState } from 'react';
import { Card } from '@/components/atoms/Card';
import { Badge } from '@/components/atoms/Badge';
import { Button } from '@/components/atoms/Button';
import { PanelHeader } from '@/components/molecules/PanelHeader';
import { PredictionCard } from '@/components/molecules/PredictionCard';
import { usePredictions } from '@/hooks/usePredictions';
import { RotateCw, AlertCircle } from 'lucide-react';

/**
 * Panel de Predicciones (Versión 2 - Mejorada)
 *
 * Muestra los 7 motores de predicción del Rust Sidecar en tarjetas visuales
 * con estado, progreso, botón "Run Now" y conexión real-time opcional vía WS.
 */
export const PredictionsPanelV2: React.FC = () => {
  const { engines, isLoading, isError, error, runEngine, isRunningEngine, refetch } =
    usePredictions();
  const [runningEngineId, setRunningEngineId] = useState<string | null>(null);

  const handleRunEngine = (engineId: string) => {
    setRunningEngineId(engineId);
    runEngine(
      { engine_id: engineId as any },
      {
        onSettled: () => setRunningEngineId(null),
      }
    );
  };

  if (isLoading) {
    return (
      <Card className="animate-pulse">
        <PanelHeader title="Motores de Predicción" subtitle="Cargando..." status="running" />
        <div className="p-lg space-y-md">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 bg-border-light rounded-lg" />
          ))}
        </div>
      </Card>
    );
  }

  if (isError) {
    return (
      <Card className="border-danger/30 bg-danger/5">
        <PanelHeader title="Motores de Predicción" status="error" />
        <div className="p-lg space-y-md">
          <div className="flex items-center gap-md p-md bg-danger/10 border border-danger/30 rounded">
            <AlertCircle className="w-5 h-5 text-danger flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-danger">No se pudieron cargar los motores</p>
              <p className="text-xs text-danger/80">{error?.message}</p>
            </div>
          </div>
          <Button
            variant="secondary"
            size="md"
            onClick={() => refetch()}
            icon={<RotateCw className="w-4 h-4" />}
            className="w-full"
          >
            Reintentar
          </Button>
        </div>
      </Card>
    );
  }

  const runningCount = engines.filter((e) => e.status === 'running').length;
  const successCount = engines.filter((e) => e.status === 'success').length;
  const errorCount = engines.filter((e) => e.status === 'error').length;

  return (
    <Card className="space-y-lg">
      <PanelHeader
        title="Motores de Predicción"
        subtitle={`${engines.length} motores detectados`}
        status={runningCount > 0 ? 'running' : successCount === engines.length ? 'success' : 'idle'}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => refetch()}
            icon={<RotateCw className={isLoading ? 'animate-spin' : ''} />}
          >
            Actualizar
          </Button>
        }
        icon={<div className="text-2xl">⚡</div>}
      />

      {/* Stats Row */}
      <div className="grid grid-cols-4 gap-md p-md bg-surface border-b border-border-light">
        <div className="text-center">
          <p className="text-2xl font-bold text-primary">{engines.length}</p>
          <p className="text-xs text-text-secondary mt-xs">Total</p>
        </div>
        <div className="text-center">
          <p className="text-2xl font-bold text-info">{runningCount}</p>
          <p className="text-xs text-text-secondary mt-xs">En ejecución</p>
        </div>
        <div className="text-center">
          <p className="text-2xl font-bold text-success">{successCount}</p>
          <p className="text-xs text-text-secondary mt-xs">Completados</p>
        </div>
        <div className="text-center">
          <p className="text-2xl font-bold text-danger">{errorCount}</p>
          <p className="text-xs text-text-secondary mt-xs">Errores</p>
        </div>
      </div>

      {/* Engine Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-md p-md">
        {engines.map((engine) => (
          <PredictionCard
            key={engine.engine_id}
            engine={engine}
            onRun={handleRunEngine}
            isRunning={runningEngineId === engine.engine_id && isRunningEngine}
          />
        ))}
      </div>

      {/* Empty State */}
      {engines.length === 0 && (
        <div className="p-lg text-center">
          <p className="text-sm text-text-secondary">No hay motores disponibles</p>
        </div>
      )}
    </Card>
  );
};

export default PredictionsPanelV2;
