'use client';

import { useEffect, useState } from 'react';
import { request } from '@/lib/api';
import { Package, ShieldCheck, ShieldAlert, Download, Box, RefreshCw } from 'lucide-react';

interface PackSignature {
  status?: string;
  vc_id?: string;
  agent_did?: string;
  expires_at?: string;
}

interface PackComponentCounts {
  skills: number;
  rules: number;
  missions: number;
  hooks: number;
  agents: number;
  mcp: number;
}

interface Pack {
  name: string;
  version?: string | null;
  description?: string | null;
  kind?: string | null;
  author?: string | null;
  license?: string | null;
  requires?: Record<string, unknown> | null;
  endpoints?: Record<string, string> | null;
  components?: PackComponentCounts;
  component_lists?: Record<string, string[]>;
  signature?: PackSignature | null;
  installed?: boolean;
  installed_version?: string | null;
  installed_at?: string | null;
  install_signature_status?: string | null;
  install_vc_id?: string | null;
  install_agent_did?: string | null;
  install_expires_at?: string | null;
  missing_spec?: boolean;
  parse_error?: string;
}

interface PacksResponse {
  packs: Pack[];
  total: number;
  installed_count: number;
}

const COMPONENT_LABELS: Record<keyof PackComponentCounts, string> = {
  skills: 'Skills',
  rules: 'Rules',
  missions: 'Missions',
  hooks: 'Hooks',
  agents: 'Agentes',
  mcp: 'MCP',
};

function SignatureBadge({ status }: { status?: string | null }) {
  if (status === 'signed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-400">
        <ShieldCheck className="h-3 w-3" /> Firmado
      </span>
    );
  }
  if (status) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-400">
        <ShieldAlert className="h-3 w-3" /> {status}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-zinc-500/10 px-2 py-0.5 text-xs font-medium text-zinc-400">
      <ShieldAlert className="h-3 w-3" /> Sin firma
    </span>
  );
}

