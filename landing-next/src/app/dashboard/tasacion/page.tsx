/**
 * dashboard/tasacion/page.tsx — Dashboard de Tasación Integral
 *
 * FASE 5: Visualización del sistema de tasación completo:
 * - Estado actual (última valuación, sensores, chain)
 * - Timeline histórico de predicciones vs realidad
 * - Alertas de accuracy/tampering
 * - Integración con Compass para direccionar mejoras
 */

import { Suspense } from 'react';
import { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createServerClient } from '@supabase/ssr';
import fs from 'fs';
import path from 'path';
import {
  TasacionOverview,
  TasacionTimeline,
  TasacionAlerts,
  TasacionCompassIntegration,
} from '@/components/dashboard/tasacion';

export const metadata: Metadata = {
  title: 'Tasación — Dashboard | ByeBut',
  description: 'Sistema de tasación integral con sensores verificados',
};

// Revalidar cada 5 minutos (snapshot se actualiza manualmente con npm run ground-truth)
export const revalidate = 300;

/**
 * Cargar datos de tasación desde disco
 */
async function getTasacionData() {
  const reportsDir = path.resolve(process.cwd(), 'reports');
  const tasacionDir = path.resolve(process.cwd(), '.agents/data/tasacion');

  try {
    // 1. Leer último snapshot
    const valuationPath = path.join(reportsDir, 'VALUATION_LATEST.json');
    const snapshot = fs.existsSync(valuationPath)
      ? JSON.parse(fs.readFileSync(valuationPath, 'utf8'))
      : null;

    // 2. Leer cadena completa
    const chainPath = path.join(tasacionDir, 'chain.jsonl');
    const chain = fs.existsSync(chainPath)
      ? fs
          .readFileSync(chainPath, 'utf8')
          .split('\n')
          .filter(Boolean)
          .map((line: string) => JSON.parse(line))
      : [];

    // 3. Leer estado de calibración
    const calibPath = path.join(tasacionDir, 'calibration-state.json');
    const calibration = fs.existsSync(calibPath)
      ? JSON.parse(fs.readFileSync(calibPath, 'utf8'))
      : null;

    // 4. Leer predicciones y eventos (últimos 100 de cada uno)
    const predictionsPath = path.join(tasacionDir, 'predictions.jsonl');
    const predictions = fs.existsSync(predictionsPath)
      ? fs
          .readFileSync(predictionsPath, 'utf8')
          .split('\n')
          .filter(Boolean)
          .map((line: string) => JSON.parse(line))
          .slice(-100)
      : [];

    const eventsPath = path.join(tasacionDir, 'reality-events.jsonl');
    const events = fs.existsSync(eventsPath)
      ? fs
          .readFileSync(eventsPath, 'utf8')
          .split('\n')
          .filter(Boolean)
          .map((line: string) => JSON.parse(line))
          .slice(-100)
      : [];

    return {
      snapshot,
      chain,
      calibration,
      predictions,
      events,
      last_updated: new Date().toISOString(),
    };
  } catch (error) {
    console.error('Failed to load tasacion data', error);
    return {
      snapshot: null,
      chain: [],
      calibration: null,
      predictions: [],
      events: [],
      last_updated: null,
      error: error instanceof Error ? error.message : 'Failed to load data',
    };
  }
}

/**
 * Dashboard principal
 */
export default async function TasacionDashboardPage() {
  const cookieStore = await cookies();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  // Verificar que el usuario sea admin
  const { data: profile } = await supabase
    .from('profiles')
    .select('role, is_admin')
    .eq('id', user.id)
    .single();

  if (!profile?.is_admin && profile?.role !== 'admin') {
    redirect('/dashboard');
  }

  // Cargar datos de tasación
  const tasacionData = await getTasacionData();

  return (
    <div className="container mx-auto px-4 py-8 space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Tasación Integral</h1>
          <p className="text-muted-foreground mt-1">
            Sistema de valuación verificable con sensores, calibración y hash-chain
          </p>
        </div>

        {tasacionData.last_updated && (
          <div className="text-sm text-muted-foreground">
            Última actualización: {new Date(tasacionData.last_updated).toLocaleString('es-UY')}
          </div>
        )}
      </div>

      {/* Alertas críticas (si existen) */}
      <Suspense fallback={<div className="text-sm text-muted-foreground">Cargando alertas...</div>}>
        <TasacionAlerts chain={tasacionData.chain} calibration={tasacionData.calibration} />
      </Suspense>

      {/* Overview de valuación actual */}
      <Suspense
        fallback={<div className="text-sm text-muted-foreground">Cargando overview...</div>}
      >
        <TasacionOverview
          snapshot={tasacionData.snapshot}
          chainHead={tasacionData.chain[tasacionData.chain.length - 1] || null}
        />
      </Suspense>

      {/* Timeline histórico */}
      <Suspense
        fallback={<div className="text-sm text-muted-foreground">Cargando timeline...</div>}
      >
        <TasacionTimeline
          chain={tasacionData.chain}
          predictions={tasacionData.predictions}
          events={tasacionData.events}
        />
      </Suspense>

      {/* Integración con Compass */}
      <Suspense
        fallback={
          <div className="text-sm text-muted-foreground">Cargando integración Compass...</div>
        }
      >
        <TasacionCompassIntegration
          snapshot={tasacionData.snapshot}
          calibration={tasacionData.calibration}
        />
      </Suspense>
    </div>
  );
}
