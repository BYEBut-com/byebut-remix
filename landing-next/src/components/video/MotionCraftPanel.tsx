'use client';

import React, { useMemo, useState } from 'react';
import {
  CRAFT_PRESETS,
  applyCraftTheme,
  compileSmartBrief,
  useMotionObservability,
  type BriefPace,
  type BriefVertical,
  type CraftPresetId,
} from '@/lib/motion-craft';
import { SpotlightBentoCard } from '@/components/interactive/MotionPrimitives';
import { Activity, Layers, Palette, Sparkles, Cpu, Loader2 } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

const VERTICAL_OPTIONS: ReadonlyArray<{ value: BriefVertical; label: string }> = [
  { value: 'video-studio', label: 'Video Studio' },
  { value: 'fintech', label: 'Fintech / Legal' },
  { value: 'esg', label: 'ESG / Agro' },
  { value: 'devtools', label: 'DevTools / API' },
  { value: 'editorial', label: 'Editorial / Campaña' },
  { value: 'enterprise', label: 'Enterprise' },
];

const PACE_OPTIONS: ReadonlyArray<{ value: BriefPace; label: string }> = [
  { value: 'snappy', label: 'Rápido (Snappy)' },
  { value: 'balanced', label: 'Balanceado' },
  { value: 'cinematic', label: 'Cinematográfico' },
];

