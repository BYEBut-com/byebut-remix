import { SupabaseClient } from '@supabase/supabase-js';
import { getSoilWater, type SoilCellSeries } from './agroUruguay';
import { getFieldWeather } from './agroService';

export interface AgroAlert {
  id?: string;
  org_id: string;
  field_id: string | null;
  kind:
    | 'water_stress'
    | 'frost_risk'
    | 'price_spike'
    | 'sensor_anomaly'
    | 'sensor_stale'
    | 'market_move';
  severity: 'info' | 'warning' | 'critical';
  title: string;
  detail: string;
  data: Record<string, unknown>;
  status: 'open' | 'acknowledged' | 'resolved';
  dedupe_key: string;
}

export interface RuleContext {
  orgId: string;
  fields: Array<{
    id: string;
    name: string;
    lat: number;
    lng: number;
    crop?: string;
    device_id?: string;
  }>;
  readings: Array<{
    field_id?: string | null;
    device_id: string;
    metric: string;
    value: number;
    recorded_at: string;
  }>;
  marketData: Array<{
    crop: string;
    price: number;
    date: string;
    average_7d?: number;
  }>;
}

export interface AlertRule {
  kind: AgroAlert['kind'];
  severity: AgroAlert['severity'];
  evaluate: (ctx: RuleContext) => Promise<AgroAlert[]> | AgroAlert[];
}

export const SENSOR_RANGES: Record<string, { min: number; max: number }> = {
  soil_moisture: { min: 0, max: 100 },
  temperature: { min: -40, max: 60 },
  humidity: { min: 0, max: 100 },
  soil_water: { min: 0, max: 100 },
};

export const evaluateWaterStressRule: AlertRule['evaluate'] = async (ctx) => {
  const alerts: AgroAlert[] = [];
  const today = new Date().toISOString().split('T')[0];

  for (const field of ctx.fields) {
    if (!field.lat || !field.lng) {
      continue;
    }

    try {
      const soilData = await getSoilWater(field.lat, field.lng);
      if (!soilData || soilData.length === 0) {
        continue;
      }

      // getSoilWater devuelve una serie temporal por métrica (pad/ibh/anr)
      // ordenada de la observación más reciente a la más vieja.
      const latestMetric = (metric: SoilCellSeries['metric']): number | null => {
        const series = soilData.find((s) => s.metric === metric);
        if (!series) return null;
        const first = series.series.find((p) => p.value !== null);
        return first?.value ?? null;
      };

      const pad = latestMetric('pad') ?? 50;
      const ibh = latestMetric('ibh') ?? 0.5;

      if (pad < 15 || ibh < 0.4) {
        const severity = pad < 15 ? 'critical' : 'warning';
        alerts.push({
          org_id: ctx.orgId,
          field_id: field.id,
          kind: 'water_stress',
          severity,
          title: `Estrés hídrico severo en ${field.name}`,
          detail: `El nivel de agua disponible (PAD: ${pad}%) o índice biológico (IBH: ${ibh}) está por debajo del umbral seguro.`,
          data: { pad, ibh, lat: field.lat, lng: field.lng },
          status: 'open',
          dedupe_key: `water_stress:${field.id}:${today}`,
        });
      } else if (pad < 30) {
        alerts.push({
          org_id: ctx.orgId,
          field_id: field.id,
          kind: 'water_stress',
          severity: 'warning',
          title: `Alerta de humedad en ${field.name}`,
          detail: `El PAD se encuentra en ${pad}%, requiriendo monitoreo de riego.`,
          data: { pad, ibh, lat: field.lat, lng: field.lng },
          status: 'open',
          dedupe_key: `water_stress:${field.id}:${today}`,
        });
      }
    } catch {
      // Ignorar errores individuales de API externa
    }
  }

  return alerts;
};

