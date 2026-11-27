'use client';

/**
 * TimelineTab — Neural Media Studio Fase 2
 *
 * Editor Timeline Multi-Track + panel lateral con:
 *  - Proyectos persistidos (timeline_state en media_projects)
 *  - Biblioteca de assets (media_assets) → clips con media real
 *  - Preview del clip bajo el playhead
 *  - Render MP4 server-side (ffmpeg) → nuevo media_asset
 *  - Motion Brush modal por clip
 */

import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import {
  TimelineMultiTrack,
  type TimelineMultiTrackHandle,
  type LibraryAssetRef,
} from './TimelineMultiTrack';
import { MotionBrush } from './MotionBrush';
import { VoiceRecorder } from '../../shared/VoiceRecorder';
import { authenticatedFetch, authenticatedDownload } from '@/lib/api';
import type { TrackClip, TimelineTrack, TimelineState, MotionRegion } from './timeline-types';
import {
  Save,
  FolderOpen,
  FilePlus2,
  Clapperboard,
  Image as ImageIcon,
  Music,
  Mic,
  Download,
  Loader2,
  AlertTriangle,
} from 'lucide-react';

interface MotionBrushContext {
  clip: TrackClip;
  track: TimelineTrack;
}

interface LibraryAsset {
  id: string;
  kind: 'image' | 'video' | 'audio' | 'thumbnail' | 'other';
  prompt: string | null;
  mime_type: string;
  duration_seconds: number | null;
  created_at: string;
}

interface ProjectRow {
  id: string;
  name: string;
  description: string | null;
  updated_at: string;
}

const KIND_ICONS: Record<string, typeof ImageIcon> = {
  image: ImageIcon,
  thumbnail: ImageIcon,
  video: Clapperboard,
  audio: Music,
};

function assetName(a: LibraryAsset): string {
  return a.prompt?.slice(0, 32) || `${a.kind} ${a.id.slice(0, 8)}`;
}

