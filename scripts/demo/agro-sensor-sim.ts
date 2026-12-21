// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * Simulador de sensor agro para demos — escribe lecturas realistas en
 * agro_sensor_readings cada N segundos para que /dashboard/agro se vea
 * "vivo" sin hardware.
 *
 * Uso:
 *   npm run demo:agro-sensor                 # loop infinito (Ctrl+C para frenar)
 *   npm run demo:agro-sensor -- --cycles 20  # 20 lecturas y sale
 *   node --import tsx scripts/demo/agro-sensor-sim.ts --interval 30 --cycles 10
 *
 * Requiere los campos demo: corré antes `npm run seed:demo-verticals`.
 * Mismo guard de entorno: nunca contra producción sin ALLOW_*.
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config({ path: '.env' });
dotenv.config({ path: '.env.local', override: true });

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !supabaseServiceKey) {
  console.error('SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY no configuradas');
  process.exit(1);
}
const looksLocal = /^(https?:\/\/)?(localhost|127\.0\.0\.1|\[?::1\]?)([:/]|$)/.test(supabaseUrl);
if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PROD_SEED !== 'true') {
  console.error('Abortado: NODE_ENV=production.');
  process.exit(1);
}
if (!looksLocal && process.env.ALLOW_REMOTE_SEED !== 'true') {
  console.error('Abortado: SUPABASE_URL no parece local/dev (ALLOW_REMOTE_SEED=true para forzar).');
  process.exit(1);
}

function argValue(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const INTERVAL_SECS = Number(
  argValue('--interval') ?? process.env.BYEBUT_AGRO_SENSOR_INTERVAL ?? 60
);
const CYCLES = Number(argValue('--cycles') || process.env.BYEBUT_AGRO_SENSOR_CYCLES || Infinity);
const ORG_SLUG = argValue('--org') ?? process.env.BYEBUT_AGRO_SENSOR_ORG ?? 'byebut-demo-uy';

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { persistSession: false },
});

// Estado del sensor: deriva lenta tipo random-walk por campo/métrica.
const state = new Map<string, number>();

function nextValue(metric: string, unit: string, base: number, amp: number): number {
  const key = `${metric}`;
  const prev = state.get(key) ?? base;
  const drift = (Math.random() - 0.5) * amp;
  const meanRevert = (base - prev) * 0.08;
  let v = prev + drift + meanRevert;
  // rainfall: mayoría de lecturas en 0, eventos de lluvia ocasionales
  if (metric === 'rainfall') {
    v = Math.random() < 0.85 ? 0 : Math.random() * 8;
  }
  state.set(key, v);
  const rounded = Math.round(v * 10) / 10;
  return metric === 'humidity' || metric === 'soil_moisture'
    ? Math.min(100, Math.max(0, rounded))
    : rounded;
}

const METRICS: [string, string, number, number][] = [
  ['soil_moisture', '%', 26, 4],
  ['air_temperature', '°C', 22, 5],
  ['humidity', '%', 68, 10],
  ['rainfall', 'mm', 0, 0],
  ['soil_temperature', '°C', 19, 3],
];

async function main() {
  const { data: org } = await supabase
    .from('organizations')
    .select('id')
    .eq('slug', ORG_SLUG)
    .maybeSingle();
  if (!org?.id) {
    console.error(`Org ${ORG_SLUG} no existe — corré seed:demo-verticals primero.`);
    process.exit(1);
  }
  const { data: fields } = await supabase
    .from('agro_fields')
    .select('id, name')
    .eq('org_id', org.id);
  if (!fields?.length) {
    console.error('Sin campos agro en la org demo.');
    process.exit(1);
  }

  console.log(
    `🌱 Sensor simulado → org ${ORG_SLUG}, ${fields.length} campos, cada ${INTERVAL_SECS}s`
  );
  let cycle = 0;
  for (;;) {
    cycle++;
    const rows = fields.flatMap((f) =>
      METRICS.map(([metric, unit, base, amp]) => ({
        org_id: org.id,
        field_id: f.id,
        device_id: 'demo-agro-sensor-01',
        metric,
        value: nextValue(metric, unit, base, amp),
        unit,
        recorded_at: new Date().toISOString(),
        source: 'device',
      }))
    );
    const { error } = await supabase.from('agro_sensor_readings').insert(rows);
    if (error) {
      console.error(`ciclo ${cycle}: insert falló — ${error.message}`);
    } else {
      console.log(`ciclo ${cycle}: ${rows.length} lecturas @ ${new Date().toISOString()}`);
    }
    if (cycle >= CYCLES) break;
    await new Promise((r) => setTimeout(r, INTERVAL_SECS * 1000));
  }
  console.log('Listo.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
