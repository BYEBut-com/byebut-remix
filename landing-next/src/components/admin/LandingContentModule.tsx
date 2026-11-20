'use client';

/**
 * LandingContentModule - Cola de aprobación del content store de la landing.
 *
 * Consume /api/v1/landing/content/* (Express + Postgres):
 * - GET  /pending?status=draft|pending_approval|live|archived
 * - POST /:id/decision {decision: approve|deny}
 * - POST /draft  (nuevo borrador)
 * - POST /seed   (siembra inicial desde server/seed/landing-content.json)
 *
 * Regla de oro: nada llega a la landing pública sin decision:'approve'.
 * El frontend público solo lee status='live'.
 */

import { useCallback, useEffect, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';
import {
  CheckCircle2,
  XCircle,
  RefreshCw,
  FileText,
  Globe,
  Clock,
  Archive,
  Send,
  Plus,
  Database,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';

type ContentStatus = 'draft' | 'pending_approval' | 'live' | 'archived';

interface LandingContentItem {
  id: string;
  section_id: string;
  segment: string;
  locale: string;
  fields: Record<string, unknown>;
  status: ContentStatus;
  version: number;
  source: string;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

const STATUS_TABS: { id: ContentStatus; label: string; icon: typeof Clock }[] = [
  { id: 'pending_approval', label: 'Pendientes', icon: Clock },
  { id: 'draft', label: 'Borradores', icon: FileText },
  { id: 'live', label: 'Publicados', icon: Globe },
  { id: 'archived', label: 'Archivados', icon: Archive },
];

const STATUS_COLORS: Record<ContentStatus, string> = {
  draft: 'bg-slate-600/40 text-slate-300',
  pending_approval: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  live: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  archived: 'bg-slate-700/40 text-slate-400',
};

function fieldsPreview(fields: Record<string, unknown>): string {
  try {
    const s = JSON.stringify(fields);
    return s.length > 140 ? `${s.slice(0, 140)}…` : s;
  } catch {
    return '{}';
  }
}

export function LandingContentModule() {
  const [tab, setTab] = useState<ContentStatus>('pending_approval');
  const [items, setItems] = useState<LandingContentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showDraftForm, setShowDraftForm] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Draft form
  const [draftSection, setDraftSection] = useState('hero');
  const [draftSegment, setDraftSegment] = useState('*');
  const [draftLocale, setDraftLocale] = useState('es');
  const [draftSource, setDraftSource] = useState('agent');
  const [draftFields, setDraftFields] = useState('{\n  \n}');
  const [draftSubmit, setDraftSubmit] = useState(true);
  const [draftBusy, setDraftBusy] = useState(false);

  const load = useCallback(async (status: ContentStatus) => {
    setLoading(true);
    setError(null);
    try {
      const res = await authenticatedFetch(`/api/v1/landing/content/pending?status=${status}`);
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setError(data?.error || `Error ${res.status}`);
        setItems([]);
      } else {
        setItems(data.items as LandingContentItem[]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error de red');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(tab);
  }, [tab, load]);

  const decide = async (id: string, decision: 'approve' | 'deny') => {
    setBusyId(id);
    setNotice(null);
    try {
      const res = await authenticatedFetch(`/api/v1/landing/content/${id}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, decided_by: 'admin-panel' }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setNotice(`Error: ${data?.error || res.status}`);
      } else {
        setNotice(decision === 'approve' ? 'Aprobado y publicado (live).' : 'Rechazado (archivado).');
        void load(tab);
      }
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Error de red');
    } finally {
      setBusyId(null);
    }
  };

  const submitDraft = async () => {
    setDraftBusy(true);
    setNotice(null);
    try {
      let fields: Record<string, unknown>;
      try {
        fields = JSON.parse(draftFields);
      } catch {
        setNotice('JSON de fields inválido');
        setDraftBusy(false);
        return;
      }
      const res = await authenticatedFetch('/api/v1/landing/content/draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          section_id: draftSection,
          segment: draftSegment || '*',
          locale: draftLocale || 'es',
          fields,
          source: draftSource || 'human',
          submit_for_approval: draftSubmit,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setNotice(`Error: ${data?.error || res.status}`);
      } else {
        setNotice(draftSubmit ? 'Borrador enviado a aprobación.' : 'Borrador guardado.');
        setShowDraftForm(false);
        void load('pending_approval');
        setTab('pending_approval');
      }
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Error de red');
    } finally {
      setDraftBusy(false);
    }
  };

  const runSeed = async () => {
    setSeeding(true);
    setNotice(null);
    try {
      const res = await authenticatedFetch('/api/v1/landing/content/seed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setNotice(`Seed error: ${data?.error || res.status}`);
      } else {
        setNotice(`Seed: ${data.inserted} insertados, ${data.skipped} ya existían.`);
        setTab('pending_approval');
        void load('pending_approval');
      }
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Error de red');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-400">
          Contenido de la landing: borrador → aprobación → publicación. El frontend público solo
          lee items <span className="text-emerald-400">live</span>.
        </p>
        <div className="flex gap-2">
          <button
            onClick={() => setShowDraftForm((v) => !v)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors"
          >
            <Plus className="w-4 h-4" /> Nuevo borrador
          </button>
          <button
            onClick={runSeed}
            disabled={seeding}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm font-medium transition-colors disabled:opacity-50"
          >
            <Database className="w-4 h-4" /> {seeding ? 'Sembrando…' : 'Cargar seed inicial'}
          </button>
          <button
            onClick={() => void load(tab)}
            className="p-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 transition-colors"
            title="Recargar"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {notice && (
        <div className="bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 text-sm text-slate-200">
          {notice}
        </div>
      )}

      {/* Draft form */}
      {showDraftForm && (
        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700 space-y-4">
          <h3 className="font-semibold text-white">Nuevo borrador de contenido</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <label className="text-xs text-slate-400">
              Sección
              <input
                value={draftSection}
                onChange={(e) => setDraftSection(e.target.value)}
                className="mt-1 w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
                placeholder="hero"
              />
            </label>
            <label className="text-xs text-slate-400">
              Segmento (* = global)
              <input
                value={draftSegment}
                onChange={(e) => setDraftSegment(e.target.value)}
                className="mt-1 w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
                placeholder="*"
              />
            </label>
            <label className="text-xs text-slate-400">
              Locale
              <input
                value={draftLocale}
                onChange={(e) => setDraftLocale(e.target.value)}
                className="mt-1 w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
              />
            </label>
            <label className="text-xs text-slate-400">
              Fuente
              <input
                value={draftSource}
                onChange={(e) => setDraftSource(e.target.value)}
                className="mt-1 w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
                placeholder="agent | human"
              />
            </label>
          </div>
          <label className="block text-xs text-slate-400">
            Fields (JSON)
            <textarea
              value={draftFields}
              onChange={(e) => setDraftFields(e.target.value)}
              rows={8}
              className="mt-1 w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-emerald-200 font-mono"
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={draftSubmit}
              onChange={(e) => setDraftSubmit(e.target.checked)}
              className="rounded"
            />
            Enviar directo a aprobación
          </label>
          <button
            onClick={submitDraft}
            disabled={draftBusy}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition-colors disabled:opacity-50"
          >
            <Send className="w-4 h-4" /> {draftBusy ? 'Guardando…' : 'Guardar borrador'}
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-700">
        {STATUS_TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-2 px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              tab === id
                ? 'border-blue-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
            {id === 'pending_approval' && items.length > 0 && tab === id && (
              <span className="ml-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-xs">
                {items.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* List */}
      {loading ? (
        <div className="text-center py-12 text-slate-400">Cargando…</div>
      ) : error ? (
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-6 text-red-300 text-sm">
          {error}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-slate-800 rounded-xl p-8 border border-slate-700 text-center text-slate-400">
          No hay items en estado <span className="text-slate-200">{tab}</span>.
          {tab === 'pending_approval' && (
            <button onClick={runSeed} className="ml-2 text-blue-400 hover:underline">
              Cargar seed inicial
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden"
            >
              <div className="flex flex-wrap items-center gap-3 px-5 py-4">
                <button
                  onClick={() => setExpanded(expanded === item.id ? null : item.id)}
                  className="text-slate-400 hover:text-white"
                >
                  {expanded === item.id ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                </button>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-white">{item.section_id}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs border ${STATUS_COLORS[item.status]}`}
                    >
                      {item.status}
                    </span>
                    <span className="text-xs text-slate-400">
                      segmento: {item.segment} · locale: {item.locale} · v{item.version}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 truncate font-mono">
                    {fieldsPreview(item.fields)}
                  </p>
                </div>
                <div className="text-xs text-slate-500">
                  {item.source}
                  {item.created_by ? ` · ${item.created_by}` : ''}
                  <br />
                  {new Date(item.created_at).toLocaleString()}
                </div>
                {item.status === 'pending_approval' && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => void decide(item.id, 'approve')}
                      disabled={busyId === item.id}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Aprobar
                    </button>
                    <button
                      onClick={() => void decide(item.id, 'deny')}
                      disabled={busyId === item.id}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600/80 hover:bg-red-500 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Rechazar
                    </button>
                  </div>
                )}
              </div>
              {expanded === item.id && (
                <pre className="px-5 pb-4 text-xs text-emerald-200/80 font-mono bg-slate-900/60 overflow-x-auto">
                  {JSON.stringify(item.fields, null, 2)}
                </pre>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
