'use client';

import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowRight, Award, FileBadge, Plus, RefreshCw, Tv, Zap } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';
import {
  apiErrorMessage,
  fmtCo2Grams,
  fmtDate,
  fmtNum,
  isRecord,
  type EacRecord,
  type OrgCarbonReport,
  type SmartTvFleetData,
} from './types';

interface EnergyEacsFleetPanelProps {
  orgId: string;
  onMutated?: () => void;
}

const inputCls =
  'w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400';
const labelCls = 'block text-xs font-medium text-slate-300 mb-1.5';

export function EnergyEacsFleetPanel({ orgId, onMutated }: EnergyEacsFleetPanelProps) {
  const uid = useId();

  const [report, setReport] = useState<OrgCarbonReport | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);

  const [eacs, setEacs] = useState<EacRecord[] | null>(null);
  const [eacsError, setEacsError] = useState<string | null>(null);

  const [fleet, setFleet] = useState<SmartTvFleetData | null>(null);
  const [fleetError, setFleetError] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  // Form EAC
  const [certificateType, setCertificateType] = useState('REC');
  const [volumeMwh, setVolumeMwh] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [generationSource, setGenerationSource] = useState('');
  const [country, setCountry] = useState('');
  const [vintageYear, setVintageYear] = useState('');
  const [validFrom, setValidFrom] = useState('');
  const [validTo, setValidTo] = useState('');
  const [certificateUrl, setCertificateUrl] = useState('');
  const [eacSubmitError, setEacSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const loadAll = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setReportError(null);
      setEacsError(null);
      setFleetError(null);

      const [reportRes, eacsRes, fleetRes] = await Promise.allSettled([
        authenticatedFetch(`/api/v1/carbon/org/${encodeURIComponent(orgId)}/report`, { signal }),
        authenticatedFetch(`/api/v1/carbon/org/${encodeURIComponent(orgId)}/eacs`, { signal }),
        authenticatedFetch(`/api/v1/smart-tv/org/${encodeURIComponent(orgId)}/fleet`, { signal }),
      ]);

      if (signal?.aborted) return;

      if (reportRes.status === 'fulfilled') {
        if (reportRes.value.ok) {
          const data: unknown = await reportRes.value.json().catch(() => null);
          setReport(isRecord(data) ? (data as unknown as OrgCarbonReport) : null);
        } else {
          setReport(null);
          setReportError(await apiErrorMessage(reportRes.value));
        }
      } else {
        setReport(null);
        setReportError('No se pudo conectar con el reporte de Scope 2.');
      }

      if (eacsRes.status === 'fulfilled') {
        if (eacsRes.value.ok) {
          const data: unknown = await eacsRes.value.json().catch(() => null);
          const list = isRecord(data) && Array.isArray(data.eacs) ? (data.eacs as EacRecord[]) : [];
          setEacs(list);
        } else {
          setEacs([]);
          setEacsError(await apiErrorMessage(eacsRes.value));
        }
      } else {
        setEacs([]);
        setEacsError('No se pudieron cargar los EACs.');
      }

      if (fleetRes.status === 'fulfilled') {
        if (fleetRes.value.ok) {
          const data: unknown = await fleetRes.value.json().catch(() => null);
          const payload = isRecord(data) && isRecord(data.data) ? data.data : null;
          if (payload && isRecord(payload.totals)) {
            setFleet({
              devices: Array.isArray(payload.devices)
                ? (payload.devices as SmartTvFleetData['devices'])
                : [],
              totals: payload.totals as unknown as SmartTvFleetData['totals'],
            });
          } else {
            setFleet(null);
            setFleetError('Formato inválido de respuesta de flota.');
          }
        } else {
          setFleet(null);
          setFleetError(await apiErrorMessage(fleetRes.value));
        }
      } else {
        setFleet(null);
        setFleetError('No se pudo conectar con la flota Smart TV.');
      }

      setLoading(false);
    },
    [orgId]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadAll(controller.signal);
    return () => controller.abort();
  }, [loadAll]);

  const handleSubmitEac = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const mwh = Number(volumeMwh);
    if (!Number.isFinite(mwh) || mwh <= 0) {
      setEacSubmitError('El volumen en MWh debe ser un número mayor a 0.');
      return;
    }

    setSubmitting(true);
    setEacSubmitError(null);
    try {
      const response = await authenticatedFetch(
        `/api/v1/carbon/org/${encodeURIComponent(orgId)}/eacs`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            certificate_type: certificateType,
            volume_mwh: mwh,
            serial_number: serialNumber.trim() || undefined,
            generation_source: generationSource.trim() || undefined,
            country: country.trim() || undefined,
            vintage_year: vintageYear.trim() ? Number(vintageYear) : undefined,
            valid_from: validFrom || undefined,
            valid_to: validTo || undefined,
            certificate_url: certificateUrl.trim() || undefined,
          }),
        }
      );
      if (!response.ok) throw new Error(await apiErrorMessage(response));

      setVolumeMwh('');
      setSerialNumber('');
      setGenerationSource('');
      setCountry('');
      setVintageYear('');
      setValidFrom('');
      setValidTo('');
      setCertificateUrl('');
      flash('Certificado EAC registrado y aplicado al cálculo market-based.');
      await loadAll();
      onMutated?.();
    } catch (err) {
      setEacSubmitError(
        err instanceof Error ? err.message : 'No se pudo registrar el certificado.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const scope2 = report?.scopes_gross_tCO2e?.scope_2;
  const totalRegisteredMwh = (eacs ?? []).reduce((s, e) => s + Number(e.volume_mwh || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-semibold text-white">
            EACs, Scope 2 Dual Reporting y Flota Eléctrica
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Atributos renovables (REC/GO/I-REC), inventario Scope 2 location vs market-based y
            ahorro eléctrico reportado por la flota Smart TV / BEDS.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="inline-flex w-fit items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Actualizar
        </button>
      </div>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300"
        >
          {notice}
        </div>
      )}

      {/* Dual Reporting Scope 2 */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-white">
              <Zap className="h-4 w-4 text-cyan-400" aria-hidden="true" />
              Scope 2 · Dual Reporting (GHG Protocol)
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Fuente: <code className="text-slate-300">GET /api/v1/carbon/org/:id/report</code> ·
              Consumo eléctrico declarado vs cobertura por EACs vigentes.
            </p>
          </div>
          {scope2 && (
            <span className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-xs font-medium text-cyan-300">
              Red: {scope2.grid_region} ({scope2.grid_factor_source ?? 'EMBER/IEA'})
            </span>
          )}
        </div>

        {reportError ? (
          <div
            role="alert"
            className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-300"
          >
            {reportError}
          </div>
        ) : !report ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-800/60" />
            ))}
          </div>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  Location-based (Scope 2)
                </p>
                <p className="mt-1.5 text-xl font-bold text-white">
                  {fmtNum(scope2?.location_based_tCO2e ?? 0, 3)} t CO₂e
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Consumo declarado: {fmtNum(scope2?.consumption_kwh ?? 0)} kWh
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  Market-based (Scope 2)
                </p>
                <p className="mt-1.5 text-xl font-bold text-emerald-300">
                  {scope2?.market_based_tCO2e != null
                    ? `${fmtNum(scope2.market_based_tCO2e, 3)} t CO₂e`
                    : 'Sin consumo declarado'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  EACs aplicados: {fmtNum(scope2?.eac_covered_kwh ?? 0)} kWh
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  EACs registrados
                </p>
                <p className="mt-1.5 text-xl font-bold text-white">
                  {fmtNum(report.eacs?.registered_mwh ?? totalRegisteredMwh, 2)} MWh
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Aplicados al período: {fmtNum(report.eacs?.applied_kwh ?? 0)} kWh
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  Scope 2 evitado (telemetría)
                </p>
                <p className="mt-1.5 text-xl font-bold text-cyan-300">
                  {fmtNum(report.scopes_avoided?.scope_2_device_telemetry_tCO2e ?? 0, 3)} t CO₂e
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Separado del inventario gross (dispositivos)
                </p>
              </div>
            </div>

            {scope2?.note && (
              <p className="text-xs text-amber-300/90">
                {scope2.note}. Podés cargar consumo eléctrico Scope 2 en{' '}
                <Link href="/dashboard/carbon" className="underline hover:text-amber-200">
                  Carbon Hub → Organización
                </Link>
                .
              </p>
            )}
          </>
        )}
      </section>

      {/* Registro y listado de EACs */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-5">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-white">
            <FileBadge className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            Certificados de Energía Renovable (EACs / RECs / GO / I-REC)
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Los certificados vigentes o retirados descuentan kWh del cálculo Scope 2 market-based.
          </p>
        </div>

        <form
          onSubmit={handleSubmitEac}
          aria-labelledby={`${uid}-eac-form-heading`}
          className="grid gap-3 rounded-xl border border-slate-800 bg-slate-950/50 p-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <h4 id={`${uid}-eac-form-heading`} className="sr-only">
            Registrar certificado EAC
          </h4>

          <div>
            <label htmlFor={`${uid}-eac-type`} className={labelCls}>
              Tipo de certificado
            </label>
            <select
              id={`${uid}-eac-type`}
              name="certificate_type"
              value={certificateType}
              onChange={(e) => setCertificateType(e.target.value)}
              className={inputCls}
            >
              <option value="REC">REC</option>
              <option value="GO">GO (Garantía de Origen)</option>
              <option value="I-REC">I-REC</option>
              <option value="other">Otro</option>
            </select>
          </div>

          <div>
            <label htmlFor={`${uid}-eac-volume`} className={labelCls}>
              Volumen (MWh) <span aria-hidden="true">*</span>
            </label>
            <input
              id={`${uid}-eac-volume`}
              name="volume_mwh"
              type="number"
              min="0.001"
              step="any"
              required
              value={volumeMwh}
              onChange={(e) => {
                setVolumeMwh(e.target.value);
                if (eacSubmitError) setEacSubmitError(null);
              }}
              placeholder="Ej: 15"
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor={`${uid}-eac-serial`} className={labelCls}>
              Número de serie
            </label>
            <input
              id={`${uid}-eac-serial`}
              name="serial_number"
              type="text"
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              placeholder="IREC-UY-2026-0001"
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor={`${uid}-eac-source`} className={labelCls}>
              Fuente de generación
            </label>
            <input
              id={`${uid}-eac-source`}
              name="generation_source"
              type="text"
              value={generationSource}
              onChange={(e) => setGenerationSource(e.target.value)}
              placeholder="Eólica, Solar FV, Hidro…"
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor={`${uid}-eac-country`} className={labelCls}>
              País
            </label>
            <input
              id={`${uid}-eac-country`}
              name="country"
              type="text"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              placeholder="UY"
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor={`${uid}-eac-vintage`} className={labelCls}>
              Año de generación (vintage)
            </label>
            <input
              id={`${uid}-eac-vintage`}
              name="vintage_year"
              type="number"
              min={2000}
              max={2100}
              value={vintageYear}
              onChange={(e) => setVintageYear(e.target.value)}
              placeholder="2026"
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor={`${uid}-eac-from`} className={labelCls}>
              Válido desde
            </label>
            <input
              id={`${uid}-eac-from`}
              name="valid_from"
              type="date"
              value={validFrom}
              onChange={(e) => setValidFrom(e.target.value)}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor={`${uid}-eac-to`} className={labelCls}>
              Válido hasta
            </label>
            <input
              id={`${uid}-eac-to`}
              name="valid_to"
              type="date"
              value={validTo}
              onChange={(e) => setValidTo(e.target.value)}
              className={inputCls}
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-4">
            <label htmlFor={`${uid}-eac-url`} className={labelCls}>
              URL del certificado (opcional)
            </label>
            <input
              id={`${uid}-eac-url`}
              name="certificate_url"
              type="url"
              value={certificateUrl}
              onChange={(e) => setCertificateUrl(e.target.value)}
              placeholder="https://registry.example/certificado"
              className={inputCls}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-4">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Registrando…' : 'Registrar certificado EAC'}
            </button>
            {eacSubmitError && (
              <p role="alert" className="text-xs text-rose-400">
                {eacSubmitError}
              </p>
            )}
          </div>
        </form>

        {eacsError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300"
          >
            {eacsError}
          </div>
        )}

        <div
          tabIndex={0}
          role="region"
          aria-label="Tabla de certificados de energía renovable"
          className="overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400"
        >
          <table className="w-full text-left text-sm">
            <caption className="sr-only">
              Certificados de energía renovable (EACs) registrados por la organización
            </caption>
            <thead className="bg-slate-950/60 text-xs uppercase text-slate-400">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Tipo
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Volumen
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Fuente
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  País / Vintage
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Vigencia
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Estado
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Serie
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {eacs === null ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                    Cargando certificados…
                  </td>
                </tr>
              ) : eacs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                    Sin certificados EAC registrados todavía.
                  </td>
                </tr>
              ) : (
                eacs.map((e) => (
                  <tr key={e.id} className="text-slate-300">
                    <th scope="row" className="px-4 py-3 text-left font-medium text-emerald-300">
                      {e.certificate_type}
                    </th>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {fmtNum(Number(e.volume_mwh || 0), 3)} MWh
                    </td>
                    <td className="px-4 py-3">{e.generation_source || '—'}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {[e.country, e.vintage_year].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-400">
                      {fmtDate(e.valid_from)} → {fmtDate(e.valid_to)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded px-2 py-0.5 text-xs font-medium ${
                          e.retired
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-cyan-500/15 text-cyan-300'
                        }`}
                      >
                        {e.retired ? 'Retirado' : 'Vigente'}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-400">
                      {e.serial_number || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Flota Eléctrica Smart TV */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-white">
              <Tv className="h-4 w-4 text-cyan-400" aria-hidden="true" />
              Flota Eléctrica · Smart TV & DOOH (BEDS)
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Métricas reales de{' '}
              <code className="text-slate-300">GET /api/v1/smart-tv/org/:orgId/fleet</code>. El kWh
              evitado 24h es un estimado calculado a partir de sesiones reportadas y el factor
              regional persistido.
            </p>
          </div>
          <Link
            href="/dashboard/tv-fleet"
            className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:border-cyan-500/40"
          >
            <Award className="h-3.5 w-3.5" aria-hidden="true" />
            Abrir control TV Fleet / BEDS
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {fleetError ? (
          <div
            role="alert"
            className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-300"
          >
            {fleetError}
          </div>
        ) : !fleet ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-800/60" />
            ))}
          </div>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  Pantallas registradas
                </p>
                <p className="mt-1 text-xl font-bold text-white">{fleet.totals.screens}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {fleet.totals.online} en línea · {fleet.totals.ecoDimmed} eco-dim ·{' '}
                  {fleet.totals.locked} bloqueadas
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  Sesiones (últimas 24h)
                </p>
                <p className="mt-1 text-xl font-bold text-white">{fleet.totals.sessions24h}</p>
                <p className="mt-1 text-xs text-slate-500">Reportes de actividad BEDS</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  kWh evitados 24h (estimado)
                </p>
                <p className="mt-1 text-xl font-bold text-emerald-300">
                  {fmtNum(fleet.totals.estimatedKwhAvoided, 2)} kWh
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Derivado de CO₂ evitado ÷ factor ~0,4 kg/kWh
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  CO₂ evitado 24h
                </p>
                <p className="mt-1 text-xl font-bold text-cyan-300">
                  {fmtCo2Grams(fleet.totals.co2GramsAvoided)}
                </p>
                <p className="mt-1 text-xs text-slate-500">Suma de smart_tv_sessions</p>
              </div>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-label="Tabla de pantallas de la flota eléctrica"
              className="overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400"
            >
              <table className="w-full text-left text-sm">
                <caption className="sr-only">
                  Dispositivos Smart TV vinculados a la organización
                </caption>
                <thead className="bg-slate-950/60 text-xs uppercase text-slate-400">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Dispositivo
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Marca / OS
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Estado
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Entorno
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Último heartbeat
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {fleet.devices.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                        Sin pantallas Smart TV vinculadas a esta organización.
                      </td>
                    </tr>
                  ) : (
                    fleet.devices.map((d) => (
                      <tr key={d.id} className="text-slate-300">
                        <th scope="row" className="px-4 py-3 text-left font-medium text-white">
                          {d.deviceName}
                        </th>
                        <td className="px-4 py-3">
                          {d.brand} · {d.osType}
                        </td>
                        <td className="px-4 py-3 capitalize">{d.status}</td>
                        <td className="px-4 py-3">
                          {typeof d.commercialConfig?.environment === 'string'
                            ? d.commercialConfig.environment
                            : '—'}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-400">
                          {fmtDate(d.lastHeartbeat)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
