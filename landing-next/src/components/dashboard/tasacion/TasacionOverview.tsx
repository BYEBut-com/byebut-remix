/**
 * TasacionOverview.tsx — Vista general de la valuación actual
 */

'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { TrendingUp, TrendingDown, Minus, Shield, AlertTriangle } from 'lucide-react';

interface TasacionOverviewProps {
  snapshot: any;
  chainHead: any;
}

export function TasacionOverview({ snapshot, chainHead }: TasacionOverviewProps) {
  if (!snapshot) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Valuación Actual</CardTitle>
          <CardDescription>No hay snapshot disponible</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Ejecutar <code className="bg-muted px-1 py-0.5 rounded">npm run ground-truth</code> para
            generar snapshot
          </p>
        </CardContent>
      </Card>
    );
  }

  // Extraer métricas del snapshot
  const pisoMetric = snapshot.metrics?.find(
    (m: any) => m.name === 'valuation.replication_cost_mid_usd'
  );
  const realizableMetric = snapshot.metrics?.find(
    (m: any) => m.name === 'valuation.business_dcf_mid_usd'
  );
  const seedMetric = snapshot.metrics?.find(
    (m: any) => m.name === 'valuation.scenario_seed_mid_usd'
  );
  const arrMetric = snapshot.metrics?.find((m: any) => m.name === 'valuation.arr_measured_usd');
  const confMetric = snapshot.metrics?.find((m: any) => m.name === 'valuation.confidence_overall');

  const piso = pisoMetric?.value ?? 0;
  const realizable = realizableMetric?.value ?? 0;
  const seed = seedMetric?.value ?? 0;
  const arr = arrMetric?.value ?? 0;
  const confidence = confMetric?.value ?? 0;

  const formatUSD = (value: number) => {
    if (value >= 1e6) return `$${(value / 1e6).toFixed(2)}M`;
    if (value >= 1e3) return `$${(value / 1e3).toFixed(1)}K`;
    return `$${value.toFixed(0)}`;
  };

  const getConfidenceColor = (conf: number) => {
    if (conf >= 0.7) return 'text-green-600';
    if (conf >= 0.5) return 'text-yellow-600';
    return 'text-red-600';
  };

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      {/* Piso */}
      <Card>
        <CardHeader className="pb-2">
          <CardDescription>Piso (LOC wired)</CardDescription>
          <CardTitle className="text-2xl">{formatUSD(piso)}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground">Costo de replicación verificado</p>
          {chainHead && (
            <Badge variant="outline" className="mt-2">
              <Shield className="w-3 h-3 mr-1" />
              Chain verificada
            </Badge>
          )}
        </CardContent>
      </Card>

      {/* Valor Realizable */}
      <Card>
        <CardHeader className="pb-2">
          <CardDescription>Valor Realizable</CardDescription>
          <CardTitle className="text-2xl">{formatUSD(realizable)}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground">DCF wedges (business value hoy)</p>
        </CardContent>
      </Card>

      {/* Seed Scenario */}
      <Card>
        <CardHeader className="pb-2">
          <CardDescription>Seed Scenario</CardDescription>
          <CardTitle className="text-2xl">{formatUSD(seed)}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground">Piso + negocio (si hay GTM)</p>
        </CardContent>
      </Card>

      {/* ARR + Confidence */}
      <Card>
        <CardHeader className="pb-2">
          <CardDescription>ARR Real Medido</CardDescription>
          <CardTitle className="text-2xl">{formatUSD(arr)}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">Billing ledger verificado</p>
            <div className={`text-sm font-semibold ${getConfidenceColor(confidence)}`}>
              {(confidence * 100).toFixed(0)}% conf
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Sensores */}
      <Card className="md:col-span-2 lg:col-span-4">
        <CardHeader>
          <CardTitle>Sensores (S13-S15)</CardTitle>
          <CardDescription>Estado de los sensores de FASE 1</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-3">
            {/* Debt Risk */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Deuda Técnica (S13)</span>
                <Badge
                  variant={
                    snapshot.metrics?.find((m: any) => m.name === 'debt_risk.severity')?.value ===
                    'high'
                      ? 'destructive'
                      : 'secondary'
                  }
                >
                  {snapshot.metrics?.find((m: any) => m.name === 'debt_risk.severity')?.value ||
                    'N/A'}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Score:{' '}
                {snapshot.metrics?.find((m: any) => m.name === 'debt_risk.aggregate_score')
                  ?.value || 'N/A'}
                /100
              </p>
              <p className="text-xs text-muted-foreground">
                Markers:{' '}
                {snapshot.metrics?.find((m: any) => m.name === 'debt_risk.markers_total')?.value ||
                  0}{' '}
                (TODO/FIXME/HACK)
              </p>
            </div>

            {/* Claims Audit */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Claims Audit (S14)</span>
                <Badge variant="secondary">
                  {snapshot.metrics?.find((m: any) => m.name === 'claims_audit.total_claims')
                    ?.value || 0}{' '}
                  claims
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Verified:{' '}
                {snapshot.metrics?.find((m: any) => m.name === 'claims_audit.verified')?.value || 0}
              </p>
              <p className="text-xs text-muted-foreground">
                Superseded:{' '}
                {snapshot.metrics?.find((m: any) => m.name === 'claims_audit.superseded')?.value ||
                  0}
              </p>
            </div>

            {/* Verticals Readiness */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Verticales (S15)</span>
                <Badge variant="secondary">
                  {snapshot.metrics?.find((m: any) => m.name === 'verticals_readiness.avg_score')
                    ?.value || 0}
                  /100
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Production:{' '}
                {snapshot.metrics?.find(
                  (m: any) => m.name === 'verticals_readiness.production_count'
                )?.value || 0}
              </p>
              <p className="text-xs text-muted-foreground">
                Total:{' '}
                {snapshot.metrics?.find((m: any) => m.name === 'verticals_readiness.total')
                  ?.value || 0}{' '}
                verticales
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
