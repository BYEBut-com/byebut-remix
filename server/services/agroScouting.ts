import { SupabaseClient } from '@supabase/supabase-js';

export type ScoutType = 'pest' | 'disease' | 'weed' | 'phenology' | 'soil' | 'other';
export type SeverityLevel = 'low' | 'medium' | 'high' | 'critical';
export type MonitoringKind =
  'rain_gauge' | 'pheromone_trap' | 'sticky_trap' | 'weather' | 'min_soil' | 'other';
export type TrendDirection = 'rising' | 'stable' | 'falling';

export interface AgroScoutingInput {
  fieldId?: string;
  lotCode?: string;
  scoutType: ScoutType;
  category: string;
  severity?: SeverityLevel;
  incidencePct?: number;
  gpsLat: number;
  gpsLng: number;
  gpsAccuracyM?: number;
  notes?: string;
  photoUrl?: string;
  scoutName?: string;
  recordedAt?: string;
}

export interface AgroScoutingRecord extends AgroScoutingInput {
  id: string;
  orgId: string;
  createdAt: string;
  fieldName?: string;
}

export interface MonitoringPointInput {
  fieldId: string;
  name: string;
  kind: MonitoringKind;
  gpsLat: number;
  gpsLng: number;
  active?: boolean;
}

export interface MonitoringPointRecord extends MonitoringPointInput {
  id: string;
  orgId: string;
  createdAt: string;
}

export interface PestPressureItem {
  category: string;
  count: number;
  avgSeverity: number;
  lastSeen: string;
  trend: TrendDirection;
}

type LonLat = [number, number]; // GeoJSON: [lng, lat]

function polygonCentroid(ring: LonLat[]): { lat: number; lng: number } | null {
  if (ring.length === 0) return null;
  // GeoJSON cierra el anillo repitiendo el primer punto → no promediarlo dos veces.
  const pts =
    ring.length > 1 &&
    ring[0]![0] === ring[ring.length - 1]![0] &&
    ring[0]![1] === ring[ring.length - 1]![1]
      ? ring.slice(0, -1)
      : ring;
  let sumLng = 0;
  let sumLat = 0;
  for (const [lng, lat] of pts) {
    sumLng += lng;
    sumLat += lat;
  }
  return { lat: sumLat / pts.length, lng: sumLng / pts.length };
}

function pointInRing(lat: number, lng: number, ring: LonLat[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [lngI, latI] = ring[i]!;
    const [lngJ, latJ] = ring[j]!;
    const intersects =
      latI > lat !== latJ > lat && lng < ((lngJ - lngI) * (lat - latI)) / (latJ - latI) + lngI;
    if (intersects) inside = !inside;
  }
  return inside;
}

export function distanceToField(
  field: { gps_lat?: number; gps_lng?: number; bounds?: any; boundary?: any },
  lat: number,
  lng: number
): number | null {
  let targetLat = field.gps_lat;
  let targetLng = field.gps_lng;

  if (
    (targetLat === undefined || targetLng === undefined) &&
    field.bounds &&
    Array.isArray(field.bounds) &&
    field.bounds.length > 0
  ) {
    targetLat = field.bounds[0].lat;
    targetLng = field.bounds[0].lng;
  }

  const earthRadiusKm = 6371;
  const haversine = (lat2: number, lng2: number): number => {
    const dLat = ((lat - lat2) * Math.PI) / 180;
    const dLng = ((lng - lng2) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat2 * Math.PI) / 180) *
        Math.cos((lat * Math.PI) / 180) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return earthRadiusKm * c;
  };

  // boundary GeoJSON Polygon: 0 si el punto cae dentro, si no distancia al centroide.
  const boundary = field.boundary;
  if (
    boundary?.type === 'Polygon' &&
    Array.isArray(boundary.coordinates) &&
    Array.isArray(boundary.coordinates[0]) &&
    boundary.coordinates[0].length > 0
  ) {
    const ring = boundary.coordinates[0] as LonLat[];
    if (pointInRing(lat, lng, ring)) return 0;
    const centroid = polygonCentroid(ring);
    if (centroid) return haversine(centroid.lat, centroid.lng);
    return null;
  }

  if (
    targetLat === undefined ||
    targetLng === undefined ||
    targetLat === null ||
    targetLng === null
  ) {
    return null;
  }

  return haversine(targetLat, targetLng);
}

