/**
 * TasacionCompassIntegration.tsx — Integración con Compass para direccionar mejoras
 */

'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ArrowRight, Target, TrendingUp, AlertTriangle } from 'lucide-react';
import Link from 'next/link';

interface TasacionCompassIntegrationProps {
  snapshot: any;
  calibration: any;
}

export function TasacionCompassIntegration({
  snapshot,
  calibration,
}: TasacionCompassIntegrationProps) {
  if (!snapshot) {
    return null;
  }

  // Generar recomendaciones según estado de sensores
  const recommendations: Array<{
    priority: 'high' | 'medium' | 'low';
    title: string;
    description: string;
    action: string;
    link?: string;
  }> = [];

  // Recomendación 1: Deuda técnica alta
  const debtScore = snapshot.metrics?.find(
    (m: any) => m.name === 'debt_risk.aggregate_score'
  )?.value;
  if (debtScore && debtScore < 50) {
    recommendations.push({
      priority: 'high',
      title: 'Reducir deuda técnica',
      description: `Score actual: ${debtScore}/100. Priorizar resolución de ${snapshot.metrics?.find((m: any) => m.name === 'debt_risk.markers_total')?.value || 0} markers.`,
      action: 'Ver debt markers',
      link: '/dashboard/ide', // IDE tiene debt analysis
    });
  }

  // Recomendación 2: Claims no verificados
  const claimsSuperseded = snapshot.metrics?.find(
    (m: any) => m.name === 'claims_audit.superseded'
  )?.value;
  if (claimsSuperseded && claimsSuperseded > 100) {
    recommendations.push({
      priority: 'medium',
      title: 'Actualizar claims en docs',
      description: `${claimsSuperseded} claims superseded detectados. Actualizar documentación con datos reales.`,
      action: 'Ver claims audit',
    });
  }

  // Recomendación 3: Verticales sin readiness
  const verticalsProduction = snapshot.metrics?.find(
    (m: any) => m.name === 'verticals_readiness.production_count'
  )?.value;
  const verticalsTotal = snapshot.metrics?.find(
    (m: any) => m.name === 'verticals_readiness.total'
  )?.value;
  if (
    verticalsProduction !== undefined &&
    verticalsTotal &&
    verticalsProduction < verticalsTotal / 2
  ) {
    recommendations.push({
      priority: 'medium',
      title: 'Completar verticales',
      description: `Solo ${verticalsProduction}/${verticalsTotal} verticales en production. Completar wiring, tests y checkout.`,
      action: 'Ver verticales',
      link: '/dashboard',
    });
  }

  // Recomendación 4: Accuracy baja
  if (calibration?.sensors) {
    const lowAccuracySensors = Object.entries(calibration.sensors).filter(
      ([_, sensor]) => (sensor as any).confidence_pct < 50
    );

    if (lowAccuracySensors.length > 0) {
      recommendations.push({
        priority: 'high',
        title: 'Mejorar accuracy de sensores',
        description: `${lowAccuracySensors.length} sensores con accuracy <50%. Registrar más eventos reales.`,
        action: 'Log reality events',
      });
    }
  }

  // Recomendación 5: Sin eventos reales
  if (!calibration || calibration.deviation_summary?.total_matched === 0) {
    recommendations.push({
      priority: 'low',
      title: 'Registrar eventos reales',
      description: 'Sin eventos de realidad registrados. Comenzar logging para calibrar sensores.',
      action: 'Ver comandos',
    });
  }

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high':
        return 'destructive';
      case 'medium':
        return 'default';
      case 'low':
        return 'secondary';
      default:
        return 'outline';
    }
  };

  const getPriorityIcon = (priority: string) => {
    switch (priority) {
      case 'high':
        return <AlertTriangle className="h-4 w-4" />;
      case 'medium':
        return <Target className="h-4 w-4" />;
      case 'low':
        return <TrendingUp className="h-4 w-4" />;
      default:
        return null;
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Target className="h-5 w-5" />
          Recomendaciones Compass
        </CardTitle>
        <CardDescription>Acciones priorizadas según estado de tasación</CardDescription>
      </CardHeader>
      <CardContent>
        {recommendations.length === 0 ? (
          <div className="text-center py-8">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-green-100 mb-4">
              <TrendingUp className="h-6 w-6 text-green-600" />
            </div>
            <p className="text-sm font-medium">Sistema en buen estado</p>
            <p className="text-xs text-muted-foreground mt-1">
              No hay recomendaciones críticas en este momento
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {recommendations.map((rec, i) => (
              <div key={i} className="flex items-start space-x-4 p-4 border rounded-lg">
                <div className="pt-1">{getPriorityIcon(rec.priority)}</div>
                <div className="flex-1 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">{rec.title}</p>
                    <Badge variant={getPriorityColor(rec.priority) as any}>{rec.priority}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{rec.description}</p>
                  {rec.link ? (
                    <Link href={rec.link}>
                      <Button variant="outline" size="sm" className="mt-2">
                        {rec.action}
                        <ArrowRight className="ml-2 h-4 w-4" />
                      </Button>
                    </Link>
                  ) : (
                    <Button variant="outline" size="sm" className="mt-2" disabled>
                      {rec.action}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-6 p-4 bg-muted rounded-lg">
          <p className="text-sm font-medium mb-2">Comandos útiles</p>
          <div className="space-y-1 text-xs font-mono text-muted-foreground">
            <div>
              <code>npm run ground-truth</code> — Generar nuevo snapshot
            </div>
            <div>
              <code>npm run tasacion:calibrate</code> — Ver reporte de accuracy
            </div>
            <div>
              <code>npm run tasacion:log-reality</code> — Registrar evento real
            </div>
            <div>
              <code>npm run tasacion:verify-chain</code> — Verificar integridad
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
