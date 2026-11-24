'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Key,
  Plus,
  Copy,
  Check,
  Trash2,
  BookOpen,
  AlertTriangle,
  RefreshCw,
  Building2,
} from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';
import { useOrg } from '@/lib/OrgContext';
import { useAuth } from '@/contexts/AuthContext';

interface ApiKeyItem {
  id: string;
  name?: string;
  permissions?: string[];
  isActive?: boolean;
  is_active?: boolean;
  lastUsedAt?: string | null;
  last_used_at?: string | null;
  createdAt?: string;
  created_at?: string;
  requestCount?: number;
  requestsThisMonth?: number;
}

interface CreatedKey {
  id: string;
  key?: string;
  raw_key?: string;
  name?: string;
}

function isActive(k: ApiKeyItem): boolean {
  return k.isActive ?? k.is_active ?? true;
}

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-AR');
}

export default function APIPage() {
  const { session, isLoading: authLoading } = useAuth();
  const { currentOrg, orgs, loading: orgLoading } = useOrg();
  const org = currentOrg ?? orgs[0] ?? null;
  const canManage = org?.role === 'owner' || org?.role === 'admin';

  const [keys, setKeys] = useState<ApiKeyItem[] | null>(null);
  const [keysError, setKeysError] = useState<string | null>(null);
  const [newKeyName, setNewKeyName] = useState('');
  const [creating, setCreating] = useState(false);
  const [createdKey, setCreatedKey] = useState<CreatedKey | null>(null);
  const [copied, setCopied] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const loadKeys = useCallback(async () => {
    if (!org || !canManage) {
      setKeys(null);
      return;
    }
    setKeysError(null);
    try {
      const res = await authenticatedFetch(`/api/v1/carbon/org/${org.id}/api-keys`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.message || `Error ${res.status}`);
      }
      const json = await res.json();
      setKeys(Array.isArray(json?.api_keys) ? json.api_keys : []);
    } catch (err) {
      setKeysError(err instanceof Error ? err.message : 'No se pudieron cargar las claves');
      setKeys([]);
    }
  }, [org, canManage]);

  useEffect(() => {
    if (!authLoading && !orgLoading) void loadKeys();
  }, [authLoading, orgLoading, loadKeys]);

  const handleCreate = async () => {
    const name = newKeyName.trim();
    if (!org || !name || creating) return;
    setCreating(true);
    setCreatedKey(null);
    try {
      const res = await authenticatedFetch(`/api/v1/carbon/org/${org.id}/api-keys`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, permissions: ['read'] }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.message || `Error ${res.status}`);
      setCreatedKey(json?.api_key ?? null);
      setNewKeyName('');
      void loadKeys();
    } catch (err) {
      setKeysError(err instanceof Error ? err.message : 'No se pudo crear la clave');
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (keyId: string) => {
    if (!org || revokingId) return;
    setRevokingId(keyId);
    try {
      const res = await authenticatedFetch(`/api/v1/carbon/org/${org.id}/api-keys/${keyId}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.message || `Error ${res.status}`);
      }
      void loadKeys();
    } catch (err) {
      setKeysError(err instanceof Error ? err.message : 'No se pudo revocar la clave');
    } finally {
      setRevokingId(null);
    }
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard no disponible */
    }
  };

  const rawKey = createdKey?.key ?? createdKey?.raw_key ?? null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-white">API</h1>
        <p className="text-slate-400 mt-1">
          Claves de integración y documentación para desarrolladores
        </p>
      </div>

      {/* Estado sin sesión */}
      {!authLoading && !session && (
        <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-6 text-center">
          <p className="text-slate-300 font-medium">No autenticado</p>
          <p className="text-slate-400 text-sm mt-1">
            Iniciá sesión para gestionar tus claves API.
          </p>
          <Link
            href="/auth"
            className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500"
          >
            Ir a autenticación
          </Link>
        </div>
      )}

      {session && (
        <>
          {/* Claves de la organización */}
          <section className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-6">
            <div className="flex items-center gap-3 mb-1">
              <Key className="h-5 w-5 text-emerald-400" aria-hidden="true" />
              <h2 className="text-xl font-semibold text-slate-100">Claves API</h2>
            </div>
            <p className="text-sm text-slate-400 mb-5">
              Las claves dan acceso de lectura a los reportes públicos de carbono de tu organización
              vía <code className="text-emerald-300">/api/public/v1/*</code> con el header{' '}
              <code className="text-emerald-300">X-API-Key</code>.
            </p>

            {!org ? (
              <div className="rounded-lg bg-white/[0.03] border border-white/[0.08] p-4 text-sm text-slate-400">
                <p className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  No tenés una organización asociada. Las claves API son por organización — creá una
                  desde{' '}
                  <Link href="/dashboard/org-admin" className="text-emerald-400 hover:underline">
                    Organización
                  </Link>{' '}
                  para emitir claves.
                </p>
              </div>
            ) : !canManage ? (
              <div className="rounded-lg bg-white/[0.03] border border-white/[0.08] p-4 text-sm text-slate-400">
                Solo el owner o un admin de <strong className="text-slate-200">{org.name}</strong>{' '}
                puede gestionar claves API.
              </div>
            ) : (
              <>
                {/* Crear clave */}
                <div className="flex flex-col sm:flex-row gap-2 mb-5">
                  <input
                    type="text"
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleCreate();
                    }}
                    placeholder="Nombre de la clave (ej: ERP producción)"
                    maxLength={120}
                    className="flex-1 px-4 py-2 border border-white/[0.15] bg-[#0F1422] text-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCreate()}
                    disabled={creating || !newKeyName.trim()}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    {creating ? 'Creando…' : 'Crear clave'}
                  </button>
                </div>

                {/* Clave recién creada — se muestra UNA sola vez */}
                {createdKey && rawKey && (
                  <div className="mb-5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-4">
                    <p className="text-sm font-semibold text-emerald-300 mb-2">
                      Clave creada — copiala ahora, no se vuelve a mostrar:
                    </p>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 text-xs font-mono text-emerald-200 bg-[#0B0F19] rounded px-3 py-2 break-all">
                        {rawKey}
                      </code>
                      <button
                        type="button"
                        onClick={() => void handleCopy(rawKey)}
                        className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600/20 border border-emerald-500/30 text-emerald-300 text-xs font-semibold hover:bg-emerald-600/30 transition-colors"
                      >
                        {copied ? (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {copied ? 'Copiada' : 'Copiar'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Lista de claves */}
                {keysError && (
                  <div className="mb-4 flex items-center justify-between gap-3 rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-300">
                    <span className="flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                      {keysError}
                    </span>
                    <button
                      type="button"
                      onClick={() => void loadKeys()}
                      className="inline-flex items-center gap-1 text-xs hover:underline"
                    >
                      <RefreshCw className="h-3 w-3" aria-hidden="true" /> Reintentar
                    </button>
                  </div>
                )}

                {keys === null ? (
                  <p className="text-sm text-slate-500">Cargando claves…</p>
                ) : keys.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    Todavía no emitiste ninguna clave para esta organización.
                  </p>
                ) : (
                  <ul className="divide-y divide-white/[0.06]" aria-label="Claves API emitidas">
                    {keys.map((k) => (
                      <li key={k.id} className="py-3 flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-slate-200 truncate">
                            {k.name ?? 'Sin nombre'}
                          </p>
                          <p className="text-xs text-slate-500">
                            Creada {formatDate(k.createdAt ?? k.created_at)}
                            {' · Último uso '}
                            {formatDate(k.lastUsedAt ?? k.last_used_at)}
                            {typeof k.requestsThisMonth === 'number' &&
                              ` · ${k.requestsThisMonth} req/mes`}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 text-[10px] font-bold uppercase tracking-wide border rounded px-1.5 py-0.5 ${
                            isActive(k)
                              ? 'border-emerald-500/30 text-emerald-400'
                              : 'border-slate-500/30 text-slate-500'
                          }`}
                        >
                          {isActive(k) ? 'Activa' : 'Revocada'}
                        </span>
                        {isActive(k) && (
                          <button
                            type="button"
                            onClick={() => void handleRevoke(k.id)}
                            disabled={revokingId === k.id}
                            className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-500/30 text-red-300 text-xs font-medium hover:bg-red-500/10 disabled:opacity-50 transition-colors"
                            title="Revocar clave"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            {revokingId === k.id ? '…' : 'Revocar'}
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </section>

          {/* Documentación */}
          <section className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-6">
            <div className="flex items-center gap-3 mb-4">
              <BookOpen className="h-5 w-5 text-cyan-400" aria-hidden="true" />
              <h2 className="text-xl font-semibold text-slate-100">Documentación</h2>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Link
                href="/developers"
                className="group rounded-lg border border-white/[0.08] bg-[#0F1422] p-4 hover:border-emerald-500/30 transition-colors"
              >
                <p className="text-sm font-semibold text-white group-hover:text-emerald-300 transition-colors">
                  Carbon API — docs
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Endpoints públicos, autenticación X-API-Key y ejemplos de Scope 1/2/3.
                </p>
              </Link>
              <Link
                href="/factcheck"
                className="group rounded-lg border border-white/[0.08] bg-[#0F1422] p-4 hover:border-emerald-500/30 transition-colors"
              >
                <p className="text-sm font-semibold text-white group-hover:text-emerald-300 transition-colors">
                  FactCheck API
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Verificación de afirmaciones con evidencia y fuentes citadas.
                </p>
              </Link>
            </div>
            <p className="mt-4 text-xs text-slate-500 flex items-start gap-2">
              <AlertTriangle
                className="h-3.5 w-3.5 mt-0.5 shrink-0 text-amber-400"
                aria-hidden="true"
              />
              El token de sesión de inicio de sesión no es una clave API. No lo copies, compartas ni
              uses para integrar otros servicios.
            </p>
          </section>
        </>
      )}
    </div>
  );
}
