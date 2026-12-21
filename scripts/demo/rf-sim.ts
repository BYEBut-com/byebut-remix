// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * Simulador de sensor RF/SDR para demos — escribe lecturas realistas en
 * rf_readings / rf_spectrum_snapshots cada N segundos para que el vertical
 * RF (docs/RF_SENSING.md) se vea "vivo" sin hardware.
 *
 * Emula lo que produciría un RTL-SDR real:
 *   - rtl_433: sensores IoT 433/915 MHz (temperatura, humedad, lluvia)
 *   - ADS-B:   pings de aeronaves a 1090 MHz
 *   - AIS:     barcos en 162 MHz
 *   - spectrum: snapshots de bins de potencia por banda
 *
 * Uso:
 *   npm run demo:rf-sensor                 # loop infinito (Ctrl+C para frenar)
 *   npm run demo:rf-sensor -- --cycles 10  # 10 ciclos y sale
 *   node --import tsx scripts/demo/rf-sim.ts --interval 30 --cycles 5
 *
 * Requiere la migración supabase/migrations/20261221000000_rf_sensing.sql
 * aplicada y una org existente (default: byebut-demo-uy del seed).
 * Mismo guard de entorno que agro-sensor-sim: nunca contra producción
 * sin ALLOW_*.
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
const INTERVAL_SECS = Number(argValue('--interval') ?? process.env.BYEBUT_RF_SENSOR_INTERVAL ?? 60);
const CYCLES = Number(argValue('--cycles') || process.env.BYEBUT_RF_SENSOR_CYCLES || Infinity);
const ORG_SLUG = argValue('--org') ?? process.env.BYEBUT_RF_SENSOR_ORG ?? 'byebut-demo-uy';

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { persistSession: false },
});

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
const now = () => new Date().toISOString();

// ─── Generadores de eventos (payloads con formato realista rtl_433) ─────────

const IOT_SENSORS = [
  { model: 'Acurite-986', band: 433.92, metrics: ['temperature_C', 'humidity', 'battery_ok'] },
  { model: 'Oregon-V1', band: 433.92, metrics: ['temperature_C', 'humidity'] },
  {
    model: 'FineOffset-WH1050',
    band: 868.3,
    metrics: ['temperature_C', 'humidity', 'wind_avg_m_s'],
  },
  { model: 'LaCrosse-TX35', band: 433.92, metrics: ['temperature_C', 'humidity'] },
  {
    model: 'LoRa-Sensor-GW',
    band: 915.0,
    metrics: ['temperature_C', 'soil_moisture', 'battery_ok'],
  },
] as const;

const AIRCRAFT = ['ARG1234', 'UAE789', 'FFT456', 'GOL789', 'ARG901'];
const SHIPS = [
  { mmsi: '770123456', name: 'Río de la Plata Trader' },
  { mmsi: '770234567', name: 'Montevideo Express' },
  { mmsi: '770345678', name: 'Punta del Este' },
];

function iotReadings(deviceId: string, deviceLabel: string) {
  const rows = [];
  for (const s of IOT_SENSORS) {
    if (Math.random() > 0.55) continue; // no todos los sensores transmiten cada ciclo
    const base = {
      protocol: 'rtl_433',
      band_mhz: s.band,
      device_id: deviceId,
      device_label: deviceLabel,
      source: 'sim',
      recorded_at: now(),
      confidence: rand(0.7, 0.99),
    };
    const sourceId = `iot-${s.model}-${Math.floor(rand(1, 999))}`;
    const raw = {
      model: s.model,
      id: Math.floor(rand(1, 99999)),
      channel: Math.floor(rand(0, 3)),
      battery_ok: Math.random() > 0.05,
    };
    for (const m of s.metrics) {
      let value: number | string;
      if (m === 'temperature_C') value = Math.round(rand(8, 32) * 10) / 10;
      else if (m === 'humidity') value = Math.round(rand(35, 95));
      else if (m === 'wind_avg_m_s') value = Math.round(rand(0, 12) * 10) / 10;
      else if (m === 'soil_moisture') value = Math.round(rand(15, 60));
      else value = Math.random() > 0.05 ? 1 : 0; // battery_ok
      rows.push({
        ...base,
        source_id: sourceId,
        metric: m,
        value_num: typeof value === 'number' ? value : null,
        value_text: typeof value === 'string' ? value : null,
        unit:
          m === 'humidity' || m === 'soil_moisture'
            ? '%'
            : m === 'temperature_C'
              ? '°C'
              : m === 'wind_avg_m_s'
                ? 'm/s'
                : null,
        raw,
      });
    }
  }
  return rows;
}