export async function createScouting(
  supabase: SupabaseClient,
  orgId: string,
  input: AgroScoutingInput
): Promise<AgroScoutingRecord> {
  if (input.gpsLat < -90 || input.gpsLat > 90 || input.gpsLng < -180 || input.gpsLng > 180) {
    throw new Error('Coordenadas GPS fuera de rango válido (-90..90, -180..180).');
  }

  if (input.fieldId) {
    const { data: fieldData, error: fieldError } = await supabase
      .from('agro_fields')
      .select('id, org_id')
      .eq('id', input.fieldId)
      .single();

    if (fieldError || !fieldData) {
      throw new Error('El lote o establecimiento especificado no existe.');
    }

    if (fieldData.org_id !== orgId) {
      throw new Error('El establecimiento pertenece a otra organización.');
    }
  }

  const payload = {
    org_id: orgId,
    field_id: input.fieldId || null,
    lot_code: input.lotCode || null,
    scout_type: input.scoutType,
    category: input.category,
    severity: input.severity || null,
    incidence_pct: input.incidencePct !== undefined ? input.incidencePct : null,
    gps_lat: input.gpsLat,
    gps_lng: input.gpsLng,
    gps_accuracy_m: input.gpsAccuracyM !== undefined ? input.gpsAccuracyM : null,
    notes: input.notes || null,
    photo_url: input.photoUrl || null,
    scout_name: input.scoutName || null,
    recorded_at: input.recordedAt || new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('agro_scoutings')
    .insert([payload])
    .select('*, agro_fields(name)')
    .single();

  if (error || !data) {
    throw new Error(
      `Error al registrar el monitoreo agronómico: ${error?.message || 'Desconocido'}`
    );
  }

  return {
    id: data.id,
    orgId: data.org_id,
    fieldId: data.field_id,
    lotCode: data.lot_code,
    scoutType: data.scout_type,
    category: data.category,
    severity: data.severity,
    incidencePct: data.incidence_pct,
    gpsLat: data.gps_lat,
    gpsLng: data.gps_lng,
    gpsAccuracyM: data.gps_accuracy_m,
    notes: data.notes,
    photoUrl: data.photo_url,
    scoutName: data.scout_name,
    recordedAt: data.recorded_at,
    createdAt: data.created_at,
    fieldName: data.agro_fields?.name,
  };
}

export async function listScouts(
  supabase: SupabaseClient,
  orgId: string,
  options: {
    fieldId?: string;
    type?: ScoutType;
    from?: string;
    to?: string;
    limit?: number;
  } = {}
): Promise<AgroScoutingRecord[]> {
  let query = supabase
    .from('agro_scoutings')
    .select('*, agro_fields(name)')
    .eq('org_id', orgId)
    .order('recorded_at', { ascending: false });

  if (options.fieldId) {
    query = query.eq('field_id', options.fieldId);
  }

  if (options.type) {
    query = query.eq('scout_type', options.type);
  }

  if (options.from) {
    query = query.gte('recorded_at', options.from);
  }

  if (options.to) {
    query = query.lte('recorded_at', options.to);
  }

  if (options.limit && options.limit > 0) {
    query = query.limit(options.limit);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Error al listar los monitoreos: ${error.message}`);
  }

  return (data || []).map((item) => ({
    id: item.id,
    orgId: item.org_id,
    fieldId: item.field_id,
    lotCode: item.lot_code,
    scoutType: item.scout_type,
    category: item.category,
    severity: item.severity,
    incidencePct: item.incidence_pct,
    gpsLat: item.gps_lat,
    gpsLng: item.gps_lng,
    gpsAccuracyM: item.gps_accuracy_m,
    notes: item.notes,
    photoUrl: item.photo_url,
    scoutName: item.scout_name,
    recordedAt: item.recorded_at,
    createdAt: item.created_at,
    fieldName: item.agro_fields?.name,
  }));
}

export async function pestPressureMap(
  supabase: SupabaseClient,
  orgId: string,
  fieldId?: string
): Promise<PestPressureItem[]> {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const fifteenDaysAgo = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString();

  let query = supabase
    .from('agro_scoutings')
    .select('category, severity, recorded_at')
    .eq('org_id', orgId)
    .gte('recorded_at', thirtyDaysAgo);

  if (fieldId) {
    query = query.eq('field_id', fieldId);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Error al calcular mapa de presión: ${error.message}`);
  }

  const severityMap: Record<string, number> = {
    low: 1,
    medium: 2,
    high: 3,
    critical: 4,
  };

  const categoryGroups: Record<
    string,
    {
      count: number;
      totalSeverityScore: number;
      severityCount: number;
      lastSeen: string;
      recentCount: number;
      previousCount: number;
    }
  > = {};

  for (const row of data || []) {
    const cat = row.category;
    if (!categoryGroups[cat]) {
      categoryGroups[cat] = {
        count: 0,
        totalSeverityScore: 0,
        severityCount: 0,
        lastSeen: row.recorded_at,
        recentCount: 0,
        previousCount: 0,
      };
    }

    const group = categoryGroups[cat];
    group.count += 1;

    const sevWeight = row.severity ? severityMap[row.severity] : undefined;
    if (sevWeight !== undefined) {
      group.totalSeverityScore += sevWeight;
      group.severityCount += 1;
    }

    if (new Date(row.recorded_at) > new Date(group.lastSeen)) {
      group.lastSeen = row.recorded_at;
    }

    if (new Date(row.recorded_at) >= new Date(fifteenDaysAgo)) {
      group.recentCount += 1;
    } else {
      group.previousCount += 1;
    }
  }

  const result: PestPressureItem[] = [];

  for (const [category, group] of Object.entries(categoryGroups)) {
    const avgSeverity =
      group.severityCount > 0
        ? Number((group.totalSeverityScore / group.severityCount).toFixed(2))
        : 0;

    let trend: TrendDirection = 'stable';
    if (group.recentCount > group.previousCount * 1.2) {
      trend = 'rising';
    } else if (group.recentCount < group.previousCount * 0.8) {
      trend = 'falling';
    }

    result.push({
      category,
      count: group.count,
      avgSeverity,
      lastSeen: group.lastSeen,
      trend,
    });
  }

  return result.sort((a, b) => b.count - a.count);
}