export default function PacksAdminPage() {
  const [data, setData] = useState<PacksResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await request<PacksResponse>('GET', '/api/v1/admin/packs');
      if (res.error || !res.data) throw new Error(res.error || 'Respuesta vacía');
      setData(res.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error cargando packs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-zinc-100">
            <Package className="h-6 w-6 text-indigo-400" /> Marketplace de Packs
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Packs de capacidades desplegables (skills, rules, missions, hooks, agentes) firmados con
            AgentCredential. Instalación vía CLI:{' '}
            <code className="rounded bg-zinc-800 px-1 text-xs">
              byebut pack install &lt;name&gt;
            </code>
          </p>
        </div>
        <button
          onClick={() => void load()}
          className="inline-flex items-center gap-2 rounded-lg bg-zinc-800 px-3 py-2 text-sm text-zinc-200 hover:bg-zinc-700"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Actualizar
        </button>
      </header>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {data && (
        <div className="grid gap-2 text-sm text-zinc-400">
          <span>
            {data.total} packs en registry · {data.installed_count} instalados
          </span>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {data?.packs.map((pack) => {
          const open = expanded === pack.name;
          return (
            <div key={pack.name} className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="truncate font-semibold text-zinc-100">{pack.name}</h2>
                    {pack.version && <span className="text-xs text-zinc-500">v{pack.version}</span>}
                    {pack.kind && (
                      <span className="rounded bg-indigo-500/10 px-1.5 py-0.5 text-xs text-indigo-300">
                        {pack.kind}
                      </span>
                    )}
                  </div>
                  {pack.description && (
                    <p className="mt-1 line-clamp-2 text-sm text-zinc-400">{pack.description}</p>
                  )}
                  {pack.parse_error && (
                    <p className="mt-1 text-xs text-red-400">
                      pack.json inválido: {pack.parse_error}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {pack.installed ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-400">
                      <Download className="h-3 w-3" /> Instalado
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-zinc-700/40 px-2 py-0.5 text-xs text-zinc-400">
                      <Box className="h-3 w-3" /> Disponible
                    </span>
                  )}
                  <SignatureBadge
                    status={pack.installed ? pack.install_signature_status : pack.signature?.status}
                  />
                </div>
              </div>

              {pack.components && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {(Object.keys(COMPONENT_LABELS) as (keyof PackComponentCounts)[]).map((key) =>
                    pack.components![key] > 0 ? (
                      <span
                        key={key}
                        className="rounded bg-zinc-800 px-2 py-0.5 text-xs text-zinc-300"
                      >
                        {pack.components![key]} {COMPONENT_LABELS[key]}
                      </span>
                    ) : null
                  )}
                </div>
              )}

              {pack.installed && pack.installed_at && (
                <p className="mt-2 text-xs text-zinc-500">
                  Instalado {new Date(pack.installed_at).toLocaleDateString('es-UY')}
                  {pack.install_expires_at &&
                    ` · credencial vence ${new Date(pack.install_expires_at).toLocaleDateString('es-UY')}`}
                </p>
              )}
              {pack.missing_spec && (
                <p className="mt-2 text-xs text-amber-400">
                  Instalado pero falta pack.json en config/packs (registro huérfano).
                </p>
              )}

              <button
                onClick={() => setExpanded(open ? null : pack.name)}
                className="mt-3 text-xs text-indigo-400 hover:text-indigo-300"
              >
                {open ? 'Ocultar detalle' : 'Ver detalle'}
              </button>

              {open && (
                <div className="mt-3 space-y-3 border-t border-zinc-800 pt-3 text-xs text-zinc-400">
                  {pack.author && (
                    <p>
                      <span className="text-zinc-500">Autor:</span> {pack.author}
                    </p>
                  )}
                  {pack.license && (
                    <p>
                      <span className="text-zinc-500">Licencia:</span> {pack.license}
                    </p>
                  )}
                  {pack.requires && (
                    <div>
                      <p className="text-zinc-500">Requiere:</p>
                      <pre className="mt-1 overflow-x-auto rounded bg-zinc-950 p-2 text-zinc-300">
                        {JSON.stringify(pack.requires, null, 2)}
                      </pre>
                    </div>
                  )}
                  {pack.endpoints && (
                    <div>
                      <p className="text-zinc-500">Endpoints del swarm:</p>
                      <ul className="mt-1 space-y-0.5 font-mono">
                        {Object.entries(pack.endpoints).map(([k, v]) => (
                          <li key={k}>
                            <span className="text-indigo-300">{k}</span> → {v}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {pack.component_lists &&
                    Object.entries(pack.component_lists).some(
                      ([, v]) => Array.isArray(v) && v.length > 0
                    ) && (
                      <div>
                        <p className="text-zinc-500">Componentes:</p>
                        <ul className="mt-1 max-h-48 space-y-0.5 overflow-y-auto font-mono">
                          {Object.entries(pack.component_lists).flatMap(([kind, items]) =>
                            (items ?? []).map((item) => (
                              <li key={`${kind}:${item}`}>
                                {kind}: {item}
                              </li>
                            ))
                          )}
                        </ul>
                      </div>
                    )}
                  {(pack.install_vc_id || pack.signature?.vc_id) && (
                    <div>
                      <p className="text-zinc-500">AgentCredential:</p>
                      <p className="mt-1 break-all font-mono text-zinc-300">
                        {pack.install_vc_id ?? pack.signature?.vc_id}
                      </p>
                      <p className="mt-1 break-all font-mono text-zinc-500">
                        {pack.install_agent_did ?? pack.signature?.agent_did}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {data && data.packs.length === 0 && !loading && (
          <p className="col-span-full text-sm text-zinc-500">
            No hay packs declarados en config/packs.
          </p>
        )}
      </div>
    </div>
  );
}