export default function MotionCraftPanel() {
  const [selectedPreset, setSelectedPreset] = useState<CraftPresetId>('sovereign-dark');
  const [projectName, setProjectName] = useState('ByeBut Video Launch');
  const [vertical, setVertical] = useState<BriefVertical>('video-studio');
  const [pace, setPace] = useState<BriefPace>('balanced');
  const [goal, setGoal] = useState('Landing rápida con transiciones GPU-only y telemetría viva');
  const [appliedMessage, setAppliedMessage] = useState<string | null>(null);
  const [bsreMode, setBsreMode] = useState<'image' | 'video' | 'adaptive'>('image');
  const [injectBrief, setInjectBrief] = useState(true);
  const [bsrePrompt, setBsrePrompt] = useState(
    'Futuristic fintech dashboard card, emerald glow, dark glass'
  );
  const [bsreLoading, setBsreLoading] = useState(false);
  const [bsreResult, setBsreResult] = useState<{
    imageUrl?: string;
    videoUrl?: string;
    jobId?: string;
    engine?: string;
    durationMs?: number;
    error?: string;
  } | null>(null);

  const metrics = useMotionObservability(true);

  const compiled = useMemo(
    () =>
      compileSmartBrief(
        { projectName, vertical, goal, pace },
        { lcpMs: metrics.lcpMs, inpMs: metrics.inpMs }
      ),
    [projectName, vertical, goal, pace, metrics.lcpMs, metrics.inpMs]
  );

  const activePreset = CRAFT_PRESETS[selectedPreset];

  const handleApplyTheme = (presetId: CraftPresetId) => {
    setSelectedPreset(presetId);
    const applied = applyCraftTheme(presetId);
    setAppliedMessage(`Tema "${applied.name}" aplicado en vivo (:root)`);
  };

  const handleTestBsre = async () => {
    setBsreLoading(true);
    setBsreResult(null);
    const started = performance.now();
    try {
      const endpoint =
        bsreMode === 'image'
          ? '/api/v1/video/image/generate'
          : bsreMode === 'video'
            ? '/api/v1/video/generate'
            : '/api/v1/adaptive-video/generate';

      const effectivePrompt = injectBrief
        ? `${bsrePrompt} | Contexto: ${compiled.projectName} (${vertical}, ritmo ${pace}, estilo ${activePreset.name}, acento ${activePreset.colors.accent}). Objetivo: ${goal}`
        : bsrePrompt;

      const payload =
        bsreMode === 'image'
          ? {
              prompt: effectivePrompt,
              provider: 'sovereign',
              style: activePreset.id,
              aspectRatio: '16:9',
            }
          : bsreMode === 'video'
            ? {
                prompt: effectivePrompt,
                provider: 'sovereign',
                duration: 4,
                style: activePreset.id,
              }
            : {
                prompt: effectivePrompt,
                target_style: activePreset.id,
                duration_seconds: 4,
              };

      const res = await authenticatedFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      const durationMs = Math.round(performance.now() - started);
      if (!res.ok) {
        setBsreResult({ error: data?.error || `HTTP ${res.status}`, durationMs });
      } else {
        setBsreResult({
          imageUrl: data?.imageUrl || data?.url || data?.data?.imageUrl,
          videoUrl: data?.videoUrl || data?.video?.url || data?.data?.videoUrl,
          jobId: data?.job_id || data?.jobId,
          engine: data?.engine || `rust-media-sidecar/${bsreMode}`,
          durationMs,
        });
      }
    } catch (err) {
      setBsreResult({
        error: err instanceof Error ? err.message : 'Error de red',
        durationMs: Math.round(performance.now() - started),
      });
    } finally {
      setBsreLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Motor de Design Tokens */}
      <SpotlightBentoCard className="rounded-2xl border border-white/10 bg-zinc-900/70 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Palette className="w-5 h-5 text-emerald-400" />
            <h2 className="text-lg font-semibold text-zinc-50">
              1. Motor de Design Tokens &amp; Presets
            </h2>
          </div>
          {appliedMessage && (
            <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              {appliedMessage}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
          {(Object.keys(CRAFT_PRESETS) as CraftPresetId[]).map((id) => {
            const preset = CRAFT_PRESETS[id];
            const isActive = selectedPreset === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleApplyTheme(id)}
                className={`text-left rounded-xl p-3.5 border transition-colors ${
                  isActive
                    ? 'border-emerald-400/60 bg-emerald-500/10'
                    : 'border-white/10 bg-zinc-950/50 hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-sm font-medium text-zinc-100">{preset.name}</span>
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/20"
                    style={{ backgroundColor: preset.colors.accent }}
                  />
                </div>
                <p className="text-xs text-zinc-400 line-clamp-2">{preset.description}</p>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-lg bg-zinc-950/60 border border-white/5 p-3">
            <span className="text-zinc-500 block">Grilla / Card</span>
            <span className="text-zinc-200 font-mono">
              {activePreset.spacing.unitPx}px · {activePreset.spacing.cardPadding}
            </span>
          </div>
          <div className="rounded-lg bg-zinc-950/60 border border-white/5 p-3">
            <span className="text-zinc-500 block">Gap / Radio</span>
            <span className="text-zinc-200 font-mono">
              {activePreset.spacing.gridGap} · {activePreset.spacing.radiusCard}
            </span>
          </div>
          <div className="rounded-lg bg-zinc-950/60 border border-white/5 p-3">
            <span className="text-zinc-500 block">Spring Physics</span>
            <span className="text-zinc-200 font-mono">
              k={activePreset.motion.springStiffness} d={activePreset.motion.springDamping}
            </span>
          </div>
          <div className="rounded-lg bg-zinc-950/60 border border-white/5 p-3">
            <span className="text-zinc-500 block">Stagger / Base</span>
            <span className="text-zinc-200 font-mono">
              {activePreset.motion.staggerMs}ms / {activePreset.motion.durationBaseMs}ms
            </span>
          </div>
        </div>
      </SpotlightBentoCard>

      {/* 2. Compilador Smart Brief */}
      <SpotlightBentoCard className="rounded-2xl border border-white/10 bg-zinc-900/70 p-6">
        <div className="flex items-center gap-2 mb-4">
          <Sparkles className="w-5 h-5 text-sky-400" />
          <h2 className="text-lg font-semibold text-zinc-50">2. Compilador Smart Brief</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
          <input
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            placeholder="Nombre del proyecto"
            className="rounded-lg bg-zinc-950/70 border border-white/10 px-3 py-2 text-sm text-zinc-100"
          />
          <select
            value={vertical}
            onChange={(e) => setVertical(e.target.value as BriefVertical)}
            className="rounded-lg bg-zinc-950/70 border border-white/10 px-3 py-2 text-sm text-zinc-100"
          >
            {VERTICAL_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <select
            value={pace}
            onChange={(e) => setPace(e.target.value as BriefPace)}
            className="rounded-lg bg-zinc-950/70 border border-white/10 px-3 py-2 text-sm text-zinc-100"
          >
            {PACE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <input
          type="text"
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          placeholder="Objetivo del proyecto..."
          className="w-full rounded-lg bg-zinc-950/70 border border-white/10 px-3 py-2 text-sm text-zinc-100 mb-4"
        />

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-sky-300 mb-3">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4" />
            <span>{compiled.summary}</span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-sky-500/10 border border-sky-400/30 text-sky-200">
            WCAG {compiled.guardrails.wcagContrastMin} · {compiled.guardrails.notes}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {compiled.sections.map((sec) => (
            <div
              key={sec.id}
              className="rounded-xl bg-zinc-950/60 border border-white/10 p-3 text-xs"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold text-zinc-100 uppercase">{sec.id}</span>
                <span className="font-mono text-[11px] text-sky-400">{sec.primitive}</span>
              </div>
              <p className="text-zinc-400">{sec.notes}</p>
            </div>
          ))}
        </div>
      </SpotlightBentoCard>

      {/* 3. Observabilidad UI & Motion */}
      <SpotlightBentoCard className="rounded-2xl border border-white/10 bg-zinc-900/70 p-6">
        <div className="flex items-center gap-2 mb-4">
          <Activity className="w-5 h-5 text-amber-400" />
          <h2 className="text-lg font-semibold text-zinc-50">
            3. Observabilidad UI &amp; Motion (En Vivo)
          </h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          <div className="rounded-lg bg-zinc-950/60 border border-white/5 p-3">
            <span className="text-zinc-500 block">LCP</span>
            <span className="text-zinc-100 font-mono text-base">
              {metrics.lcpMs !== null ? `${metrics.lcpMs} ms` : '—'}
            </span>
          </div>
          <div className="rounded-lg bg-zinc-950/60 border border-white/5 p-3">
            <span className="text-zinc-500 block">CLS</span>
            <span className="text-zinc-100 font-mono text-base">{metrics.cls}</span>
          </div>
          <div className="rounded-lg bg-zinc-950/60 border border-white/5 p-3">
            <span className="text-zinc-500 block">INP</span>
            <span className="text-zinc-100 font-mono text-base">
              {metrics.inpMs !== null ? `${metrics.inpMs} ms` : '—'}
            </span>
          </div>
          <div className="rounded-lg bg-zinc-950/60 border border-white/5 p-3">
            <span className="text-zinc-500 block">Animaciones GPU</span>
            <span className="text-zinc-100 font-mono text-base">
              {metrics.activeAnimations} ({metrics.nonGpuAnimations} no-GPU)
            </span>
          </div>
          <div className="rounded-lg bg-zinc-950/60 border border-white/5 p-3">
            <span className="text-zinc-500 block">Reduced Motion</span>
            <span className="text-zinc-100 font-mono text-base">
              {metrics.reducedMotion ? 'Activo' : 'Normal'}
            </span>
          </div>
        </div>
      </SpotlightBentoCard>

      {/* 4. Motor Soberano BSRE (Local, sin costo) */}
      <SpotlightBentoCard className="rounded-2xl border border-white/10 bg-zinc-900/70 p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Cpu className="w-5 h-5 text-emerald-400" />
            <h2 className="text-lg font-semibold text-zinc-50">
              4. Motor Soberano BSRE (Local :8083)
            </h2>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-full bg-zinc-800 text-zinc-300 border border-white/10">
            Procedural · Sin API externa
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'image', label: 'Imagen PNG (BSRE)' },
                { id: 'video', label: 'Video MP4 (BSRE)' },
                { id: 'adaptive', label: 'Video Adaptativo' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setBsreMode(m.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  bsreMode === m.id
                    ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                    : 'bg-zinc-950/50 border-white/10 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={injectBrief}
              onChange={(e) => setInjectBrief(e.target.checked)}
              className="rounded border-white/20 bg-zinc-950 text-emerald-500"
            />
            Inyectar Smart Brief al prompt
          </label>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          <input
            type="text"
            value={bsrePrompt}
            onChange={(e) => setBsrePrompt(e.target.value)}
            placeholder="Prompt para render procedural BSRE..."
            className="flex-1 rounded-lg bg-zinc-950/70 border border-white/10 px-3 py-2 text-sm text-zinc-100"
          />
          <button
            type="button"
            onClick={handleTestBsre}
            disabled={bsreLoading}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-medium px-4 py-2 text-sm transition-colors"
          >
            {bsreLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Cpu className="w-4 h-4" />
            )}
            {bsreMode === 'image'
              ? 'Generar PNG Soberano'
              : bsreMode === 'video'
                ? 'Generar Video Soberano'
                : 'Lanzar Video Adaptativo'}
          </button>
        </div>

        {bsreResult && (
          <div className="rounded-xl bg-zinc-950/60 border border-white/10 p-4 text-xs">
            {bsreResult.error ? (
              <p className="text-rose-400">
                Error ({bsreResult.durationMs}ms): {bsreResult.error}
              </p>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-emerald-300">
                  <span>Motor: {bsreResult.engine}</span>
                  <span>Tiempo: {bsreResult.durationMs}ms</span>
                </div>
                {bsreResult.jobId && (
                  <p className="text-zinc-300 font-mono">Job ID: {bsreResult.jobId}</p>
                )}
                {bsreResult.imageUrl && (
                  <img
                    src={bsreResult.imageUrl}
                    alt="Render BSRE"
                    className="max-h-64 rounded-lg border border-white/10 object-contain"
                  />
                )}
                {bsreResult.videoUrl && (
                  <video
                    src={bsreResult.videoUrl}
                    controls
                    className="max-h-64 rounded-lg border border-white/10"
                  />
                )}
              </div>
            )}
          </div>
        )}
      </SpotlightBentoCard>
    </div>
  );
}