export async function listMonitoringPoints(
  supabase: SupabaseClient,
  orgId: string,
  fieldId?: string
): Promise<MonitoringPointRecord[]> {
  let query = supabase
    .from('agro_monitoring_points')
    .select('*')
    .eq('org_id', orgId)
    .order('created_at', { ascending: false });

  if (fieldId) {
    query = query.eq('field_id', fieldId);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Error al listar puntos de monitoreo: ${error.message}`);
  }

  return (data || []).map((item) => ({
    id: item.id,
    orgId: item.org_id,
    fieldId: item.field_id,
    name: item.name,
    kind: item.kind,
    gpsLat: item.gps_lat,
    gpsLng: item.gps_lng,
    active: item.active,
    createdAt: item.created_at,
  }));
}

export async function createMonitoringPoint(
  supabase: SupabaseClient,
  orgId: string,
  input: MonitoringPointInput
): Promise<MonitoringPointRecord> {
  if (input.gpsLat < -90 || input.gpsLat > 90 || input.gpsLng < -180 || input.gpsLng > 180) {
    throw new Error('Coordenadas GPS fuera de rango válido.');
  }

  const { data: fieldData, error: fieldError } = await supabase
    .from('agro_fields')
    .select('id, org_id')
    .eq('id', input.fieldId)
    .single();

  if (fieldError || !fieldData) {
    throw new Error('El establecimiento asociado no existe.');
  }

  if (fieldData.org_id !== orgId) {
    throw new Error('El establecimiento pertenece a otra organización.');
  }

  const payload = {
    org_id: orgId,
    field_id: input.fieldId,
    name: input.name,
    kind: input.kind,
    gps_lat: input.gpsLat,
    gps_lng: input.gpsLng,
    active: input.active !== undefined ? input.active : true,
  };

  const { data, error } = await supabase
    .from('agro_monitoring_points')
    .insert([payload])
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(`Error al crear punto de monitoreo: ${error?.message || 'Desconocido'}`);
  }

  return {
    id: data.id,
    orgId: data.org_id,
    fieldId: data.field_id,
    name: data.name,
    kind: data.kind,
    gpsLat: data.gps_lat,
    gpsLng: data.gps_lng,
    active: data.active,
    createdAt: data.created_at,
  };
}

export async function toggleMonitoringPoint(
  supabase: SupabaseClient,
  orgId: string,
  pointId: string,
  active: boolean
): Promise<MonitoringPointRecord> {
  const { data, error } = await supabase
    .from('agro_monitoring_points')
    .update({ active })
    .eq('id', pointId)
    .eq('org_id', orgId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(
      `Error al actualizar estado del punto de monitoreo: ${error?.message || 'No encontrado'}`
    );
  }

  return {
    id: data.id,
    orgId: data.org_id,
    fieldId: data.field_id,
    name: data.name,
    kind: data.kind,
    gpsLat: data.gps_lat,
    gpsLng: data.gps_lng,
    active: data.active,
    createdAt: data.created_at,
  };
}
