'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpenCheck,
  Clock3,
  FileSearch,
  LoaderCircle,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { authenticatedFetch, buildApiUrl } from '@/lib/api';

interface ReportListItem {
  report_id: string;
  topic: string;
  vertical?: string;
  generated_at: string;
  claims_count: number;
  sources_retrieved: number;
}

interface ReportIndexResponse {
  reports: ReportListItem[];
}

interface CreateReportResponse {
  report_id: string;
}

const RESEARCH_SCOPE =
  'Reportes/ventas; expertos; macroeconomía; regulación; consumidores; tendencias/competidores; oportunidades/riesgos y FODA. Citá fuentes/fechas; separá hechos e hipótesis.';

const WORK_PLAN = [
  {
    phase: 'Recopilación',
    duration: 'Días 1–2',
    description: 'Reunir informes, ventas, señales regulatorias y datos de consumidores.',
  },
  {
    phase: 'Contraste y FODA',
    duration: 'Días 3–4',
    description: 'Validar evidencia, distinguir hechos de hipótesis y evaluar riesgos.',
  },
  {
    phase: 'Estrategia y presentación',
    duration: 'Día 5',
    description: 'Priorizar oportunidades, responsables y próximos pasos.',
  },
];

function getErrorMessage(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object' && 'error' in payload) {
    const error = payload.error;
    if (typeof error === 'string') return error;
  }
  return fallback;
}

