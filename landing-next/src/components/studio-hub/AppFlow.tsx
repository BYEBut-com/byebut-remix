'use client';

import { useState } from 'react';
import {
  Sparkles,
  Wand2,
  Download,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Terminal,
  Container,
  GitBranch,
  ScrollText,
  Globe,
} from 'lucide-react';
import { authenticatedFetch, authenticatedDownload } from '@/lib/api';
import { cn } from '@/lib/utils';

interface Blueprint {
  name: string;
  description: string;
  domain: string;
  region: string;
  capabilities: { id: string; label: string }[];
  entities: { name: string; fields: { name: string; type: string }[] }[];
  endpoints: { method: string; path: string; description?: string }[];
  pages: { route: string; title: string; layout?: string }[];
}

interface InterpretResponse {
  source: 'llm' | 'llm_repaired' | 'heuristic';
  warnings: string[];
  clarifications: string[];
  blueprint: Blueprint;
  analysis?: { estimated_files: number; warnings?: string[] };
}

interface GenerateResponse {
  id: string;
  app_name: string;
  status: string;
  manifest: {
    file_count: number;
    verification?: { passed: boolean | null; failed_at?: string | null; summary?: string | null };
    advanced_generation_summary?: { passed_checks: string[]; failed_checks: string[] };
    interpret_source?: string;
  };
  download_url: string;
  elapsed_ms: number;
}

interface StudioEvent {
  id: string;
  time: string;
  phase: 'interpret' | 'build' | 'verify' | 'done' | 'error';
  message: string;
  file?: string;
}

const inputCls =
  'w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-violet-400/60 focus:outline-none focus:ring-2 focus:ring-violet-500/20 transition';