export const evaluateFrostRiskRule: AlertRule['evaluate'] = async (ctx) => {
  const alerts: AgroAlert[] = [];
  const today = new Date().toISOString().split('T')[0];

  for (const field of ctx.fields) {
    if (!field.lat || !field.lng) {
      continue;
    }

    try {
      const weather = await getFieldWeather(field.lat, field.lng);
      // daily.temperature_2m_min viene ordenado de hoy en adelante; "48 horas" ≈ hoy + mañana
      const minTemps = weather?.daily?.temperature_2m_min ?? [];

      const lowTempNight = minTemps.slice(0, 2).some((tmin) => tmin < 2);

      if (lowTempNight) {
        alerts.push({
          org_id: ctx.orgId,
          field_id: field.id,
          kind: 'frost_risk',
          severity: 'warning',
          title: `Riesgo de helada en ${field.name}`,
          detail: `Pronóstico de temperatura mínima menor a 2°C en las próximas 48 horas para cultivos sensibles.`,
          data: { crop: field.crop || 'general' },
          status: 'open',
          dedupe_key: `frost_risk:${field.id}:${today}`,
        });
      }
    } catch {
      // Ignorar errores puntuales de clima
    }
  }

  return alerts;
};

export const evaluateSensorRules: AlertRule['evaluate'] = (ctx) => {
  const alerts: AgroAlert[] = [];
  const today = new Date().toISOString().split('T')[0];
  const now = new Date().getTime();

  for (const reading of ctx.readings) {
    const field = ctx.fields.find(
      (f) =>
        (reading.field_id != null && f.id === reading.field_id) ||
        (reading.device_id != null && f.device_id === reading.device_id)
    );
    if (!field) {
      continue;
    }

    const recordedTime = new Date(reading.recorded_at).getTime();
    const diffHours = (now - recordedTime) / (1000 * 60 * 60);

    if (diffHours > 24) {
      alerts.push({
        org_id: ctx.orgId,
        field_id: field.id,
        kind: 'sensor_stale',
        severity: 'info',
        title: `Sensor sin reportar en ${field.name}`,
        detail: `El dispositivo ${reading.device_id} no envía lecturas desde hace más de 24 horas.`,
        data: { device_id: reading.device_id, last_seen: reading.recorded_at },
        status: 'open',
        dedupe_key: `sensor_stale:${field.id}:${reading.device_id}:${today}`,
      });
    }

    const range = SENSOR_RANGES[reading.metric];
    if (range && (reading.value < range.min || reading.value > range.max)) {
      alerts.push({
        org_id: ctx.orgId,
        field_id: field.id,
        kind: 'sensor_anomaly',
        severity: 'warning',
        title: `Lectura anómala en ${field.name}`,
        detail: `Métrica ${reading.metric} con valor ${reading.value} fuera del rango físico plausible (${range.min}-${range.max}).`,
        data: { device_id: reading.device_id, metric: reading.metric, value: reading.value },
        status: 'open',
        dedupe_key: `sensor_anomaly:${field.id}:${reading.device_id}:${reading.metric}:${today}`,
      });
    }
  }

  return alerts;
};

export const evaluateMarketRules: AlertRule['evaluate'] = (ctx) => {
  const alerts: AgroAlert[] = [];
  const today = new Date().toISOString().split('T')[0];

  for (const market of ctx.marketData) {
    if (market.average_7d && market.average_7d > 0) {
      const variation = ((market.price - market.average_7d) / market.average_7d) * 100;
      if (Math.abs(variation) > 5) {
        const isSpike = variation > 0;
        alerts.push({
          org_id: ctx.orgId,
          field_id: null,
          kind: isSpike ? 'price_spike' : 'market_move',
          severity: 'info',
          title: `Variación de precio en grano ${market.crop}`,
          detail: `El precio actual registra una variación del ${variation.toFixed(1)}% respecto a la media de 7 días.`,
          data: {
            crop: market.crop,
            price: market.price,
            average_7d: market.average_7d,
            variation,
          },
          status: 'open',
          dedupe_key: `market_move:${market.crop}:${today}`,
        });
      }
    }
  }

  return alerts;
};

export const RULES: AlertRule[] = [
  { kind: 'water_stress', severity: 'warning', evaluate: evaluateWaterStressRule },
  { kind: 'frost_risk', severity: 'warning', evaluate: evaluateFrostRiskRule },
  { kind: 'sensor_anomaly', severity: 'warning', evaluate: evaluateSensorRules },
  { kind: 'sensor_stale', severity: 'info', evaluate: evaluateSensorRules },
  { kind: 'market_move', severity: 'info', evaluate: evaluateMarketRules },
];