export default function MarketResearchPage() {
  const router = useRouter();
  const [topic, setTopic] = useState('');
  const [region, setRegion] = useState('Uruguay y América Latina');
  const [vertical, setVertical] = useState('');
  const [depth, setDepth] = useState<'fast' | 'deep'>('deep');
  const [synthesize, setSynthesize] = useState(true);
  const [reports, setReports] = useState<ReportListItem[]>([]);
  const [loadingReports, setLoadingReports] = useState(true);
  const [loadingReport, setLoadingReport] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [indexError, setIndexError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoadingReports(true);
    try {
      const response = await fetch(buildApiUrl('/api/v1/market-reports'), {
        cache: 'no-store',
      });
      if (!response.ok) throw new Error(`No se pudo cargar el índice (${response.status}).`);
      const data = (await response.json()) as ReportIndexResponse;
      setReports(Array.isArray(data.reports) ? data.reports : []);
      setIndexError(null);
    } catch (loadError) {
      setIndexError(
        loadError instanceof Error ? loadError.message : 'No se pudo cargar el índice.'
      );
    } finally {
      setLoadingReports(false);
    }
  }, []);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  async function createReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedTopic = topic.trim();
    const trimmedRegion = region.trim();
    if (!trimmedTopic || !trimmedRegion) {
      setFormError('Indicá el mercado y la región antes de iniciar la investigación.');
      return;
    }

    const query = `${trimmedTopic} en ${trimmedRegion}: ${RESEARCH_SCOPE}`;
    if (query.length > 300) {
      setFormError(
        'El tema y la región son demasiado largos. Acortalos para no superar 300 caracteres.'
      );
      return;
    }

    setFormError(null);
    setLoadingReport(true);
    try {
      const response = await authenticatedFetch('/api/v1/market-reports', {
        method: 'POST',
        body: JSON.stringify({
          topic: query,
          depth,
          synthesize,
          vertical: vertical.trim() || undefined,
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        CreateReportResponse | { error?: string } | null;
      if (!response.ok) {
        throw new Error(
          getErrorMessage(payload, `No se pudo generar el informe (${response.status}).`)
        );
      }
      if (!payload || !('report_id' in payload) || !payload.report_id) {
        throw new Error('La API respondió sin identificar el informe generado.');
      }
      router.push(`/reports/${encodeURIComponent(payload.report_id)}`);
    } catch (createError) {
      setFormError(createError instanceof Error ? createError.message : 'Falló la investigación.');
    } finally {
      setLoadingReport(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-5 py-10 sm:px-8">
      <header className="space-y-3">
        <div className="flex items-center gap-2 text-emerald-300">
          <Search className="h-5 w-5" />
          <span className="text-xs font-semibold uppercase tracking-[0.18em]">
            Radar estratégico · Uruguay / LatAm
          </span>
        </div>
        <h1 className="text-3xl font-semibold text-white">Investigación de mercado</h1>
        <p className="max-w-3xl text-sm leading-6 text-slate-400">
          Generá un informe con evidencia trazable y consultá las fuentes antes de convertir los
          hallazgos en decisiones. Las síntesis y el FODA son hipótesis para revisión humana, no
          resultados garantizados ni datos de ventas propios.
        </p>
      </header>

      <section className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,0.7fr)]">
        <form
          onSubmit={createReport}
          className="space-y-5 rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-6"
        >
          <div className="flex items-center gap-2">
            <FileSearch className="h-5 w-5 text-emerald-300" />
            <h2 className="text-lg font-medium text-white">Nuevo estudio</h2>
          </div>

          <label className="block space-y-2">
            <span className="text-sm font-medium text-slate-200">Mercado o pregunta principal</span>
            <input
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              maxLength={89}
              required
              placeholder="Ej.: mercado de inteligencia estratégica"
              className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-400"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-2">
              <span className="text-sm font-medium text-slate-200">Región</span>
              <input
                value={region}
                onChange={(event) => setRegion(event.target.value)}
                maxLength={35}
                required
                className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-400"
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium text-slate-200">Vertical (opcional)</span>
              <input
                value={vertical}
                onChange={(event) => setVertical(event.target.value)}
                maxLength={60}
                placeholder="Ej.: educación"
                className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-400"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <label className="flex items-center gap-2 text-sm text-slate-300">
              Profundidad
              <select
                value={depth}
                onChange={(event) => setDepth(event.target.value as 'fast' | 'deep')}
                className="rounded-md border border-white/10 bg-[#0B0F19] px-2 py-1.5 text-white"
              >
                <option value="deep">Exhaustiva</option>
                <option value="fast">Rápida</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={synthesize}
                onChange={(event) => setSynthesize(event.target.checked)}
                className="accent-emerald-400"
              />
              Incluir síntesis asistida
            </label>
          </div>

          <div className="rounded-lg border border-sky-400/20 bg-sky-400/5 p-3 text-xs leading-5 text-slate-300">
            Se solicitarán informes sectoriales, ventas, opiniones expertas, macroeconomía,
            regulación, consumidor, tendencias, competidores, oportunidades y riesgos. Cada dato
            debe revisarse en su fuente; el FODA no sustituye esa validación.
          </div>

          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loadingReport}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loadingReport ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            {loadingReport ? 'Investigando…' : 'Generar informe'}
          </button>
        </form>

        <aside className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <Clock3 className="h-5 w-5 text-sky-300" />
            <h2 className="text-lg font-medium text-white">Cronograma sugerido</h2>
          </div>
          <ol className="space-y-4">
            {WORK_PLAN.map((step, index) => (
              <li key={step.phase} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs text-emerald-200">
                  {index + 1}
                </span>
                <div>
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-sm font-medium text-slate-100">{step.phase}</span>
                    <span className="text-xs text-slate-500">{step.duration}</span>
                  </div>
                  <p className="mt-1 text-xs leading-5 text-slate-400">{step.description}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="border-t border-white/10 pt-3 text-xs leading-5 text-slate-500">
            Es una propuesta de cinco días; no crea tareas ni delega agentes automáticamente.
          </p>
        </aside>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-medium text-white">Informes recientes</h2>
            <p className="mt-1 text-sm text-slate-500">
              Evidencias guardadas por el servicio de informes de mercado.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadReports()}
            disabled={loadingReports}
            className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-300 hover:bg-white/5 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loadingReports ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>

        {loadingReports ? (
          <p className="text-sm text-slate-500">Cargando informes…</p>
        ) : indexError ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-rose-400/30 bg-rose-400/10 p-4 text-sm text-rose-200"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {indexError}
          </div>
        ) : reports.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 p-6 text-sm text-slate-500">
            Todavía no hay informes disponibles.
          </div>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {reports.map((report) => (
              <li key={report.report_id}>
                <Link
                  href={`/reports/${encodeURIComponent(report.report_id)}`}
                  className="block rounded-xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-emerald-300/30 hover:bg-white/[0.05]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="line-clamp-2 text-sm font-medium text-slate-100">
                        {report.topic}
                      </h3>
                      <p className="mt-2 text-xs text-slate-500">
                        {report.claims_count} evidencias · {report.sources_retrieved} fuentes ·{' '}
                        {new Date(report.generated_at).toLocaleDateString('es-UY')}
                      </p>
                    </div>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-emerald-300" />
                  </div>
                  {report.vertical && (
                    <span className="mt-3 inline-block rounded-full border border-white/10 px-2 py-0.5 text-[11px] text-slate-400">
                      {report.vertical}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="flex items-start gap-2 border-t border-white/10 pt-5 text-xs leading-5 text-slate-500">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
        <span>
          Las afirmaciones del informe se enlazan a sus fuentes y atestaciones. Una atestación
          verifica procedencia e integridad, no demuestra por sí sola que la fuente sea correcta.
        </span>
      </p>
      <Link
        href="/reports"
        className="inline-flex items-center gap-2 text-sm text-sky-300 hover:text-sky-200"
      >
        <BookOpenCheck className="h-4 w-4" />
        Ver índice público de informes
      </Link>
    </main>
  );
}
