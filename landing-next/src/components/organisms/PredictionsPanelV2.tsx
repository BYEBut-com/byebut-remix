'use client';

import React, { useState } from 'react';
import { Card } from '@/components/atoms/Card';
import { Button } from '@/components/atoms/Button';
import { PanelHeader } from '@/components/molecules/PanelHeader';
import { PredictionCard, type PredictionEngineHealth } from '@/components/molecules/PredictionCard';
import { usePredictions } from '@/hooks/usePredictions';
import { RotateCw, AlertCircle, ServerOff } from 'lucide-react';

/**
 * Panel de Predicciones — health REAL de los 6 engines del sidecar :8087.
 *
 * GET /api/v1/predictions/engines devuelve {id, engine_id, name,
 * status: online|offline|unknown, latency_ms} por engine (probe HTTP
 * real). El hook usePredictions tipa un shape viejo (idle/running/success)
 * que ya no existe — acá se castea al contrato real sin tocar el hook.
 */
export const PredictionsPanelV2: React.FC = () => {
  const { engines, isLoading, isError, error, runEngine, isRunningEngine, refetch } =
    usePredictions();
  const [runningEngineId, setRunningEngineId] = useState<string | null>(null);

  // Cast honesto: el hook declara el shape viejo; el payload real es
  // PredictionEngineHealth (ver PredictionCard).
  const engineHealth = (engines ?? []) as unknown as PredictionEngineHealth[];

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

  const onlineCount = engineHealth.filter((e) => e.status === 'online').length;
  const offlineCount = engineHealth.filter((e) => e.status === 'offline').length;
  const unknownCount = engineHealth.filter((e) => e.status === 'unknown').length;
  // Si TODOS dan offline, probablemente el sidecar entero (:8087) está caído.
  const sidecarProbablyDown = engineHealth.length > 0 && offlineCount === engineHealth.length;

  return (
    <Card className="space-y-lg">
      <PanelHeader
        title="Motores de Predicción"
        subtitle={`${engineHealth.length} engines · health real contra :8087`}
        status={onlineCount > 0 ? 'success' : sidecarProbablyDown ? 'error' : 'idle'}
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
          <p className="text-2xl font-bold text-primary">{engineHealth.length}</p>
          <p className="text-xs text-text-secondary mt-xs">Total</p>
        </div>
        <div className="text-center">
          <p className="text-2xl font-bold text-success">{onlineCount}</p>
          <p className="text-xs text-text-secondary mt-xs">En línea</p>
        </div>
        <div className="text-center">
          <p className="text-2xl font-bold text-danger">{offlineCount}</p>
          <p className="text-xs text-text-secondary mt-xs">Caídos</p>
        </div>
        <div className="text-center">
          <p className="text-2xl font-bold text-text-secondary">{unknownCount}</p>
          <p className="text-xs text-text-secondary mt-xs">Sin health</p>
        </div>
      </div>

      {sidecarProbablyDown && (
        <div className="mx-md flex items-center gap-md p-md bg-danger/10 border border-danger/30 rounded">
          <ServerOff className="w-5 h-5 text-danger flex-shrink-0" />
          <p className="text-xs text-danger">
            Los 6 engines reportan offline — el prediction sidecar (:8087) probablemente está caído
            o dormido, no son fallas individuales.
          </p>
        </div>
      )}

      {/* Engine Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-md p-md">
        {engineHealth.map((engine) => (
          <PredictionCard
            key={engine.engine_id}
            engine={engine}
            onRun={handleRunEngine}
            isRunning={runningEngineId === engine.engine_id && isRunningEngine}
          />
        ))}
      </div>

      {/* Empty State */}
      {engineHealth.length === 0 && (
        <div className="p-lg text-center">
          <p className="text-sm text-text-secondary">No hay engines disponibles</p>
        </div>
      )}
    </Card>
  );
};

export default PredictionsPanelV2;