export async function evaluateOrgAlerts(
  supabaseAdmin: SupabaseClient,
  orgId: string
): Promise<{ created: number; skipped: number; total_open: number }> {
  const { data: fields, error: fieldsError } = await supabaseAdmin
    .from('agro_fields')
    .select('id, name, lat, lng, crop_type')
    .eq('org_id', orgId);

  if (fieldsError || !fields) {
    throw new Error(`Error al obtener campos para alertas: ${fieldsError?.message}`);
  }

  const fieldIds = fields.map((f: { id: string }) => f.id);

  const { data: readings } = fieldIds.length
    ? await supabaseAdmin
        .from('agro_sensor_readings')
        .select('field_id, device_id, metric, value, recorded_at')
        .eq('org_id', orgId)
        .in('field_id', fieldIds)
        .order('recorded_at', { ascending: false })
        .limit(1000)
    : { data: [] };

  // agro_open_data_points no tiene columnas crop/price/average_7d: los precios
  // de granos viven en dims.grain + value, y el promedio de 7d se calcula acá.
  const { data: marketRows } = await supabaseAdmin
    .from('agro_open_data_points')
    .select('dims, value, period_start')
    .eq('source', 'granos_uy')
    .eq('metric', 'grain_price')
    .order('period_start', { ascending: false })
    .limit(1000);

  const marketByGrain = new Map<string, { price: number; date: string; values: number[] }>();
  for (const row of marketRows ?? []) {
    const grain = String((row.dims as Record<string, unknown> | null)?.grain ?? 'grano');
    const entry = marketByGrain.get(grain) ?? { price: 0, date: '', values: [] };
    if (!entry.date) {
      entry.price = Number(row.value) || 0;
      entry.date = String(row.period_start ?? '');
    }
    entry.values.push(Number(row.value) || 0);
    marketByGrain.set(grain, entry);
  }

  const marketData = [...marketByGrain.entries()].map(([crop, e]) => ({
    crop,
    price: e.price,
    date: e.date,
    // Promedio de la ventana reciente (aprox. últimos 7 snapshots diarios)
    average_7d:
      e.values.length > 1
        ? e.values.slice(1, 8).reduce((a, b) => a + b, 0) / Math.min(e.values.length - 1, 7)
        : undefined,
  }));

  const ctx: RuleContext = {
    orgId,
    fields: (
      fields as Array<{
        id: string;
        name: string;
        lat: number | null;
        lng: number | null;
        crop_type?: string;
      }>
    ).map((f) => ({
      ...f,
      crop: f.crop_type,
      lat: f.lat ?? 0,
      lng: f.lng ?? 0,
    })),
    readings: (readings || []).map((r: Record<string, unknown>) => ({
      ...(r as object),
      value: Number(r.value) || 0,
    })) as RuleContext['readings'],
    marketData,
  };

  const generatedAlerts: AgroAlert[] = [];
  for (const rule of RULES) {
    const result = await rule.evaluate(ctx);
    generatedAlerts.push(...result);
  }

  let created = 0;
  let skipped = 0;

  for (const alert of generatedAlerts) {
    const { error } = await supabaseAdmin.from('agro_alerts').upsert(alert, {
      onConflict: 'org_id,dedupe_key',
      ignoreDuplicates: true,
    });

    if (!error) {
      created++;
    } else {
      skipped++;
    }
  }

  const { count } = await supabaseAdmin
    .from('agro_alerts')
    .select('*', { count: 'exact', head: true })
    .eq('org_id', orgId)
    .eq('status', 'open');

  return {
    created,
    skipped,
    total_open: count || 0,
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function ackAlert(
  supabaseAdmin: SupabaseClient,
  alertId: string,
  orgId: string,
  userId: string
): Promise<boolean> {
  const { error } = await supabaseAdmin
    .from('agro_alerts')
    .update({
      status: 'acknowledged',
      acknowledged_at: new Date().toISOString(),
      // acknowledged_by es UUID → auth.users; el dev-bypass ('dev-user-123') no es UUID válido
      acknowledged_by: UUID_RE.test(userId) ? userId : null,
    })
    .eq('id', alertId)
    .eq('org_id', orgId)
    .eq('status', 'open');

  return !error;
}

export async function resolveAlert(
  supabaseAdmin: SupabaseClient,
  alertId: string,
  orgId: string
): Promise<boolean> {
  const { error } = await supabaseAdmin
    .from('agro_alerts')
    .update({
      status: 'resolved',
    })
    .eq('id', alertId)
    .eq('org_id', orgId);

  return !error;
}
