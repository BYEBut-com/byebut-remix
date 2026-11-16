'use client';

import { useState } from 'react';
import { Sparkles, Wand2, Download, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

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

export default function StudioPanel() {
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState('');
  const [interpreting, setInterpreting] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [interpretation, setInterpretation] = useState<InterpretResponse | null>(null);
  const [result, setResult] = useState<GenerateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleInterpret = async () => {
    setInterpreting(true);
    setError(null);
    setResult(null);
    try {
      const res = await authenticatedFetch('/api/v1/studio/interpret', {
        method: 'POST',
        body: JSON.stringify({ prompt, style: style || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.details || 'Interpret failed');
      setInterpretation(data as InterpretResponse);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al interpretar');
    } finally {
      setInterpreting(false);
    }
  };

  const handleGenerate = async () => {
    if (!interpretation) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await authenticatedFetch('/api/v1/studio/generate', {
        method: 'POST',
        body: JSON.stringify({ blueprint: interpretation.blueprint }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.details || 'Generation failed');
      setResult(data as GenerateResponse);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al generar');
    } finally {
      setGenerating(false);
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
            produce la app completa (Next.js + Express + Rust) y la verifica con typecheck/lint/tests.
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
            <a
              href={result.download_url}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold transition-colors"
            >
              <Download size={16} />
              Descargar ZIP
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
