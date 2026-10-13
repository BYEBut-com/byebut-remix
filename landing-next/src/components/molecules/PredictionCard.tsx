'use client';

import React from 'react';
import { Card } from '@/components/atoms/Card';
import { Button } from '@/components/atoms/Button';
import { Badge } from '@/components/atoms/Badge';
import { DataMetric } from './DataMetric';
import type { PredictionEngineStatus, PredictionEngine } from '@/hooks/usePredictions';
import { Play, AlertCircle, CheckCircle2, Clock } from 'lucide-react';

export interface PredictionCardProps {
  engine: PredictionEngineStatus;
  onRun?: (engineId: PredictionEngine) => void;
  isRunning?: boolean;
}

const engineIcons: Record<string, string> = {
  'code-analysis': '🔍',
  predictions: '🎯',
  insights: '💡',
  workflow: '⚙️',
  creativity: '🎨',
  technology: '🚀',
  market: '📊',
};

export const PredictionCard: React.FC<PredictionCardProps> = ({
  engine,
  onRun,
  isRunning = false,
}) => {
  const statusConfig = {
    idle: { color: 'neutral', icon: Clock },
    running: { color: 'info', icon: Clock },
    success: { color: 'success', icon: CheckCircle2 },
    error: { color: 'danger', icon: AlertCircle },
  };

  const config = statusConfig[engine.status];

  return (
    <Card
      className="flex flex-col gap-md"
      animated
    >
      <div className="flex items-start justify-between gap-md">
        <div className="flex items-start gap-md flex-1">
          <span className="text-2xl">{engineIcons[engine.engine_id] || '⚡'}</span>
          <div className="flex-1 min-w-0">
            <h4 className="font-semibold text-text-primary truncate">{engine.name}</h4>
            <Badge color={config.color as any} size="sm" className="mt-sm">
              {engine.status === 'idle' && 'Inactivo'}
              {engine.status === 'running' && 'En ejecución'}
              {engine.status === 'success' && 'Completado'}
              {engine.status === 'error' && 'Error'}
            </Badge>
          </div>
        </div>
      </div>

      {/* Progress Bar */}
      {engine.status === 'running' && (
        <div className="space-y-1">
          <div className="flex justify-between text-xs text-text-secondary">
            <span>Progreso</span>
            <span>{engine.progress || 0}%</span>
          </div>
          <div className="w-full h-2 bg-border-light rounded-full overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${engine.progress || 0}%` }}
            />
          </div>
        </div>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-2 gap-md">
        {engine.last_run && (
          <DataMetric
            label="Último run"
            value={new Date(engine.last_run).toLocaleTimeString()}
            loading={false}
          />
        )}
        {engine.next_run && (
          <DataMetric
            label="Próximo run"
            value={new Date(engine.next_run).toLocaleTimeString()}
            loading={false}
          />
        )}
      </div>

      {/* Error Message */}
      {engine.status === 'error' && engine.error && (
        <div className="bg-danger/10 border border-danger/30 rounded p-md">
          <p className="text-xs text-danger font-mono truncate">{engine.error}</p>
        </div>
      )}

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
