'use client';

/**
 * Pestaña Código del Control Center — Monaco read-only sobre
 * GET /api/v1/system/file (admin-only, allowlist de extensiones).
 * Monaco se carga lazy (dynamic import) para no inflar el bundle de la página.
 */

import { useCallback, useState } from 'react';
import dynamic from 'next/dynamic';
import { useAuthStore } from '@/contexts/auth-store';
import { FileCode2, FolderOpen } from 'lucide-react';

const Editor = dynamic(() => import('@monaco-editor/react'), {
  ssr: false,
  loading: () => <div className="p-6 text-sm text-slate-500">Cargando editor…</div>,
});

const PRESETS = [
  'server/index.ts',
  'server/routes/loader.ts',
  'server/services/websocketServer.ts',
  'server/services/rustWsProxy.ts',
  'server/routes/avatars.ts',
  'landing-next/src/lib/wsUrl.ts',
  'docs/STATE.md',
  'AGENTS.md',
];

function langFor(path: string): string {
  if (/\.tsx?$/.test(path)) return 'typescript';
  if (/\.jsx?$/.test(path)) return 'javascript';
  if (/\.rs$/.test(path)) return 'rust';
  if (/\.py$/.test(path)) return 'python';
  if (/\.sql$/.test(path)) return 'sql';
  if (/\.json$/.test(path)) return 'json';
  if (/\.md$/.test(path)) return 'markdown';
  return 'plaintext';
}

const card = 'bg-slate-900/60 border border-slate-800 rounded-2xl p-6';

export function SystemCodePanel() {
  const session = useAuthStore((s) => s.session);
  const [path, setPath] = useState(PRESETS[0]);
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!path.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/system/file?path=${encodeURIComponent(path.trim())}`, {
        credentials: 'include',
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? `HTTP ${res.status}`);
        setContent('');
      } else {
        setContent(data.content ?? '');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setContent('');
    }
    setLoading(false);
  }, [path, session?.access_token]);

  return (
    <div className={card}>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <h2 className="text-xl font-semibold text-white flex items-center gap-2">
          <FileCode2 className="w-5 h-5 text-cyan-400" />
          Código del repo (read-only)
        </h2>
        <div className="flex items-center gap-2">
          <select
            value={PRESETS.includes(path) ? path : ''}
            onChange={(e) => e.target.value && setPath(e.target.value)}
            className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-200"
          >
            <option value="">Presets…</option>
            {PRESETS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <input
            value={path}
            onChange={(e) => setPath(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            placeholder="path/relativo/al/repo.ts"
            className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-200 w-72 font-mono"
          />
          <button
            onClick={load}
            disabled={loading}
            className="text-xs px-2.5 py-1 rounded bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700 flex items-center gap-1 disabled:opacity-50"
          >
            <FolderOpen className="w-3 h-3" />
            {loading ? 'Leyendo…' : 'Abrir'}
          </button>
        </div>
      </div>
      {error && <p className="text-sm text-red-400 mb-3">{error}</p>}
      <div className="h-[32rem] rounded-lg overflow-hidden border border-slate-800">
        {content ? (
          <Editor
            height="100%"
            language={langFor(path)}
            value={content}
            theme="vs-dark"
            options={{
              readOnly: true,
              minimap: { enabled: false },
              fontSize: 12,
              scrollBeyondLastLine: false,
              automaticLayout: true,
            }}
          />
        ) : (
          <div className="h-full flex items-center justify-center text-sm text-slate-500">
            {loading ? 'Cargando…' : 'Ingresá un path y apretá Abrir.'}
          </div>
        )}
      </div>
    </div>
  );
}