export function TimelineTab() {
  const editorRef = useRef<TimelineMultiTrackHandle>(null);
  const [editorKey, setEditorKey] = useState(0);
  const [initialTimeline, setInitialTimeline] = useState<TimelineState | undefined>(undefined);
  const [timeline, setTimeline] = useState<TimelineState | null>(null);

  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [projectName, setProjectName] = useState('Proyecto sin título');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [assets, setAssets] = useState<LibraryAsset[]>([]);
  const [assetsLoading, setAssetsLoading] = useState(false);

  const [rendering, setRendering] = useState(false);
  const [renderWarnings, setRenderWarnings] = useState<string[]>([]);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [lastRenderAssetId, setLastRenderAssetId] = useState<string | null>(null);

  const [ttsText, setTtsText] = useState('');
  const [ttsLoading, setTtsLoading] = useState(false);
  const [ttsError, setTtsError] = useState<string | null>(null);

  const [genPrompt, setGenPrompt] = useState('');
  const [genKind, setGenKind] = useState<'image' | 'video'>('image');
  const [genDuration, setGenDuration] = useState(4);
  const [genLoading, setGenLoading] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const [motionBrushCtx, setMotionBrushCtx] = useState<MotionBrushContext | null>(null);
  const [voiceCommand, setVoiceCommand] = useState('');

  const flash = useCallback((msg: string) => {
    setSavedMsg(msg);
    setTimeout(() => setSavedMsg(null), 3000);
  }, []);

  // ── Carga inicial: proyectos + assets ─────────────────────────────────────
  useEffect(() => {
    authenticatedFetch('/api/v1/media/library/projects')
      .then((r) => (r.ok ? r.json() : { projects: [] }))
      .then((d) => setProjects(d.projects || []))
      .catch(() => {});
    setAssetsLoading(true);
    authenticatedFetch('/api/v1/media/library/assets?limit=100')
      .then((r) => (r.ok ? r.json() : { assets: [] }))
      .then((d) => setAssets((d.assets || []).filter((a: LibraryAsset) => a.kind !== 'other')))
      .catch(() => {})
      .finally(() => setAssetsLoading(false));
  }, []);

  const handleTimelineChange = useCallback((t: TimelineState) => {
    setTimeline(t);
  }, []);

  // ── Proyectos ──────────────────────────────────────────────────────────────
  const refreshProjects = useCallback(() => {
    authenticatedFetch('/api/v1/media/library/projects')
      .then((r) => (r.ok ? r.json() : { projects: [] }))
      .then((d) => setProjects(d.projects || []))
      .catch(() => {});
  }, []);

  const handleSave = useCallback(async () => {
    if (!timeline || saving) return;
    setSaving(true);
    try {
      let pid = projectId;
      if (!pid) {
        const res = await authenticatedFetch('/api/v1/media/library/projects', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: projectName.trim() || 'Proyecto sin título' }),
        });
        if (!res.ok) throw new Error('CREATE_PROJECT_FAILED');
        const { project } = await res.json();
        pid = project.id;
        setProjectId(pid);
      } else {
        await authenticatedFetch(`/api/v1/media/library/projects/${pid}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: projectName.trim() || 'Proyecto sin título' }),
        });
      }
      const res = await authenticatedFetch(`/api/v1/media/library/projects/${pid}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ timeline_state: timeline }),
      });
      if (!res.ok) throw new Error('SAVE_TIMELINE_FAILED');
      flash('✓ Proyecto guardado');
      refreshProjects();
    } catch {
      flash('✗ Error al guardar');
    } finally {
      setSaving(false);
    }
  }, [timeline, saving, projectId, projectName, flash, refreshProjects]);

  const handleNew = useCallback(() => {
    setProjectId(null);
    setProjectName('Proyecto sin título');
    setInitialTimeline(undefined);
    setEditorKey((k) => k + 1);
    flash('Nuevo proyecto');
  }, [flash]);

  const handleLoad = useCallback(
    async (p: ProjectRow) => {
      const res = await authenticatedFetch(`/api/v1/media/library/projects/${p.id}`);
      if (!res.ok) return;
      const { project } = await res.json();
      setProjectId(project.id);
      setProjectName(project.name);
      if (project.timeline_state && typeof project.timeline_state === 'object') {
        setInitialTimeline(project.timeline_state as TimelineState);
      } else {
        setInitialTimeline(undefined);
      }
      setEditorKey((k) => k + 1);
      flash(`Cargado: ${p.name}`);
    },
    [flash]
  );

  // ── Biblioteca → clips ─────────────────────────────────────────────────────
  const handlePickAsset = useCallback(
    async (asset: LibraryAsset) => {
      try {
        const res = await authenticatedFetch(`/api/v1/media/library/assets/${asset.id}/url`);
        if (!res.ok) throw new Error('NO_URL');
        const { url } = await res.json();
        const ref: LibraryAssetRef = {
          id: asset.id,
          kind: asset.kind,
          name: assetName(asset),
          url,
          durationSec: asset.duration_seconds ?? undefined,
        };
        editorRef.current?.addMediaClip(ref);
      } catch {
        flash('✗ No se pudo obtener el asset');
      }
    },
    [flash]
  );

  // ── Render MP4 ─────────────────────────────────────────────────────────────
  const handleRender = useCallback(async () => {
    if (!timeline || rendering) return;
    setRendering(true);
    setRenderError(null);
    setRenderWarnings([]);
    setLastRenderAssetId(null);
    try {
      const res = await authenticatedFetch('/api/v1/media/library/render', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_id: projectId ?? undefined,
          timeline: {
            durationSec: timeline.durationSec,
            tracks: timeline.tracks.map((t) => ({
              kind: t.kind,
              visible: t.visible,
              clips: t.clips.map((c) => ({
                id: c.id,
                label: c.label,
                assetId: c.assetId,
                text: c.text,
                startSec: c.startSec,
                durationSec: c.durationSec,
                muted: c.muted,
                volume: c.volume,
                opacity: c.opacity,
                fadeInSec: c.fadeInSec,
                fadeOutSec: c.fadeOutSec,
                transitionIn: c.transitionIn,
                transitionSec: c.transitionSec,
                fontSize: c.fontSize,
                textPosition: c.textPosition,
              })),
            })),
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setRenderError(data.message || data.error || `RENDER_FAILED (${res.status})`);
        return;
      }
      setRenderWarnings(data.warnings || []);
      setLastRenderAssetId(data.asset?.id ?? null);
      flash('✓ Render completo');
      refreshAssets();
    } catch (e) {
      setRenderError(e instanceof Error ? e.message : 'RENDER_FAILED');
    } finally {
      setRendering(false);
    }
  }, [timeline, rendering, projectId, flash]);

  const handleDownloadRender = useCallback(async () => {
    if (!lastRenderAssetId) return;
    await authenticatedDownload(
      `/api/v1/media/library/assets/${lastRenderAssetId}/file`,
      `render-${Date.now()}.mp4`
    ).catch(() => flash('✗ Error al descargar'));
  }, [lastRenderAssetId, flash]);

  // ── Texto a voz (SAPI on-device) ───────────────────────────────────────────
  const refreshAssets = useCallback(() => {
    authenticatedFetch('/api/v1/media/library/assets?limit=100')
      .then((r) => (r.ok ? r.json() : { assets: [] }))
      .then((d) => setAssets((d.assets || []).filter((a: LibraryAsset) => a.kind !== 'other')))
      .catch(() => {});
  }, []);

  const handleTts = useCallback(async () => {
    const text = ttsText.trim();
    if (!text || ttsLoading) return;
    setTtsLoading(true);
    setTtsError(null);
    try {
      const res = await authenticatedFetch('/api/v1/media/library/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, project_id: projectId ?? undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTtsError(
          data.error === 'TTS_UNSUPPORTED'
            ? 'TTS no soportado en este SO'
            : data.message || `TTS_FAILED (${res.status})`
        );
        return;
      }
      setTtsText('');
      flash('✓ Voz generada');
      refreshAssets();
      // Auto-agregar como clip de audio en el playhead.
      const asset = data.asset;
      if (asset?.id) {
        const urlRes = await authenticatedFetch(`/api/v1/media/library/assets/${asset.id}/url`);
        if (urlRes.ok) {
          const { url } = await urlRes.json();
          editorRef.current?.addMediaClip({
            id: asset.id,
            kind: 'audio',
            name: `Voz: ${text.slice(0, 24)}`,
            url,
          });
        }
      }
    } catch {
      setTtsError('TTS_FAILED');
    } finally {
      setTtsLoading(false);
    }
  }, [ttsText, ttsLoading, projectId, flash, refreshAssets]);

  // ── Generar imagen (OpenAI si hay key, si no Pollinations) ────────────────
  const handleGenerate = useCallback(async () => {
    const prompt = genPrompt.trim();
    if (!prompt || genLoading) return;
    setGenLoading(true);
    setGenError(null);
    try {
      const endpoint =
        genKind === 'video'
          ? '/api/v1/media/library/generate-video'
          : '/api/v1/media/library/generate-image';
      const body: Record<string, unknown> = { prompt, project_id: projectId ?? undefined };
      if (genKind === 'video') body.duration_seconds = genDuration;
      const res = await authenticatedFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setGenError(
          data.error === 'MEDIA_SIDECAR_UNAVAILABLE'
            ? 'Sidecar de video offline (:8083)'
            : data.message || data.error || `GEN_FAILED (${res.status})`
        );
        return;
      }
      setGenPrompt('');
      flash(`✓ ${genKind === 'video' ? 'Video' : 'Imagen'} generado (${data.provider ?? 'auto'})`);
      refreshAssets();
      const asset = data.asset;
      if (asset?.id) {
        const urlRes = await authenticatedFetch(`/api/v1/media/library/assets/${asset.id}/url`);
        if (urlRes.ok) {
          const { url } = await urlRes.json();
          editorRef.current?.addMediaClip({
            id: asset.id,
            kind: genKind,
            name: `${genKind === 'video' ? 'Vid' : 'Img'}: ${prompt.slice(0, 24)}`,
            url,
            durationSec: genKind === 'video' ? genDuration : 4,
          });
        }
      }
    } catch {
      setGenError('GEN_FAILED');
    } finally {
      setGenLoading(false);
    }
  }, [genPrompt, genKind, genDuration, genLoading, projectId, flash, refreshAssets]);

  // ── Motion Brush / voz (sin cambios de comportamiento) ────────────────────
  const handleVoiceTranscribe = useCallback((text: string) => {
    setVoiceCommand(text);
    console.log('Comando de voz:', text);
  }, []);

  const handleOpenMotionBrush = useCallback((clip: TrackClip, track: TimelineTrack) => {
    setMotionBrushCtx({ clip, track });
  }, []);

  const handleApplyMotionBrush = useCallback((_regions: MotionRegion[]) => {
    setMotionBrushCtx(null);
  }, []);

  const handleExport = useCallback((t: TimelineState) => {
    const json = JSON.stringify(t, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `byebut-timeline-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  return (
    <div className="flex flex-col h-full min-h-0">
      {savedMsg && (
        <div className="fixed top-4 right-4 z-50 px-4 py-2 bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-lg animate-fade-in">
          {savedMsg}
        </div>
      )}

      {/* Voice Command Input */}
      <div className="border-b border-slate-800 px-4 py-2 shrink-0">
        <div className="flex items-center gap-2">
          <VoiceRecorder
            onTranscribe={handleVoiceTranscribe}
            disabled={false}
            language="es"
            maxDuration={30}
          />
          {voiceCommand && <span className="text-xs text-slate-400 italic">"{voiceCommand}"</span>}
        </div>
      </div>

      <div className="flex flex-1 min-h-0">
        {/* Editor */}
        <div className="flex-1 min-w-0 min-h-0">
          <TimelineMultiTrack
            key={editorKey}
            ref={editorRef}
            initialTimeline={initialTimeline}
            onTimelineChange={handleTimelineChange}
            onExport={handleExport}
            onOpenMotionBrush={handleOpenMotionBrush}
          />
        </div>

        {/* Panel lateral */}
        <aside className="w-80 shrink-0 border-l border-slate-800 bg-slate-950/60 flex flex-col min-h-0">
          {/* Proyectos */}
          <section className="border-b border-slate-800 p-3 space-y-2">
            <div className="flex items-center gap-1.5">
              <input
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                className="flex-1 text-xs bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                placeholder="Nombre del proyecto"
              />
              <button
                onClick={handleNew}
                title="Nuevo proyecto"
                className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white"
              >
                <FilePlus2 className="w-4 h-4" />
              </button>
              <button
                onClick={handleSave}
                disabled={saving || !timeline}
                title="Guardar proyecto"
                className="p-1.5 rounded bg-cyan-700 hover:bg-cyan-600 text-white disabled:opacity-40"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
              </button>
            </div>
            {projects.length > 0 && (
              <div className="flex items-center gap-1.5">
                <FolderOpen className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <select
                  value={projectId ?? ''}
                  onChange={(e) => {
                    const p = projects.find((x) => x.id === e.target.value);
                    if (p) handleLoad(p);
                  }}
                  className="flex-1 text-xs bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-slate-300 focus:outline-none"
                >
                  <option value="">Cargar proyecto…</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </section>

          {/* Preview */}
          <section className="border-b border-slate-800 p-3">
            <h3 className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold mb-2">
              Preview
            </h3>
            <TimelinePreview timeline={timeline} />
          </section>

          {/* Generar media */}
          <section className="border-b border-slate-800 p-3 space-y-2">
            <div className="flex items-center gap-1.5">
              <h3 className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold flex-1">
                Generar
              </h3>
              <select
                value={genKind}
                onChange={(e) => setGenKind(e.target.value as 'image' | 'video')}
                className="text-xs bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-slate-200"
              >
                <option value="image">Imagen</option>
                <option value="video">Video</option>
              </select>
              {genKind === 'video' && (
                <input
                  type="number"
                  min={1}
                  max={15}
                  value={genDuration}
                  onChange={(e) =>
                    setGenDuration(Math.min(15, Math.max(1, Number(e.target.value) || 4)))
                  }
                  title="Duración (s)"
                  className="w-14 text-xs bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-slate-200"
                />
              )}
            </div>
            <textarea
              value={genPrompt}
              onChange={(e) => setGenPrompt(e.target.value)}
              placeholder={
                genKind === 'video'
                  ? 'Describí el video a generar…'
                  : 'Describí la imagen a generar…'
              }
              rows={2}
              maxLength={genKind === 'video' ? 500 : 2000}
              className="w-full text-xs bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 resize-none"
            />
            {genError && <p className="text-[11px] text-rose-400">{genError}</p>}
            <button
              onClick={handleGenerate}
              disabled={genLoading || !genPrompt.trim()}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-700 hover:bg-cyan-600 text-white text-xs font-semibold disabled:opacity-40 transition-colors"
            >
              {genLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : genKind === 'video' ? (
                <Clapperboard className="w-3.5 h-3.5" />
              ) : (
                <ImageIcon className="w-3.5 h-3.5" />
              )}
              {genLoading
                ? 'Generando…'
                : `Generar ${genKind === 'video' ? 'video' : 'imagen'} → clip`}
            </button>
          </section>

          {/* Texto a voz */}
          <section className="border-b border-slate-800 p-3 space-y-2">
            <h3 className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">
              Texto a voz
            </h3>
            <textarea
              value={ttsText}
              onChange={(e) => setTtsText(e.target.value)}
              placeholder="Escribí el texto a narrar…"
              rows={2}
              maxLength={5000}
              className="w-full text-xs bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 resize-none"
            />
            {ttsError && <p className="text-[11px] text-rose-400">{ttsError}</p>}
            <button
              onClick={handleTts}
              disabled={ttsLoading || !ttsText.trim()}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold disabled:opacity-40 transition-colors"
            >
              {ttsLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Mic className="w-3.5 h-3.5" />
              )}
              {ttsLoading ? 'Sintetizando…' : 'Generar voz → clip de audio'}
            </button>
          </section>

          {/* Biblioteca */}
          <section className="flex-1 min-h-0 flex flex-col p-3">
            <h3 className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold mb-2 shrink-0">
              Biblioteca → clic para agregar al playhead
            </h3>
            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
              {assetsLoading && <p className="text-xs text-slate-500">Cargando…</p>}
              {!assetsLoading && assets.length === 0 && (
                <p className="text-xs text-slate-500">
                  Sin assets. Generá imágenes/video en el tab Generar y se guardan acá.
                </p>
              )}
              {assets.map((a) => {
                const Icon = KIND_ICONS[a.kind] ?? ImageIcon;
                return (
                  <button
                    key={a.id}
                    onClick={() => handlePickAsset(a)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-left transition-colors"
                  >
                    <Icon className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span className="text-xs text-slate-300 truncate flex-1">{assetName(a)}</span>
                    <span className="text-[10px] text-slate-500 uppercase">{a.kind}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Render */}
          <section className="border-t border-slate-800 p-3 space-y-2">
            {renderError && (
              <p className="text-[11px] text-rose-400 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {renderError}
              </p>
            )}
            {renderWarnings.length > 0 && (
              <ul className="text-[10px] text-amber-400/90 space-y-0.5 max-h-16 overflow-y-auto">
                {renderWarnings.map((w, i) => (
                  <li key={i}>· {w}</li>
                ))}
              </ul>
            )}
            <div className="flex gap-1.5">
              <button
                onClick={handleRender}
                disabled={rendering || !timeline}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-violet-700 hover:bg-violet-600 text-white text-xs font-semibold disabled:opacity-40 transition-colors"
              >
                {rendering ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Clapperboard className="w-3.5 h-3.5" />
                )}
                {rendering ? 'Renderizando…' : 'Render MP4'}
              </button>
              {lastRenderAssetId && (
                <button
                  onClick={handleDownloadRender}
                  title="Descargar último render"
                  className="p-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white"
                >
                  <Download className="w-4 h-4" />
                </button>
              )}
            </div>
          </section>
        </aside>
      </div>

      {/* Motion Brush Modal */}
      {motionBrushCtx && (
        <MotionBrush
          clip={motionBrushCtx.clip}
          track={motionBrushCtx.track}
          initialRegions={motionBrushCtx.clip.motionBrushMask ?? []}
          sourceBase64={motionBrushCtx.clip.thumbnailBase64 ?? null}
          onApply={handleApplyMotionBrush}
          onClose={() => setMotionBrushCtx(null)}
        />
      )}
    </div>
  );
}

// ─── Preview ─────────────────────────────────────────────────────────────────

function TimelinePreview({ timeline }: { timeline: TimelineState | null }) {
  const [urlCache, setUrlCache] = useState<Record<string, string>>({});

  const active = useMemo(() => {
    if (!timeline) return null;
    const t = timeline.playheadSec;
    // Primera pista (arriba) con clip visual que cubra el playhead.
    for (const track of timeline.tracks) {
      if (track.kind !== 'video' && track.kind !== 'image') continue;
      if (track.visible === false) continue;
      const clip = track.clips.find(
        (c) => c.startSec <= t && t < c.startSec + c.durationSec && c.assetId
      );
      if (clip) return { clip, trackKind: track.kind as 'video' | 'image' };
    }
    return null;
  }, [timeline]);

  const activeTexts = useMemo(() => {
    if (!timeline) return [];
    const t = timeline.playheadSec;
    return timeline.tracks
      .filter((tr) => tr.kind === 'text' && tr.visible !== false)
      .flatMap((tr) =>
        tr.clips
          .filter((c) => c.startSec <= t && t < c.startSec + c.durationSec)
          .map((c) => ({ ...c, track: tr }))
      );
  }, [timeline]);

  // Resolver signed URL si el clip no trae mediaUrl (proyecto cargado).
  useEffect(() => {
    if (!active?.clip.assetId || active.clip.mediaUrl || urlCache[active.clip.assetId]) return;
    let cancelled = false;
    authenticatedFetch(`/api/v1/media/library/assets/${active.clip.assetId}/url`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d?.url)
          setUrlCache((prev) => ({ ...prev, [active.clip.assetId!]: d.url }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [active, urlCache]);

  if (!timeline) {
    return (
      <div className="aspect-video bg-slate-900 rounded-lg flex items-center justify-center text-xs text-slate-600">
        Editor vacío
      </div>
    );
  }
  if (!active) {
    return (
      <div className="aspect-video bg-slate-900 rounded-lg flex flex-col items-center justify-center gap-1 text-xs text-slate-600">
        <Clapperboard className="w-6 h-6" />
        Sin clip visual en el playhead
      </div>
    );
  }

  const mediaUrl = active.clip.mediaUrl || urlCache[active.clip.assetId!];
  const localSec = timeline.playheadSec - active.clip.startSec;

  return (
    <div className="relative aspect-video bg-black rounded-lg overflow-hidden">
      {mediaUrl && active.trackKind === 'video' ? (
        <PreviewVideo key={active.clip.id} src={mediaUrl} localSec={localSec} />
      ) : mediaUrl ? (
        <img src={mediaUrl} alt={active.clip.label} className="w-full h-full object-contain" />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-xs text-slate-500">
          Cargando media…
        </div>
      )}
      {activeTexts.map((c) => (
        <div
          key={c.id}
          className="absolute left-0 right-0 text-center text-white text-lg font-bold drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] pointer-events-none"
          style={{ top: '12%' }}
        >
          {c.text || c.label}
        </div>
      ))}
      <div className="absolute bottom-1 left-2 text-[10px] font-mono text-cyan-300/80 bg-black/50 px-1.5 py-0.5 rounded">
        {active.clip.label}
      </div>
    </div>
  );
}

/** <video> que se sincroniza al playhead cuando está pausado; en playback queda libre (drift aceptable). */
function PreviewVideo({ src, localSec }: { src: string; localSec: number }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (v.paused && Math.abs(v.currentTime - localSec) > 0.25) {
      v.currentTime = Math.max(0, localSec);
    }
  }, [localSec, src]);
  return <video ref={ref} src={src} className="w-full h-full object-contain" muted playsInline />;
}

export default TimelineTab;
