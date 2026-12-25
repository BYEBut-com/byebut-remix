/**
 * TasacionAlerts.tsx — Alertas críticas de tasación
 */

'use client';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertTriangle, Shield, TrendingDown } from 'lucide-react';

interface TasacionAlertsProps {
  chain: any[];
  calibration: any;
}

export function TasacionAlerts({ chain, calibration }: TasacionAlertsProps) {
  const alerts: Array<{ type: 'error' | 'warning' | 'info'; title: string; message: string }> = [];

  // Alert 1: Chain comprometida
  if (chain.length > 0) {
    // Verificar integridad simplificada (solo parent_hash)
    for (let i = 1; i < chain.length; i++) {
      if (chain[i].parent_hash !== chain[i - 1].chain_hash) {
        alerts.push({
          type: 'error',
          title: 'Chain comprometida',
          message: `Link ${i} no apunta correctamente al anterior. Ejecutar npm run tasacion:verify-chain para detalles.`,
        });
        break;
      }
    }
  }

  // Alert 2: Accuracy baja
  if (calibration?.sensors) {
    for (const [method, sensor] of Object.entries(calibration.sensors)) {
      const conf = (sensor as any).confidence_pct;
      if (conf < 50) {
        alerts.push({
          type: 'warning',
          title: `Accuracy baja: ${method}`,
          message: `Confidence del sensor: ${conf.toFixed(1)}%. Revisar inputs o método.`,
        });
      }
    }
  }

  // Alert 3: Sin eventos reales
  if (calibration && calibration.deviation_summary?.total_matched === 0) {
    alerts.push({
      type: 'info',
      title: 'Sin eventos reales registrados',
      message: 'Usar npm run tasacion:log-reality para registrar eventos y mejorar calibración.',
    });
  }

  if (alerts.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4">
      {alerts.map((alert, i) => (
        <Alert key={i} variant={alert.type === 'error' ? 'destructive' : 'default'}>
          {alert.type === 'error' && <AlertTriangle className="h-4 w-4" />}
          {alert.type === 'warning' && <TrendingDown className="h-4 w-4" />}
          {alert.type === 'info' && <Shield className="h-4 w-4" />}
          <AlertTitle>{alert.title}</AlertTitle>
          <AlertDescription>{alert.message}</AlertDescription>
        </Alert>
      ))}
    </div>
  );
}
