'use client';

import React from 'react';
import { Card } from '@/components/atoms/Card';
import { Button } from '@/components/atoms/Button';
import { Badge } from '@/components/atoms/Badge';
import { DataMetric } from './DataMetric';
import { Play, CheckCircle2, HelpCircle, WifiOff } from 'lucide-react';

/**
 * Shape REAL de GET /api/v1/predictions/engines (server/routes/predictions-rust.ts):
 * health probe por engine contra :8087 — online | offline | unknown + latency_ms.
 * NO hay progress/last_run/next_run: esos campos nunca existieron en el payload.
 */
export interface PredictionEngineHealth {
  id: string;
  engine_id: string;
  name: string;
  status: 'online' | 'offline' | 'unknown';
  latency_ms?: number;
}

export interface PredictionCardProps {
  engine: PredictionEngineHealth;
  onRun?: (engineId: string) => void;
  isRunning?: boolean;
}

const engineIcons: Record<string, string> = {
  diana: '🔍',
  spark: '✨',
  omni_test: '🧪',
  nexus: '🕸️',
  chronos: '⏱️',
  guardian: '🛡️',
};

const statusConfig = {
  online: { color: 'success', icon: CheckCircle2, label: 'En línea' },
  offline: { color: 'danger', icon: WifiOff, label: 'Caído' },
  unknown: { color: 'neutral', icon: HelpCircle, label: 'Sin health' },
} as const;

export const PredictionCard: React.FC<PredictionCardProps> = ({
  engine,
  onRun,
  isRunning = false,
}) => {
  const config = statusConfig[engine.status] ?? statusConfig.unknown;
  const StatusIcon = config.icon;

  return (
    <Card className="flex flex-col gap-md" animated>
      <div className="flex items-start justify-between gap-md">
        <div className="flex items-start gap-md flex-1">
          <span className="text-2xl">{engineIcons[engine.engine_id] || '⚡'}</span>
          <div className="flex-1 min-w-0">
            <h4 className="font-semibold text-text-primary truncate">{engine.name}</h4>
            <Badge color={config.color as any} size="sm" className="mt-sm">
              <StatusIcon className="w-3 h-3 inline mr-1" />
              {config.label}
            </Badge>
          </div>
        </div>
      </div>

      {/* Latencia real del health probe */}
      <div className="grid grid-cols-2 gap-md">
        {engine.latency_ms !== undefined && (
          <DataMetric label="Health probe" value={`${engine.latency_ms} ms`} loading={false} />
        )}
        <DataMetric
          label="Estado sidecar"
          value={engine.status === 'online' ? 'OK' : engine.status === 'offline' ? 'Down' : '?'}
          loading={false}
        />
      </div>

      {/* Action Button */}
      <Button
        variant="primary"
        size="md"
        onClick={() => onRun?.(engine.engine_id)}
        loading={isRunning}
        icon={<Play className="w-4 h-4" />}
        className="w-full"
      >
        {isRunning ? 'Ejecutando...' : 'Ejecutar ahora'}
      </Button>
    </Card>
  );
};
