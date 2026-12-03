'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Leaf,
  Plus,
  Download,
  RefreshCw,
  AlertTriangle,
  FileBadge,
  Activity as ActivityIcon,
  Award,
  ShieldCheck,
  KeyRound,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { LoadingSkeleton } from '@/components/dashboard/widgets/LoadingSkeleton';

// ─── Tipos (contratos reales de server/routes/carbonOrg.ts + carbonOrgReport.ts) ───

interface EmissionFactor {
  category: string;
  scope: 'scope_1' | 'scope_2' | 'scope_3';
  unit: string;
  factor_kg_co2e_per_unit: number;
  source: string | null;
  methodology: string | null;
}

interface EmissionActivity {
  id: string;
  scope: 'scope_1' | 'scope_2' | 'scope_3';
  category: string;
  activity_value: number;
  activity_unit: string;
  activity_date: string;
  co2e_kg: number;
  factor_source?: string | null;
  region?: string | null;
  notes?: string | null;
}

interface Eac {
  id: string;
  certificate_type: string;
  serial_number?: string | null;
  volume_mwh: number;
  generation_source?: string | null;
  country?: string | null;
  vintage_year?: number | null;
  valid_from?: string | null;
  valid_to?: string | null;
  retired?: boolean | null;
  certificate_url?: string | null;
}

interface AttestationResult {
  attestation_hash: string;
  verification_id: string;
  anchored_tx_hash: string | null;
  attested_at: string;
  gross_total_kg_co2e: number;
  verification_type: string;
  accredited: boolean;
}

interface ApiKey {
  id: string;
  name: string;
  permissions?: string[];
  isActive?: boolean;
  is_active?: boolean;
  expiresAt?: string;
  expires_at?: string;
  lastUsedAt?: string | null;
  last_used_at?: string | null;
  createdAt?: string;
  created_at?: string;
}

interface OrgCarbonReport {
  organization_id: string;
  period: { start: string; end: string };
  members_instrumented: number;
  scopes_gross_tCO2e: {
    scope_1: { covered: boolean; value: number };
    scope_2: {
      covered: boolean;
      location_based_tCO2e: number;
      market_based_tCO2e: number | null;
      grid_region: string;
      eac_covered_kwh: number;
      note?: string;
    };
    scope_3: { covered: boolean; value: number };
  };
  scopes_avoided: { scope_2_device_telemetry_tCO2e: number; note: string };
  mitigation: { credits_retired_tCO2e: number; earned_credits_period: number };
  eacs: { registered_mwh: number; applied_kwh: number };
}

interface EsrsPayload {
  data_quality?: { note?: string };
  [key: string]: unknown;
}

interface CarbonForecast {
  method?: string;
  available?: boolean;
  reason?: string;
  months_of_data?: number;
  trend_kg_per_month?: number;
  forecast?: Array<{ month: string; projected_kg: number }>;
  disclaimer?: string;
}

class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function friendlyApiError(e: unknown, fallback: string): string {
  if (e instanceof ApiError) {
    if (e.status === 403) return 'No tenés acceso a esta organización (403).';
    if (e.status === 404) return 'Recurso no encontrado (404).';
  }
  return e instanceof Error ? e.message : fallback;
}

// ─── Helpers ───

const SCOPE_META: Record<string, { label: string; badge: string }> = {
  scope_1: { label: 'Scope 1', badge: 'bg-amber-500/15 text-amber-300 border-amber-500/40' },
  scope_2: { label: 'Scope 2', badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40' },
  scope_3: { label: 'Scope 3', badge: 'bg-violet-500/15 text-violet-300 border-violet-500/40' },
};

const GRID_CATEGORIES = new Set(['grid_electricity', 'cloud_compute']);

function formatCo2e(kg: number): string {
  if (!Number.isFinite(kg)) return '—';
  if (Math.abs(kg) >= 1000)
    return `${(kg / 1000).toLocaleString('es-AR', { maximumFractionDigits: 3 })} t CO₂e`;
  return `${kg.toLocaleString('es-AR', { maximumFractionDigits: 2 })} kg CO₂e`;
}

function formatDate(d?: string | null): string {
  if (!d) return '—';
  const date = new Date(d.length === 10 ? `${d}T00:00:00` : d);
  if (isNaN(date.getTime())) return d;
  return date.toLocaleDateString('es-AR', { year: 'numeric', month: 'short', day: 'numeric' });
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    signal: AbortSignal.timeout(20000),
    ...init,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      (json as { message?: string; error?: string }).message ||
      (json as { error?: string }).error ||
      `HTTP ${res.status}`;
    throw new ApiError(msg, res.status);
  }
  return json as T;
}

const selectCls =
  'w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-sm focus:ring-2 focus:ring-emerald-500 outline-none';
const labelCls = 'block text-[11px] font-medium uppercase tracking-wider text-slate-400 mb-1.5';

// ─── Panel principal ───

