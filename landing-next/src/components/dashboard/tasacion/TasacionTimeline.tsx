/**
 * TasacionTimeline.tsx — Timeline histórico de predicciones vs realidad
 */

'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CheckCircle, Circle, XCircle } from 'lucide-react';

interface TasacionTimelineProps {
  chain: any[];
  predictions: any[];
  events: any[];
}

export function TasacionTimeline({ chain, predictions, events }: TasacionTimelineProps) {
  if (chain.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Timeline Histórico</CardTitle>
          <CardDescription>No hay datos históricos disponibles</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const formatDate = (iso: string) => {
    return new Date(iso).toLocaleString('es-UY', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatUSD = (value: number) => {
    if (value >= 1e6) return `$${(value / 1e6).toFixed(2)}M`;
    if (value >= 1e3) return `$${(value / 1e3).toFixed(1)}K`;
    return `$${value.toFixed(0)}`;
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Timeline Histórico</CardTitle>
        <CardDescription>
          {chain.length} tasaciones registradas · {predictions.length} predicciones ·{' '}
          {events.length} eventos reales
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {chain
            .slice(-10)
            .reverse()
            .map((link, i) => (
              <div
                key={link.run_id}
                className="flex items-start space-x-4 pb-4 border-b last:border-0"
              >
                <div className="pt-1">
                  <CheckCircle className="h-5 w-5 text-green-600" />
                </div>
                <div className="flex-1 space-y-1">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">{link.run_id}</p>
                    <Badge variant="outline" className="text-xs">
                      {formatDate(link.timestamp)}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs text-muted-foreground">
                    <div>Piso: {formatUSD(link.piso_usd || 0)}</div>
                    <div>ARR: {formatUSD(link.arr_usd || 0)}</div>
                    <div>Conf: {((link.confidence_overall || 0) * 100).toFixed(0)}%</div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Chain: {link.chain_hash.slice(0, 16)}...
                  </p>
                </div>
              </div>
            ))}
        </div>

        {chain.length > 10 && (
          <p className="text-xs text-muted-foreground text-center mt-4">
            Mostrando últimas 10 tasaciones de {chain.length} totales
          </p>
        )}
      </CardContent>
    </Card>
  );
}
