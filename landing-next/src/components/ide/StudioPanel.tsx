'use client';

import { useState } from 'react';
import {
  Sparkles,
  Wand2,
  Download,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Container,
  GitBranch,
  ScrollText,
  Terminal,
} from 'lucide-react';
import { authenticatedFetch, authenticatedDownload } from '@/lib/api';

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
  phase: 'interpret' | 'landing' | 'backend' | 'verify' | 'done' | 'error';
  message: string;
  file?: string;
}

export default function StudioPanel() {
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState('');
  const [events, setEvents] = useState<StudioEvent[]>([]);
  const [interpreting, setInterpreting] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [interpretation, setInterpretation] = useState<InterpretResponse | null>(null);
  const [result, setResult] = useState<GenerateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [assets, setAssets] = useState<Record<string, unknown> | null>(null);
  const [assetLoading, setAssetLoading] = useState<string | null>(null);
  const [repoPath, setRepoPath] = useState('');
  const [publishDesc, setPublishDesc] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [published, setPublished] = useState<boolean | null>(null);

  /** Generadores Rust del sidecar (:8080) vía proxy Express → /api/v1/studio/generators/* */
  const runGenerator = async (kind: string, extra: Record<string, unknown> = {}) => {
    if (!result) return;
    setAssetLoading(kind);
    setError(null);
    try {
      const res = await authenticatedFetch(`/api/v1/studio/generators/${kind}`, {
        method: 'POST',
        body: JSON.stringify({
          app_name: result.app_name,
          app_type: 'nodejs',
          ...extra,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.details || `${kind} failed`);
      setAssets((prev) => ({ ...(prev || {}), [kind]: data }));
    } catch (e) {
      setError(e instanceof Error ? e.message : `Error en generador ${kind}`);
    } finally {
      setAssetLoading(null);
    }
  };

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
    setEvents([]);
    pushEvent('interpret', 'Interpretando prompt con Ollama local (PromptInterpreter)…');
    try {
      const res = await authenticatedFetch('/api/v1/studio/interpret', {
        method: 'POST',
        body: JSON.stringify({
          prompt,
          style: style || undefined,
          include_landing: true,
          landing_quality: 'premium',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.details || 'Interpret failed');
      setInterpretation(data as InterpretResponse);
      pushEvent(
        'landing',
        `Blueprint generado (${data.blueprint?.pages?.length ?? 0} páginas, ${data.blueprint?.endpoints?.length ?? 0} endpoints).`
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
    pushEvent(
      'landing',
      'Escribiendo landing superior (Header, Hero, Features, Pricing, Footer)…',
      'src/app/page.tsx'
    );
    pushEvent(
      'backend',
      'Generando rutas Express + esquema y handlers Rust…',
      'server/routes/index.ts'
    );
    pushEvent('verify', 'Ejecutando verificationPipeline (typecheck, lint, tests)…');
    try {
      const res = await authenticatedFetch('/api/v1/studio/generate', {
        method: 'POST',
        body: JSON.stringify({
          blueprint: interpretation.blueprint,
          include_landing: true,
          landing_quality: 'premium',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.details || 'Generation failed');
      setResult(data as GenerateResponse);
      pushEvent(
        'done',
        `App ${data.app_name} generada (${data.manifest?.file_count ?? 0} archivos) en ${data.elapsed_ms ?? 0} ms.`
      );
      setPublished(null);
      setPublishDesc('');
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

  const bp = interpretation?.blueprint;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="pb-6 border-b border-slate-800">
          <div className="flex items-center gap-2 mb-2">
            <span className="px-3 py-1 text-xs font-semibold uppercase tracking-wider rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5">
              <Sparkles size={12} />
              ByeBut Studio
            </span>
            <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/20">
              Motor propio · LLM local
            </span>
          </div>
          <h1 className="text-3xl font-bold">Generador full-stack por lenguaje natural</h1>
          <p className="text-slate-400 mt-2">
            Describí la app en texto libre. El motor interpreta el prompt, genera el blueprint,
            produce la app completa (Next.js + Express + Rust) y la verifica con
            typecheck/lint/tests.
          </p>
        </div>

        {/* Prompt */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder='Ej: "app de turnos para peluquería con reservas online y recordatorios"'
            className="w-full h-28 bg-slate-950 border border-slate-700 rounded-lg p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/50 resize-none"
          />
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              placeholder="Estilo opcional (ej: minimalista, dark mode)"
              className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-emerald-500/50"
            />
            <button
              onClick={handleInterpret}
              disabled={interpreting || prompt.trim().length < 5}
              className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-sm font-semibold flex items-center gap-2 transition-colors"
            >
              {interpreting ? <Loader2 size={16} className="animate-spin" /> : <Wand2 size={16} />}
              Interpretar
            </button>
          </div>
          {interpreting && (
            <p className="text-xs text-slate-400">
              El LLM local puede tardar 1-3 minutos en CPU. Si Ollama está caído, se usa el modo
              heurístico (instantáneo, menos preciso).
            </p>
          )}
        </div>

        {events.length > 0 && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1.5 font-semibold text-cyan-300">
                <Terminal size={14} /> Visualizador de eventos en vivo
              </span>
              <span>{events.length} eventos</span>
            </div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto font-mono text-xs">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-start justify-between gap-3 rounded-lg bg-slate-950/70 px-3 py-1.5 border border-slate-800/80"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-slate-500 shrink-0">{ev.time}</span>
                    <span
                      className={`uppercase text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                        ev.phase === 'error'
                          ? 'bg-rose-500/20 text-rose-300'
                          : ev.phase === 'done'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-cyan-500/20 text-cyan-300'
                      }`}
                    >
                      {ev.phase}
                    </span>
                    <span className="text-slate-200 truncate">{ev.message}</span>
                  </div>
                  {ev.file && (
                    <span className="text-slate-400 shrink-0 text-[11px]">{ev.file}</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 flex items-start gap-3">
            <AlertTriangle size={18} className="text-red-400 mt-0.5 shrink-0" />
            <p className="text-sm text-red-300">{error}</p>
          </div>
        )}

        {/* Blueprint preview */}
        {bp && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">
                Blueprint: {bp.name}{' '}
                <span className="text-xs font-normal text-slate-400">({bp.domain})</span>
              </h2>
              <span
                className={`text-xs px-2 py-1 rounded-full ${
                  interpretation?.source === 'llm'
                    ? 'bg-emerald-500/10 text-emerald-400'
                    : 'bg-amber-500/10 text-amber-400'
                }`}
              >
                {interpretation?.source === 'llm' ? 'LLM' : 'heurístico'}
                {interpretation?.analysis?.estimated_files
                  ? ` · ~${interpretation.analysis.estimated_files} archivos`
                  : ''}
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-slate-400 mb-1">Entidades</p>
                <ul className="space-y-1">
                  {bp.entities.map((e) => (
                    <li key={e.name} className="text-slate-200">
                      <span className="font-mono text-emerald-400">{e.name}</span>
                      <span className="text-slate-500">
                        {' '}
                        ({e.fields.map((f) => f.name).join(', ')})
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-slate-400 mb-1">Capacidades</p>
                <div className="flex flex-wrap gap-1.5">
                  {bp.capabilities.map((c) => (
                    <span
                      key={c.id}
                      className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300"
                    >
                      {c.label}
                    </span>
                  ))}
                </div>
                <p className="text-slate-400 mt-3 mb-1">Páginas</p>
                <p className="text-slate-200 font-mono text-xs">
                  {bp.pages.map((p) => p.route).join(' · ')}
                </p>
              </div>
            </div>

            {interpretation && interpretation.warnings.length > 0 && (
              <p className="text-xs text-amber-400/80">
                Warnings: {interpretation.warnings.join(', ')}
              </p>
            )}

            <button
              onClick={handleGenerate}
              disabled={generating}
              className="px-5 py-2.5 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-sm font-semibold flex items-center gap-2 transition-colors"
            >
              {generating ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
              {generating ? 'Generando y verificando…' : 'Generar app completa'}
            </button>
          </div>
        )}

        {/* Result */}
        {result && (
          <div className="bg-slate-900 border border-emerald-500/30 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={18} className="text-emerald-400" />
              <h2 className="text-lg font-semibold">{result.app_name} — generada</h2>
            </div>
            <div className="grid sm:grid-cols-3 gap-3 text-sm">
              <div className="bg-slate-950 rounded-lg p-3">
                <p className="text-slate-400 text-xs">Archivos</p>
                <p className="text-xl font-bold">{result.manifest.file_count}</p>
              </div>
              <div className="bg-slate-950 rounded-lg p-3">
                <p className="text-slate-400 text-xs">Verificación</p>
                <p
                  className={`text-sm font-semibold ${
                    result.manifest.verification?.passed ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {result.manifest.verification?.passed
                    ? '✓ pasó'
                    : result.manifest.verification?.passed === false
                      ? `falló: ${result.manifest.verification.failed_at}`
                      : 'no ejecutada'}
                </p>
              </div>
              <div className="bg-slate-950 rounded-lg p-3">
                <p className="text-slate-400 text-xs">Tiempo</p>
                <p className="text-xl font-bold">{(result.elapsed_ms / 1000).toFixed(1)}s</p>
              </div>
            </div>
            {result.manifest.advanced_generation_summary && (
              <p className="text-xs text-slate-400">
                Checks: {result.manifest.advanced_generation_summary.passed_checks.length} ok ·{' '}
                {result.manifest.advanced_generation_summary.failed_checks.length} con issues
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() =>
                  authenticatedDownload(result.download_url, `${result.app_name}.zip`).catch((e) =>
                    setError(e instanceof Error ? e.message : 'Error al descargar')
                  )
                }
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold transition-colors"
              >
                <Download size={16} />
                Descargar ZIP
              </button>
              {published === true ? (
                <span className="text-xs text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 size={14} /> Publicada en la galería
                </span>
              ) : (
                <>
                  <input
                    value={publishDesc}
                    onChange={(e) => setPublishDesc(e.target.value)}
                    placeholder="Descripción pública (opcional)"
                    className="flex-1 min-w-48 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-emerald-500/50"
                  />
                  <button
                    onClick={handlePublish}
                    disabled={publishing}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-sm font-semibold transition-colors"
                  >
                    {publishing ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Sparkles size={14} />
                    )}
                    Publicar en galería
                  </button>
                </>
              )}
            </div>
            {published === null && (
              <p className="text-[11px] text-slate-500">
                Publicar muestra la app (solo metadata) en la vitrina pública. Cualquiera podrá
                descargarla.
              </p>
            )}
          </div>
        )}

        {/* Generadores Rust (sidecar :8080) — activos DevOps post-generación */}
        {result && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="grid sm:grid-cols-3 gap-2 mb-3 text-xs">
              <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-slate-300">
                <span className="text-cyan-400 font-semibold">1. Definí el proyecto:</span> elegí
                plantilla o describí tu app.
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-slate-300">
                <span className="text-cyan-400 font-semibold">2. Generá el stack:</span> código
                full-stack con agentes.
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-slate-300">
                <span className="text-cyan-400 font-semibold">3. Sumá DevOps:</span> Docker, CI/CD y
                observabilidad.
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Container size={16} className="text-cyan-400" />
              <h2 className="text-base font-semibold">Activos DevOps</h2>
              <span className="text-xs text-slate-500">
                generadores deterministas del sidecar Rust
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => runGenerator('docker', { enable_postgres: true })}
                disabled={assetLoading !== null}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold flex items-center gap-1.5"
              >
                {assetLoading === 'docker' ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <Container size={12} />
                )}
                Dockerfile + compose
              </button>
              <button
                onClick={() => runGenerator('cicd', { platform: 'github' })}
                disabled={assetLoading !== null}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold flex items-center gap-1.5"
              >
                {assetLoading === 'cicd' ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <GitBranch size={12} />
                )}
                Pipeline CI/CD
              </button>
              <button
                onClick={() => runGenerator('logging')}
                disabled={assetLoading !== null}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold flex items-center gap-1.5"
              >
                {assetLoading === 'logging' ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <ScrollText size={12} />
                )}
                Logging + métricas
              </button>
            </div>

            <div className="flex items-center gap-2">
              <Terminal size={14} className="text-slate-400" />
              <input
                value={repoPath}
                onChange={(e) => setRepoPath(e.target.value)}
                placeholder="repo_path para git hook (ej: ./mi-repo)"
                className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-cyan-500/50"
              />
              <button
                onClick={() => runGenerator('git-hook/install', { repo_path: repoPath })}
                disabled={assetLoading !== null || !repoPath.trim()}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold"
              >
                {assetLoading === 'git-hook/install' ? '…' : 'Instalar hook'}
              </button>
              <button
                onClick={() => runGenerator('git-hook/uninstall', { repo_path: repoPath })}
                disabled={assetLoading !== null || !repoPath.trim()}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold"
              >
                {assetLoading === 'git-hook/uninstall' ? '…' : 'Quitar hook'}
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              El git hook escribe/borra <code>.git/hooks/pre-push</code> en el servidor — requiere
              una ruta de repo accesible por el backend.
            </p>

            {assets &&
              Object.entries(assets).map(([kind, data]) => {
                const out = (data as { output?: Record<string, string> })?.output || {};
                const preview = Object.entries(out)
                  .slice(0, 2)
                  .map(([k, v]) => `--- ${k} ---\n${String(v).slice(0, 1200)}`)
                  .join('\n\n');
                return (
                  <details key={kind} className="bg-slate-950 rounded-lg border border-slate-800">
                    <summary className="px-3 py-2 text-xs font-semibold text-cyan-300 cursor-pointer">
                      {kind} — generado
                    </summary>
                    <pre className="px-3 pb-3 text-[11px] text-slate-400 overflow-x-auto whitespace-pre-wrap">
                      {preview}
                    </pre>
                  </details>
                );
              })}
          </div>
        )}
      </div>
    </div>
  );
}