function adsbReadings(deviceId: string, deviceLabel: string) {
  const rows = [];
  const n = Math.floor(rand(0, 3)); // 0-2 aeronaves por ciclo
  for (let i = 0; i < n; i++) {
    const callsign = pick(AIRCRAFT);
    const alt = Math.round(rand(3000, 38000));
    const payload = {
      callsign,
      lat: -34.9 + rand(-1.5, 1.5),
      lon: -56.2 + rand(-1.5, 1.5),
      altitude_ft: alt,
      velocity_kt: Math.round(rand(180, 480)),
      heading: Math.round(rand(0, 359)),
    };
    rows.push({
      org_id: undefined as any,
      protocol: 'adsb',
      band_mhz: 1090.0,
      device_id: deviceId,
      device_label: deviceLabel,
      source_id: `hex-${Math.floor(rand(0xa00000, 0xffffff)).toString(16).toUpperCase()}`,
      metric: 'aircraft_position',
      value_text: JSON.stringify(payload),
      unit: null,
      confidence: rand(0.85, 0.99),
      raw: payload,
      recorded_at: now(),
      source: 'sim',
    });
  }
  return rows;
}

function aisReadings(deviceId: string, deviceLabel: string) {
  const rows = [];
  const ship = pick(SHIPS);
  const payload = {
    mmsi: ship.mmsi,
    name: ship.name,
    ship_type: pick([70, 80, 90]),
    sog_knots: Math.round(rand(4, 18) * 10) / 10,
    cog_deg: Math.round(rand(0, 359)),
    lat: -34.9 + rand(-0.8, 0.8),
    lon: -56.2 + rand(-0.8, 0.8),
  };
  rows.push({
    protocol: 'ais',
    band_mhz: 162.0,
    device_id: deviceId,
    device_label: deviceLabel,
    source_id: ship.mmsi,
    metric: 'vessel_position',
    value_text: JSON.stringify(payload),
    unit: null,
    confidence: rand(0.8, 0.98),
    raw: payload,
    recorded_at: now(),
    source: 'sim',
  });
  return rows;
}

function spectrumSnapshots(deviceId: string) {
  // Un snapshot por banda ISM/servicio: ruido + portadoras puntuales.
  const bands = [
    { center: 433.92, span: 2.0, carriers: [433.92, 433.0] },
    { center: 915.0, span: 4.0, carriers: [915.0] },
    { center: 1090.0, span: 2.0, carriers: [1090.0] },
    { center: 1575.42, span: 20.0, carriers: [1575.42] }, // GNSS L1
    { center: 162.0, span: 1.0, carriers: [162.0] }, // AIS
  ];
  return bands.map((b) => {
    const binCount = 64;
    const bins = Array.from({ length: binCount }, (_, i) => {
      const freq = b.center - b.span / 2 + (b.span * i) / (binCount - 1);
      const isCarrier = b.carriers.some((c) => Math.abs(freq - c) < b.span / binCount);
      return isCarrier ? rand(-35, -20) : rand(-95, -75); // dBm aprox
    });
    const peakIdx = bins.indexOf(Math.max(...bins));
    const peakMhz = b.center - b.span / 2 + (b.span * peakIdx) / (binCount - 1);
    return {
      org_id: undefined as any,
      device_id: deviceId,
      center_mhz: b.center,
      span_mhz: b.span,
      bin_count: binCount,
      bins,
      peak_mhz: Math.round(peakMhz * 1000) / 1000,
      noise_floor_dbm: Math.round(rand(-95, -85) * 100) / 100,
      recorded_at: now(),
    };
  });
}

async function ensureDevice(orgId: string) {
  const { data: existing } = await supabase
    .from('rf_devices')
    .select('id')
    .eq('org_id', orgId)
    .eq('name', 'demo-rf-sdr-01')
    .maybeSingle();
  if (existing?.id) return existing.id as string;

  const { data: created, error } = await supabase
    .from('rf_devices')
    .insert({
      org_id: orgId,
      name: 'demo-rf-sdr-01',
      sdr_model: 'RTL-SDR Blog V4 (simulado)',
      antenna: 'dipolo 1/4 onda simulado',
      capabilities: { bands_mhz: [24, 1766], tx: false, protocols: ['rtl_433', 'adsb', 'ais'] },
      location: 'demo',
      status: 'active',
      last_seen_at: now(),
    })
    .select('id')
    .single();
  if (error) throw new Error(`No pude crear rf_devices demo: ${error.message}`);
  return created.id as string;
}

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

  const deviceId = await ensureDevice(org.id);
  const deviceLabel = 'demo-rf-sdr-01';
  console.log(`📡 RF sim → org ${ORG_SLUG}, device ${deviceLabel}, cada ${INTERVAL_SECS}s`);

  let cycle = 0;
  for (;;) {
    cycle++;
    const readings = [
      ...iotReadings(deviceId, deviceLabel),
      ...adsbReadings(deviceId, deviceLabel),
      ...aisReadings(deviceId, deviceLabel),
    ].map((r) => ({ ...r, org_id: org.id }));
    const snapshots = spectrumSnapshots(deviceId).map((s) => ({ ...s, org_id: org.id }));

    const { error: rErr } = await supabase.from('rf_readings').insert(readings);
    // Snapshots cada 2 ciclos para no inflar la tabla
    const { error: sErr } =
      cycle % 2 === 0
        ? await supabase.from('rf_spectrum_snapshots').insert(snapshots)
        : { error: null };

    if (rErr || sErr) {
      console.error(`ciclo ${cycle}: insert falló — ${rErr?.message ?? sErr?.message}`);
    } else {
      console.log(
        `ciclo ${cycle}: ${readings.length} lecturas, ${snapshots.length} snapshots @ ${now()}`
      );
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