export default function OrgEmissionsPanel({ orgId }: { orgId: string }) {
  // Factores
  const [factors, setFactors] = useState<EmissionFactor[] | null>(null);
  const [factorsError, setFactorsError] = useState<string | null>(null);

  // Actividades
  const [activities, setActivities] = useState<EmissionActivity[] | null>(null);
  const [activitiesError, setActivitiesError] = useState<string | null>(null);
  const [scopeFilter, setScopeFilter] = useState('');

  // Form actividad
  const [formScope, setFormScope] = useState<'scope_1' | 'scope_2' | 'scope_3'>('scope_1');
  const [formCategory, setFormCategory] = useState('');
  const [formValue, setFormValue] = useState('');
  const [formDate, setFormDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [formRegion, setFormRegion] = useState('global');
  const [formSource, setFormSource] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [lastCreated, setLastCreated] = useState<EmissionActivity | null>(null);

  // Importación masiva CSV
  const [importOpen, setImportOpen] = useState(false);
  const [importCsv, setImportCsv] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<{
    imported: number;
    failed: number;
    errors: string[];
  } | null>(null);

  // EACs
  const [eacs, setEacs] = useState<Eac[] | null>(null);
  const [eacsError, setEacsError] = useState<string | null>(null);
  const [eacForm, setEacForm] = useState({
    certificate_type: 'REC',
    serial_number: '',
    volume_mwh: '',
    generation_source: '',
    country: '',
    vintage_year: '',
    valid_from: '',
    valid_to: '',
  });
  const [eacSubmitting, setEacSubmitting] = useState(false);
  const [eacError, setEacError] = useState<string | null>(null);

  // Reporte + ESRS + atestación comparten el mismo período seleccionado.
  const [report, setReport] = useState<OrgCarbonReport | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);
  const [period, setPeriod] = useState(() => {
    const end = new Date().toISOString().slice(0, 10);
    const start = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
    return { start, end };
  });
  const [forecast, setForecast] = useState<CarbonForecast | null>(null);
  const [forecastError, setForecastError] = useState<string | null>(null);
  const [esrsNote, setEsrsNote] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const [attesting, setAttesting] = useState(false);
  const [attestResult, setAttestResult] = useState<AttestationResult | null>(null);
  const [attestError, setAttestError] = useState<string | null>(null);

  // API keys B2B
  const [apiKeys, setApiKeys] = useState<ApiKey[] | null>(null);
  const [apiKeysError, setApiKeysError] = useState<string | null>(null);
  const [newKeyName, setNewKeyName] = useState('');
  const [creatingKey, setCreatingKey] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [newRawKey, setNewRawKey] = useState<string | null>(null);

  const base = `/api/v1/carbon/org`;

  const loadFactors = useCallback(async () => {
    setFactorsError(null);
    try {
      const json = await apiFetch<{ factors: EmissionFactor[] }>(`${base}/factors`);
      setFactors(json.factors || []);
    } catch (e) {
      setFactorsError(friendlyApiError(e, 'Error desconocido'));
    }
  }, []);

  const loadActivities = useCallback(async () => {
    setActivitiesError(null);
    try {
      const qs = scopeFilter ? `?scope=${scopeFilter}&limit=200` : '?limit=200';
      const json = await apiFetch<{ activities: EmissionActivity[] }>(
        `${base}/${orgId}/activities${qs}`
      );
      setActivities(json.activities || []);
    } catch (e) {
      setActivitiesError(friendlyApiError(e, 'Error desconocido'));
    }
  }, [orgId, scopeFilter]);

  const loadEacs = useCallback(async () => {
    setEacsError(null);
    try {
      const json = await apiFetch<{ eacs: Eac[] }>(`${base}/${orgId}/eacs`);
      setEacs(json.eacs || []);
    } catch (e) {
      setEacsError(friendlyApiError(e, 'Error desconocido'));
    }
  }, [orgId]);

  // El reporte depende del período seleccionado: al cambiar Desde/Hasta se
  // recarga automáticamente (loadReport cambia de identidad → effect).
  const loadReport = useCallback(async () => {
    setReportError(null);
    const start = period.start;
    const end = period.end;
    if (!start || !end || start >= end) {
      setReport(null);
      setReportError('Período inválido: "Desde" debe ser anterior a "Hasta".');
      return;
    }
    try {
      const json = await apiFetch<OrgCarbonReport>(
        `${base}/${orgId}/report?period_start=${encodeURIComponent(start)}&period_end=${encodeURIComponent(end)}`
      );
      setReport(json);
    } catch (e) {
      setReportError(friendlyApiError(e, 'Error desconocido'));
    }
  }, [orgId, period.start, period.end]);

  const loadForecast = useCallback(async () => {
    setForecastError(null);
    try {
      const json = await apiFetch<CarbonForecast>(`${base}/${orgId}/forecast?months=12`);
      setForecast(json);
    } catch (e) {
      // 404 = org sin miembros instrumentados; se muestra como estado honesto.
      setForecast(null);
      setForecastError(friendlyApiError(e, 'Error desconocido'));
    }
  }, [orgId]);

  useEffect(() => {
    void loadFactors();
  }, [loadFactors]);

  useEffect(() => {
    void loadReport();
    void loadForecast();
  }, [loadReport, loadForecast]);

  const loadApiKeys = useCallback(async () => {
    setApiKeysError(null);
    try {
      const json = await apiFetch<{ api_keys: ApiKey[] }>(`${base}/${orgId}/api-keys`);
      setApiKeys(json.api_keys || []);
    } catch (e) {
      setApiKeysError(friendlyApiError(e, 'Error desconocido'));
    }
  }, [orgId]);

  useEffect(() => {
    void loadActivities();
    void loadEacs();
    void loadApiKeys();
  }, [loadActivities, loadEacs, loadApiKeys]);

  const handleCreateKey = async () => {
    setCreatingKey(true);
    setKeyError(null);
    setNewRawKey(null);
    try {
      const json = await apiFetch<{ api_key: { key: string } }>(`${base}/${orgId}/api-keys`, {
        method: 'POST',
        body: JSON.stringify({ name: newKeyName.trim() || 'api-key' }),
      });
      setNewRawKey(json.api_key.key);
      setNewKeyName('');
      await loadApiKeys();
    } catch (e) {
      setKeyError(friendlyApiError(e, 'Error desconocido'));
    } finally {
      setCreatingKey(false);
    }
  };

  const handleRevokeKey = async (id: string) => {
    setKeyError(null);
    try {
      await apiFetch<{ revoked: boolean }>(`${base}/${orgId}/api-keys/${id}`, { method: 'DELETE' });
      await loadApiKeys();
    } catch (e) {
      setKeyError(friendlyApiError(e, 'Error desconocido'));
    }
  };

  // Categorías disponibles para el scope elegido
  const categoriesForScope = useMemo(() => {
    if (!factors) return [];
    const list = factors.filter((f) => f.scope === formScope);
    // Scope 2: el backend solo acepta categorías grid
    if (formScope === 'scope_2') return list.filter((f) => GRID_CATEGORIES.has(f.category));
    return list;
  }, [factors, formScope]);

  const selectedFactor = useMemo(
    () => categoriesForScope.find((f) => f.category === formCategory) || null,
    [categoriesForScope, formCategory]
  );

  const handleScopeChange = (scope: 'scope_1' | 'scope_2' | 'scope_3') => {
    setFormScope(scope);
    setFormCategory('');
  };

  const handleSubmitActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFactor || submitting) return;
    const value = Number(formValue);
    if (!Number.isFinite(value) || value < 0) {
      setFormError('El valor de la actividad debe ser un número mayor o igual a 0.');
      return;
    }
    setSubmitting(true);
    setFormError(null);
    setLastCreated(null);
    try {
      const body: Record<string, unknown> = {
        scope: formScope,
        category: formCategory,
        activity_value: value,
        activity_unit: selectedFactor.unit,
        activity_date: formDate,
      };
      if (formScope === 'scope_2') body.region = formRegion || 'global';
      if (formSource.trim()) body.source = formSource.trim();
      if (formNotes.trim()) body.notes = formNotes.trim();

      const json = await apiFetch<{ activity: EmissionActivity }>(`${base}/${orgId}/activities`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setLastCreated(json.activity);
      setFormValue('');
      setFormNotes('');
      setFormSource('');
      void loadActivities();
      void loadReport();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo registrar la actividad.');
    } finally {
      setSubmitting(false);
    }
  };

  // Parseo CSV mínimo: separador ; o , ; decimales con coma se normalizan.
  // Columnas por header (aliases es/en): fecha|date|activity_date,
  // scope, categoria|category, valor|value|activity_value,
  // region?, fuente|source?, notas|notes?
  const handleImportCsv = async () => {
    if (importing || !factors) return;
    setImporting(true);
    setImportError(null);
    setImportResult(null);
    try {
      const lines = importCsv
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        setImportError('El CSV necesita una fila de encabezado y al menos una fila de datos.');
        return;
      }

      const header = lines[0]
        .toLowerCase()
        .split(/[;,]/)
        .map((h) => h.trim());
      const col = (names: string[]) => header.findIndex((h) => names.includes(h));
      const iDate = col(['fecha', 'date', 'activity_date']);
      const iScope = col(['scope']);
      const iCat = col(['categoria', 'category']);
      const iVal = col(['valor', 'value', 'activity_value']);
      const iRegion = col(['region', 'region_de_red']);
      const iSource = col(['fuente', 'source']);
      const iNotes = col(['notas', 'notes']);
      if (iDate < 0 || iScope < 0 || iCat < 0 || iVal < 0) {
        setImportError('Encabezado inválido. Columnas requeridas: fecha, scope, categoria, valor.');
        return;
      }

      const unitFor = (category: string, scope?: string) => {
        const matches = (factors || []).filter(
          (f) => f.category === category && (!scope || f.scope === scope)
        );
        return matches[0]?.unit ?? null;
      };

      const activities: Record<string, unknown>[] = [];
      const rowErrors: string[] = [];
      for (let i = 1; i < lines.length; i++) {
        const cells = lines[i].split(/[;,]/).map((c) => c.trim());
        const scope = cells[iScope];
        const category = cells[iCat];
        const valueRaw = cells[iVal]?.replace(',', '.');
        const value = Number(valueRaw);
        const unit = unitFor(category, scope);
        if (!scope || !category || !Number.isFinite(value) || value < 0 || !unit) {
          rowErrors.push(`Fila ${i + 1}: datos inválidos (${cells.slice(0, 4).join(' | ')})`);
          continue;
        }
        const row: Record<string, unknown> = {
          scope,
          category,
          activity_value: value,
          activity_unit: unit,
          activity_date: cells[iDate],
        };
        const region = iRegion >= 0 ? cells[iRegion] : '';
        if (region) row.region = region;
        const source = iSource >= 0 ? cells[iSource] : '';
        if (source) row.source = source;
        const notes = iNotes >= 0 ? cells[iNotes] : '';
        if (notes) row.notes = notes;
        activities.push(row);
      }

      if (activities.length === 0) {
        setImportError('Ninguna fila válida para importar.');
        return;
      }
      if (activities.length > 200) {
        setImportError('Máximo 200 filas por importación.');
        return;
      }

      const json = await apiFetch<{
        imported: number;
        failed: number;
        results: Array<{ index: number; ok: boolean; error?: string }>;
      }>(`${base}/${orgId}/activities/import`, {
        method: 'POST',
        body: JSON.stringify({ activities }),
      });

      const errors = [
        ...rowErrors,
        ...(json.results || [])
          .filter((r) => !r.ok)
          .map((r) => `Fila ${r.index + 1}: ${r.error || 'error'}`),
      ];
      setImportResult({ imported: json.imported, failed: json.failed + rowErrors.length, errors });
      if (json.imported > 0) {
        void loadActivities();
        void loadReport();
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'No se pudo importar el CSV.');
    } finally {
      setImporting(false);
    }
  };

  const handleSubmitEac = async (e: React.FormEvent) => {
    e.preventDefault();
    if (eacSubmitting) return;
    const volume = Number(eacForm.volume_mwh);
    if (!Number.isFinite(volume) || volume <= 0) {
      setEacError('El volumen (MWh) debe ser un número mayor a 0.');
      return;
    }
    setEacSubmitting(true);
    setEacError(null);
    try {
      const body: Record<string, unknown> = {
        certificate_type: eacForm.certificate_type,
        volume_mwh: volume,
      };
      if (eacForm.serial_number.trim()) body.serial_number = eacForm.serial_number.trim();
      if (eacForm.generation_source.trim())
        body.generation_source = eacForm.generation_source.trim();
      if (eacForm.country.trim()) body.country = eacForm.country.trim();
      if (eacForm.vintage_year.trim()) body.vintage_year = Number(eacForm.vintage_year);
      if (eacForm.valid_from) body.valid_from = eacForm.valid_from;
      if (eacForm.valid_to) body.valid_to = eacForm.valid_to;

      await apiFetch<{ eac: Eac }>(`${base}/${orgId}/eacs`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setEacForm({
        certificate_type: 'REC',
        serial_number: '',
        volume_mwh: '',
        generation_source: '',
        country: '',
        vintage_year: '',
        valid_from: '',
        valid_to: '',
      });
      void loadEacs();
      void loadReport();
    } catch (err) {
      setEacError(err instanceof Error ? err.message : 'No se pudo registrar el certificado.');
    } finally {
      setEacSubmitting(false);
    }
  };

  const handleDownloadEsrs = async () => {
    if (downloading) return;
    setDownloading(true);
    setEsrsNote(null);
    try {
      const qs = `?period_start=${encodeURIComponent(period.start)}&period_end=${encodeURIComponent(period.end)}`;
      const json = await apiFetch<EsrsPayload>(`${base}/${orgId}/esrs/e1${qs}`);
      if (json.data_quality?.note) setEsrsNote(json.data_quality.note);
      const blob = new Blob([JSON.stringify(json, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `esrs-e1-${orgId}-${period.start}_a_${period.end}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setEsrsNote(err instanceof Error ? err.message : 'No se pudo generar el export ESRS E1.');
    } finally {
      setDownloading(false);
    }
  };

  const handleAttest = async () => {
    if (attesting) return;
    setAttesting(true);
    setAttestError(null);
    setAttestResult(null);
    try {
      const qs = `?period_start=${encodeURIComponent(period.start)}&period_end=${encodeURIComponent(period.end)}`;
      const json = await apiFetch<AttestationResult>(`${base}/${orgId}/attest${qs}`, {
        method: 'POST',
      });
      setAttestResult(json);
    } catch (err) {
      setAttestError(err instanceof Error ? err.message : 'No se pudo atestar el inventario.');
    } finally {
      setAttesting(false);
    }
  };

  const refreshAll = () => {
    void loadFactors();
    void loadActivities();
    void loadEacs();
    void loadApiKeys();
    void loadReport();
    void loadForecast();
  };

  return (
    <div className="space-y-6">
      {/* ── Resumen del período ─────────────────────────────── */}
      <Card className="border-emerald-500/30 bg-slate-900/60">
        <CardHeader className="pb-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-white">
                <Leaf className="h-5 w-5 text-emerald-400" aria-hidden />
                Inventario de emisiones de la organización
              </CardTitle>
              <CardDescription>
                Actividades declaradas (Scope 1/2/3), certificados de energía renovable y reporte
                ESRS E1 — últimos 12 meses
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={refreshAll}>
                <RefreshCw className="mr-2 h-4 w-4" aria-hidden />
                Actualizar
              </Button>
              <Button
                size="sm"
                onClick={() => void handleDownloadEsrs()}
                disabled={downloading}
                className="bg-emerald-600 hover:bg-emerald-500 text-white"
              >
                <Download className="mr-2 h-4 w-4" aria-hidden />
                {downloading ? 'Generando…' : 'Descargar ESRS E1'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleAttest()}
                disabled={attesting}
                className="border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10"
              >
                <ShieldCheck className="mr-2 h-4 w-4" aria-hidden />
                {attesting ? 'Atestando…' : 'Atestar inventario'}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {reportError && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
              No se pudo cargar el resumen del período: {reportError}
            </div>
          )}

          {/* Selector de período: aplica al resumen, al export ESRS y a la atestación */}
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className={labelCls} htmlFor="esrs-start">
                Desde
              </label>
              <Input
                id="esrs-start"
                type="date"
                value={period.start}
                onChange={(e) => setPeriod({ ...period, start: e.target.value })}
                className="w-40 bg-slate-900 border-slate-700"
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="esrs-end">
                Hasta
              </label>
              <Input
                id="esrs-end"
                type="date"
                value={period.end}
                onChange={(e) => setPeriod({ ...period, end: e.target.value })}
                className="w-40 bg-slate-900 border-slate-700"
              />
            </div>
            {report && (
              <p className="text-xs text-slate-400 pb-2">
                {report.members_instrumented}{' '}
                {report.members_instrumented === 1
                  ? 'miembro instrumentado'
                  : 'miembros instrumentados'}{' '}
                · Retiros: {report.mitigation.credits_retired_tCO2e.toFixed(2)} t CO₂e
              </p>
            )}
          </div>

          {/* Resultado de la atestación */}
          {attestError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
              {attestError}
            </div>
          )}
          {attestResult && (
            <div className="p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/30 space-y-2">
              <p className="text-sm font-medium text-emerald-300 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4" aria-hidden />
                Inventario atestado — {attestResult.gross_total_kg_co2e.toFixed(1)} kg CO₂e
              </p>
              <p className="text-xs text-slate-400 break-all">
                Hash SHA-256:{' '}
                <span className="font-mono text-slate-300">{attestResult.attestation_hash}</span>
              </p>
              {attestResult.anchored_tx_hash && (
                <p className="text-xs text-slate-400 break-all">
                  Anclado en L1 (tx):{' '}
                  <span className="font-mono text-slate-300">{attestResult.anchored_tx_hash}</span>
                </p>
              )}
              <p className="text-xs text-amber-300/80">
                Atestación propia (self-attestation) — no equivale a verificación acreditada ISO
                14065.
              </p>
            </div>
          )}
          {esrsNote && (
            <p className="text-xs text-slate-400 flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" aria-hidden />
              {esrsNote}
            </p>
          )}

          {/* Scopes gross */}
          {report ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded border ${SCOPE_META.scope_1.badge}`}
                  >
                    {SCOPE_META.scope_1.label}
                  </span>
                  {!report.scopes_gross_tCO2e.scope_1.covered && (
                    <span className="text-[10px] text-slate-500">sin declarar</span>
                  )}
                </div>
                <p className="text-2xl font-bold text-white mt-2">
                  {report.scopes_gross_tCO2e.scope_1.value.toFixed(3)}
                  <span className="text-sm font-medium text-slate-400 ml-1">t CO₂e</span>
                </p>
                <p className="text-[11px] text-slate-500 mt-1">Emisiones directas declaradas</p>
              </div>
              <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-4">
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded border ${SCOPE_META.scope_2.badge}`}
                  >
                    {SCOPE_META.scope_2.label}
                  </span>
                  {!report.scopes_gross_tCO2e.scope_2.covered && (
                    <span className="text-[10px] text-slate-500">sin declarar</span>
                  )}
                </div>
                <p className="text-2xl font-bold text-white mt-2">
                  {(
                    report.scopes_gross_tCO2e.scope_2.market_based_tCO2e ??
                    report.scopes_gross_tCO2e.scope_2.location_based_tCO2e
                  ).toFixed(3)}
                  <span className="text-sm font-medium text-slate-400 ml-1">t CO₂e</span>
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {report.scopes_gross_tCO2e.scope_2.market_based_tCO2e != null
                    ? 'Market-based (ajustado por EACs)'
                    : 'Location-based'}{' '}
                  · red {report.scopes_gross_tCO2e.scope_2.grid_region}
                </p>
                {report.scopes_gross_tCO2e.scope_2.note && (
                  <p className="text-[10px] text-amber-400/80 mt-1">
                    {report.scopes_gross_tCO2e.scope_2.note}
                  </p>
                )}
              </div>
              <div className="rounded-xl border border-violet-500/30 bg-violet-500/5 p-4">
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded border ${SCOPE_META.scope_3.badge}`}
                  >
                    {SCOPE_META.scope_3.label}
                  </span>
                  {!report.scopes_gross_tCO2e.scope_3.covered && (
                    <span className="text-[10px] text-slate-500">sin declarar</span>
                  )}
                </div>
                <p className="text-2xl font-bold text-white mt-2">
                  {report.scopes_gross_tCO2e.scope_3.value.toFixed(3)}
                  <span className="text-sm font-medium text-slate-400 ml-1">t CO₂e</span>
                </p>
                <p className="text-[11px] text-slate-500 mt-1">Cadena de valor declarada</p>
              </div>
            </div>
          ) : (
            !reportError && <LoadingSkeleton cardsCount={1} hasHero={false} hasCharts={false} />
          )}

          {/* ── Scope 2 evitado (telemetría) + mitigación + forecast ── */}
          {report && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Scope 2 evitado (telemetría)
                </p>
                <p className="text-lg font-bold text-emerald-300 mt-1">
                  {report.scopes_avoided.scope_2_device_telemetry_tCO2e.toFixed(3)}
                  <span className="text-xs font-medium text-slate-400 ml-1">t CO₂e</span>
                </p>
                <p className="text-[10px] text-slate-500 mt-1 leading-snug">
                  {report.scopes_avoided.note ||
                    'Reducción medida por dispositivos, no inventario gross.'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Mitigación
                </p>
                <p className="text-lg font-bold text-white mt-1">
                  {report.mitigation.credits_retired_tCO2e.toFixed(2)}
                  <span className="text-xs font-medium text-slate-400 ml-1">t CO₂e retirados</span>
                </p>
                <p className="text-[10px] text-slate-500 mt-1">
                  Créditos ganados en el período:{' '}
                  {report.mitigation.earned_credits_period.toLocaleString('es-AR')}
                </p>
              </div>
              <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Proyección de reducción (OLS)
                </p>
                {forecastError ? (
                  <p className="text-xs text-amber-300/90 mt-1">{forecastError}</p>
                ) : forecast === null ? (
                  <p className="text-xs text-slate-500 mt-1">Cargando…</p>
                ) : !forecast.available ? (
                  <p className="text-xs text-slate-500 mt-1">
                    Sin datos suficientes ({forecast.months_of_data ?? 0} meses) para proyectar.
                  </p>
                ) : (
                  <>
                    <p className="text-lg font-bold text-white mt-1">
                      {(forecast.trend_kg_per_month ?? 0) >= 0 ? '+' : ''}
                      {((forecast.trend_kg_per_month ?? 0) / 1000).toLocaleString('es-AR', {
                        maximumFractionDigits: 2,
                      })}
                      <span className="text-xs font-medium text-slate-400 ml-1">t CO₂e/mes</span>
                    </p>
                    {forecast.forecast && forecast.forecast.length > 0 && (
                      <p className="text-[10px] text-slate-500 mt-1 truncate">
                        Próx. {forecast.forecast[0].month}:{' '}
                        {(forecast.forecast[0].projected_kg / 1000).toLocaleString('es-AR', {
                          maximumFractionDigits: 2,
                        })}{' '}
                        t CO₂e
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
          {forecast?.disclaimer && (
            <p className="text-[10px] text-slate-600">{forecast.disclaimer}</p>
          )}
        </CardContent>
      </Card>

      {/* ── Formulario de actividad ─────────────────────────── */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-white text-base">
            <Plus className="h-4 w-4 text-emerald-400" aria-hidden />
            Registrar actividad
          </CardTitle>
          <CardDescription>
            Las emisiones se calculan con el factor del catálogo según categoría, unidad y región de
            red.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {factorsError ? (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden />
              No se pudo cargar el catálogo de factores: {factorsError}
            </div>
          ) : factors === null ? (
            <LoadingSkeleton cardsCount={1} hasHero={false} hasCharts={false} />
          ) : (
            <form onSubmit={handleSubmitActivity} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className={labelCls} htmlFor="fld-scope">
                    Scope
                  </label>
                  <select
                    id="fld-scope"
                    className={selectCls}
                    value={formScope}
                    onChange={(e) => handleScopeChange(e.target.value as typeof formScope)}
                  >
                    <option value="scope_1">Scope 1 — Directas</option>
                    <option value="scope_2">Scope 2 — Energía eléctrica</option>
                    <option value="scope_3">Scope 3 — Cadena de valor</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls} htmlFor="fld-categoria-actividad">
                    Categoría / actividad
                  </label>
                  <select
                    id="fld-categoria-actividad"
                    className={selectCls}
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    required
                  >
                    <option value="">Seleccioná una categoría</option>
                    {categoriesForScope.map((f) => (
                      <option key={`${f.scope}:${f.category}`} value={f.category}>
                        {f.category} ({f.unit})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls} htmlFor="activity-valor">
                    Valor {selectedFactor ? `(${selectedFactor.unit})` : ''}
                  </label>
                  <Input
                    id="activity-valor"
                    type="number"
                    min="0"
                    step="any"
                    value={formValue}
                    onChange={(e) => setFormValue(e.target.value)}
                    placeholder="0"
                    required
                    disabled={!selectedFactor}
                    className="bg-slate-900 border-slate-700"
                  />
                </div>
                <div>
                  <label className={labelCls} htmlFor="activity-fecha">
                    Fecha
                  </label>
                  <Input
                    id="activity-fecha"
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    required
                    className="bg-slate-900 border-slate-700"
                  />
                </div>
                {formScope === 'scope_2' && (
                  <div>
                    <label className={labelCls} htmlFor="fld-region-de-red-opcional">
                      Región de red (opcional)
                    </label>
                    <select
                      id="fld-region-de-red-opcional"
                      className={selectCls}
                      value={formRegion}
                      onChange={(e) => setFormRegion(e.target.value)}
                    >
                      <option value="global">Global</option>
                      <option value="latam">Latinoamérica</option>
                      <option value="europe">Europa</option>
                      <option value="north_america">Norteamérica</option>
                    </select>
                    <p className="text-[10px] text-slate-500 mt-1">
                      Define el factor de emisión de la red eléctrica (kWh).
                    </p>
                  </div>
                )}
                <div>
                  <label className={labelCls} htmlFor="activity-fuente">
                    Fuente (opcional)
                  </label>
                  <Input
                    id="activity-fuente"
                    value={formSource}
                    onChange={(e) => setFormSource(e.target.value)}
                    placeholder="Factura, medición, estimación…"
                    className="bg-slate-900 border-slate-700"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className={labelCls} htmlFor="activity-notas">
                    Notas (opcional)
                  </label>
                  <Input
                    id="activity-notas"
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="Detalle de la actividad"
                    className="bg-slate-900 border-slate-700"
                  />
                </div>
              </div>

              {/* Preview del factor */}
              {selectedFactor && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-xs text-slate-300 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>
                    Factor aplicado:{' '}
                    <strong className="text-emerald-300">
                      {selectedFactor.factor_kg_co2e_per_unit} kg CO₂e / {selectedFactor.unit}
                    </strong>
                  </span>
                  {GRID_CATEGORIES.has(selectedFactor.category) ? (
                    <span className="text-slate-400">
                      Categoría de red: el servidor aplica el factor regional real del mix
                      eléctrico.
                    </span>
                  ) : (
                    selectedFactor.source && (
                      <span className="text-slate-500">Fuente: {selectedFactor.source}</span>
                    )
                  )}
                </div>
              )}

              {formError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
                  {formError}
                </div>
              )}
              {lastCreated && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">
                  Actividad registrada: <strong>{formatCo2e(Number(lastCreated.co2e_kg))}</strong>
                </div>
              )}

              <Button
                type="submit"
                disabled={submitting || !selectedFactor || !formValue || !formDate}
                className="bg-emerald-600 hover:bg-emerald-500 text-white"
              >
                {submitting ? 'Registrando…' : 'Registrar actividad'}
              </Button>
            </form>
          )}

          {/* Importación masiva CSV */}
          <div className="mt-6 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={() => setImportOpen((v) => !v)}
              className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden />
              {importOpen ? 'Ocultar importación masiva' : 'Importar actividades desde CSV'}
            </button>
            {importOpen && (
              <div className="mt-3 space-y-3">
                <p className="text-[11px] text-slate-500">
                  Columnas:{' '}
                  <code className="text-slate-400">
                    fecha;scope;categoria;valor[;region][;fuente][;notas]
                  </code>
                  . La unidad se resuelve del catálogo de factores. Separador{' '}
                  <code className="text-slate-400">;</code> o{' '}
                  <code className="text-slate-400">,</code>. Máximo 200 filas por archivo.
                </p>
                <textarea
                  value={importCsv}
                  onChange={(e) => setImportCsv(e.target.value)}
                  rows={6}
                  placeholder={
                    'fecha;scope;categoria;valor;region;fuente\n2026-11-01;scope_1;stationary_combustion_natgas;500;;factura_gas\n2026-11-05;scope_3;business_travel_flight_domestic;300;;;pasajes'
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-xs font-mono focus:ring-2 focus:ring-emerald-500 outline-none"
                />
                {importError && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
                    {importError}
                  </div>
                )}
                {importResult && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs space-y-1">
                    <p>
                      Importadas: <strong>{importResult.imported}</strong> · Fallidas:{' '}
                      <strong>{importResult.failed}</strong>
                    </p>
                    {importResult.errors.length > 0 && (
                      <ul className="list-disc list-inside text-amber-300/90 space-y-0.5">
                        {importResult.errors.slice(0, 10).map((err, i) => (
                          <li key={i}>{err}</li>
                        ))}
                        {importResult.errors.length > 10 && (
                          <li>…y {importResult.errors.length - 10} errores más</li>
                        )}
                      </ul>
                    )}
                  </div>
                )}
                <Button
                  type="button"
                  size="sm"
                  disabled={importing || !importCsv.trim()}
                  onClick={() => void handleImportCsv()}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white"
                >
                  {importing ? 'Importando…' : 'Importar'}
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* ── Lista de actividades ────────────────────────────── */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-white text-base">
                <ActivityIcon className="h-4 w-4 text-cyan-400" aria-hidden />
                Actividades registradas
              </CardTitle>
              <CardDescription>Declaradas por la organización, ordenadas por fecha</CardDescription>
            </div>
            <select
              className={`${selectCls} sm:w-44`}
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value)}
              aria-label="Filtrar por scope"
            >
              <option value="">Todos los scopes</option>
              <option value="scope_1">Scope 1</option>
              <option value="scope_2">Scope 2</option>
              <option value="scope_3">Scope 3</option>
            </select>
          </div>
        </CardHeader>
        <CardContent>
          {activitiesError ? (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
              {activitiesError}
            </div>
          ) : activities === null ? (
            <LoadingSkeleton cardsCount={1} hasHero={false} hasCharts={false} />
          ) : activities.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-8">
              Sin actividades registradas — declaradas por la organización.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-700 text-left text-slate-400">
                    <th className="py-2 pr-4 font-medium">Fecha</th>
                    <th className="py-2 pr-4 font-medium">Scope</th>
                    <th className="py-2 pr-4 font-medium">Categoría</th>
                    <th className="py-2 pr-4 font-medium">Valor</th>
                    <th className="py-2 pr-4 font-medium">Emisiones</th>
                    <th className="py-2 font-medium">Fuente factor</th>
                  </tr>
                </thead>
                <tbody>
                  {activities.map((a) => (
                    <tr key={a.id} className="border-b border-slate-800 last:border-0">
                      <td className="py-2.5 pr-4 text-slate-300 whitespace-nowrap">
                        {formatDate(a.activity_date)}
                      </td>
                      <td className="py-2.5 pr-4">
                        <Badge variant="outline" className={SCOPE_META[a.scope]?.badge || ''}>
                          {SCOPE_META[a.scope]?.label || a.scope}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-4 text-slate-300">{a.category}</td>
                      <td className="py-2.5 pr-4 text-slate-300 whitespace-nowrap">
                        {Number(a.activity_value).toLocaleString('es-AR')} {a.activity_unit}
                      </td>
                      <td className="py-2.5 pr-4 font-medium text-emerald-300 whitespace-nowrap">
                        {formatCo2e(Number(a.co2e_kg))}
                      </td>
                      <td className="py-2.5 text-slate-500 text-xs max-w-[180px] truncate">
                        {a.factor_source || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── EACs ────────────────────────────────────────────── */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-white text-base">
            <FileBadge className="h-4 w-4 text-emerald-400" aria-hidden />
            Certificados de energía renovable (EACs / RECs)
          </CardTitle>
          <CardDescription>
            Atributos energéticos que ajustan el reporte market-based de Scope 2.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {eacsError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
              {eacsError}
            </div>
          )}

          <form onSubmit={handleSubmitEac} className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className={labelCls} htmlFor="fld-tipo">
                Tipo
              </label>
              <select
                id="fld-tipo"
                className={selectCls}
                value={eacForm.certificate_type}
                onChange={(e) => setEacForm({ ...eacForm, certificate_type: e.target.value })}
              >
                <option value="REC">REC</option>
                <option value="GO">GO (Garantía de Origen)</option>
                <option value="I-REC">I-REC</option>
                <option value="other">Otro</option>
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="eac-volumen">
                Volumen (MWh) *
              </label>
              <Input
                id="eac-volumen"
                type="number"
                min="0"
                step="any"
                value={eacForm.volume_mwh}
                onChange={(e) => setEacForm({ ...eacForm, volume_mwh: e.target.value })}
                required
                className="bg-slate-900 border-slate-700"
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="eac-serie">
                Número de serie
              </label>
              <Input
                id="eac-serie"
                value={eacForm.serial_number}
                onChange={(e) => setEacForm({ ...eacForm, serial_number: e.target.value })}
                className="bg-slate-900 border-slate-700"
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="eac-anio">
                Año de generación
              </label>
              <Input
                id="eac-anio"
                type="number"
                min="2000"
                max="2100"
                value={eacForm.vintage_year}
                onChange={(e) => setEacForm({ ...eacForm, vintage_year: e.target.value })}
                className="bg-slate-900 border-slate-700"
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="eac-desde">
                Válido desde
              </label>
              <Input
                id="eac-desde"
                type="date"
                value={eacForm.valid_from}
                onChange={(e) => setEacForm({ ...eacForm, valid_from: e.target.value })}
                className="bg-slate-900 border-slate-700"
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="eac-hasta">
                Válido hasta
              </label>
              <Input
                id="eac-hasta"
                type="date"
                value={eacForm.valid_to}
                onChange={(e) => setEacForm({ ...eacForm, valid_to: e.target.value })}
                className="bg-slate-900 border-slate-700"
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="eac-fuente">
                Fuente de generación
              </label>
              <Input
                id="eac-fuente"
                value={eacForm.generation_source}
                onChange={(e) => setEacForm({ ...eacForm, generation_source: e.target.value })}
                placeholder="Eólica, solar…"
                className="bg-slate-900 border-slate-700"
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="eac-pais">
                País
              </label>
              <Input
                id="eac-pais"
                value={eacForm.country}
                onChange={(e) => setEacForm({ ...eacForm, country: e.target.value })}
                className="bg-slate-900 border-slate-700"
              />
            </div>
            <div className="md:col-span-4 flex items-center gap-3">
              {eacError && <p className="text-xs text-red-300">{eacError}</p>}
              <Button
                type="submit"
                disabled={eacSubmitting || !eacForm.volume_mwh}
                className="bg-emerald-600 hover:bg-emerald-500 text-white"
              >
                {eacSubmitting ? 'Registrando…' : 'Registrar certificado'}
              </Button>
            </div>
          </form>

          {eacs === null ? (
            <LoadingSkeleton cardsCount={1} hasHero={false} hasCharts={false} />
          ) : eacs.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-6">
              Sin certificados registrados. Los EACs vigentes descuentan el Scope 2 market-based.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-700 text-left text-slate-400">
                    <th className="py-2 pr-4 font-medium">Tipo</th>
                    <th className="py-2 pr-4 font-medium">Volumen</th>
                    <th className="py-2 pr-4 font-medium">Vintage</th>
                    <th className="py-2 pr-4 font-medium">Vigencia</th>
                    <th className="py-2 pr-4 font-medium">Estado</th>
                    <th className="py-2 font-medium">Serie</th>
                  </tr>
                </thead>
                <tbody>
                  {eacs.map((e) => (
                    <tr key={e.id} className="border-b border-slate-800 last:border-0">
                      <td className="py-2.5 pr-4">
                        <Badge variant="outline" className="border-emerald-500/40 text-emerald-300">
                          {e.certificate_type}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-4 text-slate-300">
                        {Number(e.volume_mwh).toLocaleString('es-AR')} MWh
                      </td>
                      <td className="py-2.5 pr-4 text-slate-300">{e.vintage_year ?? '—'}</td>
                      <td className="py-2.5 pr-4 text-slate-400 text-xs whitespace-nowrap">
                        {formatDate(e.valid_from)} → {formatDate(e.valid_to)}
                      </td>
                      <td className="py-2.5 pr-4">
                        {e.retired ? (
                          <Badge variant="secondary">Retirado</Badge>
                        ) : (
                          <Badge variant="outline" className="border-cyan-500/40 text-cyan-300">
                            Vigente
                          </Badge>
                        )}
                      </td>
                      <td className="py-2.5 text-slate-500 text-xs">{e.serial_number || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {report && (
            <p className="text-xs text-slate-500 flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-emerald-400" aria-hidden />
              EACs registrados: {report.eacs.registered_mwh.toLocaleString('es-AR')} MWh · aplicados
              al consumo declarado:{' '}
              {(report.eacs.applied_kwh / 1000).toLocaleString('es-AR', {
                maximumFractionDigits: 1,
              })}{' '}
              MWh
            </p>
          )}
        </CardContent>
      </Card>

      {/* ── API keys B2B ─────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="w-4 h-4 text-emerald-400" aria-hidden />
            Claves API (Carbon API B2B)
          </CardTitle>
          <CardDescription>
            Permiten a sistemas externos (ERP, consultoras, reguladores) leer el reporte de esta
            organización vía <code className="text-xs">GET /api/public/v1/carbon/report</code> con
            header <code className="text-xs">X-API-Key</code>. La clave cruda se muestra una sola
            vez al crearla.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {apiKeysError && <p className="text-sm text-rose-400">{apiKeysError}</p>}

          {newRawKey && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-1">
              <p className="text-xs font-medium text-emerald-300">
                Clave creada — copiala ahora, no se vuelve a mostrar:
              </p>
              <code className="block text-xs break-all text-emerald-200">{newRawKey}</code>
            </div>
          )}

          <div className="flex gap-2">
            <input
              type="text"
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              placeholder="Nombre de la clave (ej: erp-produccion)"
              maxLength={120}
              className="flex-1 rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
            <Button size="sm" onClick={handleCreateKey} disabled={creatingKey}>
              {creatingKey ? 'Creando…' : 'Crear clave'}
            </Button>
          </div>
          {keyError && <p className="text-sm text-rose-400">{keyError}</p>}

          {apiKeys === null ? (
            <p className="text-sm text-slate-500">Cargando claves…</p>
          ) : apiKeys.length === 0 ? (
            <p className="text-sm text-slate-500">
              Sin claves activas. Solo owner/admin puede crearlas.
            </p>
          ) : (
            <ul className="space-y-2">
              {apiKeys.map((k) => {
                const active = k.isActive ?? k.is_active ?? false;
                const expires = k.expiresAt ?? k.expires_at;
                const lastUsed = k.lastUsedAt ?? k.last_used_at;
                return (
                  <li
                    key={k.id}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-200 truncate">{k.name}</p>
                      <p className="text-xs text-slate-500">
                        {active ? 'Activa' : 'Revocada'}
                        {expires ? ` · vence ${new Date(expires).toLocaleDateString('es-AR')}` : ''}
                        {lastUsed
                          ? ` · último uso ${new Date(lastUsed).toLocaleDateString('es-AR')}`
                          : ' · sin uso'}
                      </p>
                    </div>
                    {active && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-rose-400 border-rose-500/30 hover:bg-rose-500/10"
                        onClick={() => handleRevokeKey(k.id)}
                      >
                        Revocar
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