export function AppFlow() {
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState('');
  const [events, setEvents] = useState<StudioEvent[]>([]);
  const [interpreting, setInterpreting] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [interpretation, setInterpretation] = useState<InterpretResponse | null>(null);
  const [result, setResult] = useState<GenerateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [assets, setAssets] = useState<Record<string, unknown>>({});
  const [assetLoading, setAssetLoading] = useState<string | null>(null);
  const [publishDesc, setPublishDesc] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [published, setPublished] = useState(false);

  const pushEvent = (phase: StudioEvent['phase'], message: string, file?: string) => {
    const time = new Date().toLocaleTimeString('es-UY', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setEvents((prev) => [
      ...prev,
      { id: `${Date.now()}-${Math.random()}`, time, phase, message, file },
    ]);
  };

  const handleInterpret = async () => {
    setInterpreting(true);
    setError(null);
    setResult(null);
    setPublished(false);
    setEvents([]);
    pushEvent('interpret', 'Interpretando prompt → blueprint (PromptInterpreter)…');
    try {
      const isDev = process.env.NODE_ENV === 'development';
      const fetchFn = isDev ? fetch : authenticatedFetch;
      const fetchOptions = {
        method: 'POST' as const,
        headers: isDev ? { 'Content-Type': 'application/json' } : undefined,
        body: JSON.stringify({
          prompt,
          style: style || undefined,
          include_landing: true,
          landing_quality: 'premium',
        }),
      };

      const res = await fetchFn('/api/v1/studio/interpret', fetchOptions);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.details || 'Interpret failed');
      setInterpretation(data as InterpretResponse);
      pushEvent(
        'build',
        `Blueprint listo: ${data.blueprint?.pages?.length ?? 0} páginas, ${data.blueprint?.endpoints?.length ?? 0} endpoints, ${data.blueprint?.entities?.length ?? 0} entidades.`
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Error al interpretar';
      pushEvent('error', msg);
      setError(msg);
    } finally {
      setInterpreting(false);
    }
  };

  const handleGenerate = async () => {
    if (!interpretation) return;
    setGenerating(true);
    setError(null);
    pushEvent('build', 'Generando app full-stack (Next.js + Express + Rust)…');
    pushEvent('build', 'Escribiendo landing + rutas + esquema + handlers…', 'src/app/page.tsx');
    pushEvent('verify', 'Verification pipeline: typecheck → lint → tests → repair…');
    try {
      const isDev = process.env.NODE_ENV === 'development';
      const fetchFn = isDev ? fetch : authenticatedFetch;
      const fetchOptions = {
        method: 'POST' as const,
        headers: isDev ? { 'Content-Type': 'application/json' } : undefined,
        body: JSON.stringify({
          blueprint: interpretation.blueprint,
          include_landing: true,
          landing_quality: 'premium',
        }),
      };

      const res = await fetchFn('/api/v1/studio/generate', fetchOptions);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.details || 'Generation failed');
      setResult(data as GenerateResponse);
      pushEvent(
        'done',
        `${data.app_name} generada — ${data.manifest?.file_count ?? 0} archivos en ${(data.elapsed_ms / 1000).toFixed(1)}s.`
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Error al generar';
      pushEvent('error', msg);
      setError(msg);
    } finally {
      setGenerating(false);
    }
  };

  const handlePublish = async () => {
    if (!result) return;
    setPublishing(true);
    setError(null);
    try {
      const res = await authenticatedFetch(`/api/v1/studio/apps/${result.id}/publish`, {
        method: 'POST',
        body: JSON.stringify({
          is_public: true,
          gallery_description: publishDesc.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.message || 'No se pudo publicar');
      setPublished(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al publicar');
    } finally {
      setPublishing(false);
    }
  };

  const runGenerator = async (kind: string, extra: Record<string, unknown> = {}) => {
    if (!result) return;
    setAssetLoading(kind);
    setError(null);
    try {
      const res = await authenticatedFetch(`/api/v1/studio/generators/${kind}`, {
        method: 'POST',
        body: JSON.stringify({ app_name: result.app_name, app_type: 'nodejs', ...extra }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.details || `${kind} failed`);
      setAssets((prev) => ({ ...prev, [kind]: data }));
    } catch (e) {
      setError(e instanceof Error ? e.message : `Error en generador ${kind}`);
    } finally {
      setAssetLoading(null);
    }
  };

  const bp = interpretation?.blueprint;
  const devopsButtons = [
    { kind: 'docker', label: 'Dockerfile', icon: Container },
    { kind: 'cicd', label: 'CI/CD', icon: GitBranch },
    { kind: 'logging', label: 'Logging', icon: ScrollText },
  ];

  return (
    <div className="space-y-6">
      {/* Prompt */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur">
        <div className="mb-4 flex items-center gap-2">
          <Wand2 className="h-4 w-4 text-violet-300" />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
            ¿Qué aplicación querés crear?
          </h2>
        </div>
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder='Ej: "app de turnos para peluquería con reservas online, recordatorios por email y panel del dueño"'
          className={cn(inputCls, 'h-28 resize-none')}
        />
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input
            value={style}
            onChange={(e) => setStyle(e.target.value)}
            placeholder="Estilo opcional (ej: minimalista, dark mode)"
            className={cn(inputCls, 'flex-1')}
          />
          <button
            onClick={handleInterpret}
            disabled={interpreting || prompt.trim().length < 5}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-6 py-3 text-sm font-semibold text-white transition hover:from-violet-500 hover:to-fuchsia-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {interpreting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Wand2 className="h-4 w-4" />
            )}
            Interpretar prompt
          </button>
        </div>
        {interpreting && (
          <p className="mt-3 text-xs text-slate-500">
            La interpretación puede tardar 1-3 min en CPU si el LLM local está activo; si está
            caído, el motor usa el modo heurístico (instantáneo).
          </p>
        )}
      </div>

      {/* Event log */}
      {events.length > 0 && (
        <div className="rounded-2xl border border-white/10 bg-black/40 p-4">
          <div className="mb-3 flex items-center justify-between text-xs text-slate-400">
            <span className="flex items-center gap-1.5 font-semibold text-cyan-300">
              <Terminal className="h-3.5 w-3.5" /> Pipeline en vivo
            </span>
            <span>{events.length} eventos</span>
          </div>
          <div className="max-h-56 space-y-1.5 overflow-y-auto font-mono text-xs">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="flex items-start justify-between gap-3 rounded-lg border border-white/5 bg-white/[0.02] px-3 py-1.5"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 text-slate-600">{ev.time}</span>
                  <span
                    className={cn(
                      'shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase',
                      ev.phase === 'error'
                        ? 'bg-rose-500/20 text-rose-300'
                        : ev.phase === 'done'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-cyan-500/20 text-cyan-300'
                    )}
                  >
                    {ev.phase}
                  </span>
                  <span className="truncate text-slate-200">{ev.message}</span>
                </div>
                {ev.file && <span className="shrink-0 text-[11px] text-slate-500">{ev.file}</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <p className="text-sm text-rose-300">{error}</p>
        </div>
      )}

      {/* Blueprint */}
      {bp && (
        <div className="rounded-2xl border border-violet-500/25 bg-violet-500/[0.06] p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold text-white">
              Blueprint: {bp.name}{' '}
              <span className="text-sm font-normal text-slate-400">({bp.domain})</span>
            </h2>
            <span
              className={cn(
                'rounded-full px-2.5 py-1 text-xs',
                interpretation?.source === 'llm'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-amber-500/15 text-amber-300'
              )}
            >
              {interpretation?.source === 'llm' ? 'LLM' : 'heurístico'}
              {interpretation?.analysis?.estimated_files
                ? ` · ~${interpretation.analysis.estimated_files} archivos`
                : ''}
            </span>
          </div>
          <div className="grid gap-5 text-sm sm:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Entidades
              </p>
              <ul className="space-y-1.5">
                {bp.entities.map((e) => (
                  <li key={e.name} className="text-slate-200">
                    <span className="font-mono text-violet-300">{e.name}</span>
                    <span className="text-slate-500">
                      {' '}
                      ({e.fields.map((f) => f.name).join(', ')})
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Capacidades
              </p>
              <div className="flex flex-wrap gap-1.5">
                {bp.capabilities.map((c) => (
                  <span
                    key={c.id}
                    className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs text-slate-200"
                  >
                    {c.label}
                  </span>
                ))}
              </div>
              <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Páginas
              </p>
              <p className="font-mono text-xs text-slate-300">
                {bp.pages.map((p) => p.route).join(' · ')}
              </p>
            </div>
          </div>
          <button
            onClick={handleGenerate}
            disabled={generating}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-fuchsia-600 to-violet-600 px-6 py-3 text-sm font-semibold text-white transition hover:from-fuchsia-500 hover:to-violet-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {generating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {generating ? 'Generando y verificando…' : 'Generar app completa'}
          </button>
        </div>
      )}

      {/* Result */}
      {result && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.07] p-6">
          <div className="mb-4 flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            <h2 className="text-lg font-bold text-white">{result.app_name} — generada</h2>
          </div>
          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            {[
              { label: 'Archivos', value: String(result.manifest.file_count) },
              {
                label: 'Verificación',
                value: result.manifest.verification?.passed
                  ? '✓ pasó'
                  : result.manifest.verification?.passed === false
                    ? `falló: ${result.manifest.verification.failed_at}`
                    : 'no ejecutada',
                tone: result.manifest.verification?.passed ? 'text-emerald-300' : 'text-amber-300',
              },
              { label: 'Tiempo', value: `${(result.elapsed_ms / 1000).toFixed(1)}s` },
            ].map((s) => (
              <div key={s.label} className="rounded-xl border border-white/10 bg-black/30 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {s.label}
                </p>
                <p className={cn('mt-1 text-xl font-bold text-white', s.tone)}>{s.value}</p>
              </div>
            ))}
          </div>
          {result.manifest.advanced_generation_summary && (
            <p className="mb-4 text-xs text-slate-400">
              Checks avanzados: {result.manifest.advanced_generation_summary.passed_checks.length}{' '}
              ok · {result.manifest.advanced_generation_summary.failed_checks.length} con issues
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() =>
                authenticatedDownload(result.download_url, `${result.app_name}.zip`).catch((e) =>
                  setError(e instanceof Error ? e.message : 'Error al descargar')
                )
              }
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500"
            >
              <Download className="h-4 w-4" /> Descargar ZIP
            </button>
            {published ? (
              <span className="flex items-center gap-1.5 text-sm text-emerald-300">
                <CheckCircle2 className="h-4 w-4" /> Publicada en la galería
              </span>
            ) : (
              <>
                <input
                  value={publishDesc}
                  onChange={(e) => setPublishDesc(e.target.value)}
                  placeholder="Descripción pública (opcional)"
                  className={cn(inputCls, 'min-w-48 flex-1 !py-2 text-xs')}
                />
                <button
                  onClick={handlePublish}
                  disabled={publishing}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-white/10 disabled:opacity-40"
                >
                  {publishing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Globe className="h-4 w-4" />
                  )}
                  Publicar en galería
                </button>
              </>
            )}
          </div>

          {/* DevOps assets */}
          <div className="mt-6 border-t border-white/10 pt-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Activos DevOps post-generación
            </p>
            <div className="flex flex-wrap gap-2">
              {devopsButtons.map(({ kind, label, icon: Icon }) => (
                <button
                  key={kind}
                  onClick={() => runGenerator(kind)}
                  disabled={assetLoading !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-cyan-400/40 hover:text-cyan-300 disabled:opacity-40"
                >
                  {assetLoading === kind ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Icon className="h-3.5 w-3.5" />
                  )}
                  {label}
                  {assets[kind] ? ' ✓' : ''}
                </button>
              ))}
            </div>
            {Object.keys(assets).length > 0 && (
              <pre className="mt-3 max-h-40 overflow-auto rounded-lg border border-white/10 bg-black/40 p-3 font-mono text-[11px] text-emerald-300">
                {JSON.stringify(assets, null, 2).slice(0, 3000)}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
