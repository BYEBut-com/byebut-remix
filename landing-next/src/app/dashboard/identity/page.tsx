'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  Fingerprint,
  Users,
  KeyRound,
  Share2,
  Globe,
  Copy,
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  Plus,
} from 'lucide-react';
import {
  setupIdentity,
  getIdentity,
  getUserDid,
  createPersona,
  createPresentation,
  attestTemplates,
  attestWeb,
  escrowShares,
  claimEscrow,
  reconstructVaultSeed,
  reclaimStatus,
  createReclaimSession,
  type IdentityState,
  type DidDocument,
  type Persona,
  type AttestationTemplate,
  type AttestationResult,
} from '@/lib/identity/client';

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? <CheckCircle size={12} /> : <Copy size={12} />}
      {copied ? 'copiado' : 'copiar'}
    </button>
  );
}

function Card({
  title,
  icon,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
      <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-200">
        {icon}
        {title}
      </h2>
      {children}
    </section>
  );
}

export default function IdentityDashboardPage() {
  const [identity, setIdentity] = useState<IdentityState | null>(null);
  const [didDoc, setDidDoc] = useState<DidDocument | null>(null);
  const [templates, setTemplates] = useState<AttestationTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Setup
  const [setupMsg, setSetupMsg] = useState<string | null>(null);
  const [recoveryK, setRecoveryK] = useState(2);
  const [recoveryN, setRecoveryN] = useState(3);

  // Persona
  const [alias, setAlias] = useState('');
  const [purpose, setPurpose] = useState('general');

  // Presentation
  const [vcId, setVcId] = useState('');
  const [fields, setFields] = useState('');
  const [domain, setDomain] = useState('');
  const [presentationJson, setPresentationJson] = useState<string | null>(null);

  // Attestation
  const [attestTemplate, setAttestTemplate] = useState('github_public');
  const [attestParam, setAttestParam] = useState('');
  const [attestResult, setAttestResult] = useState<AttestationResult | null>(null);

  // Recovery
  const [escrowDelay, setEscrowDelay] = useState(3600);
  const [escrowMsg, setEscrowMsg] = useState<string | null>(null);
  const [sharesJson, setSharesJson] = useState('');
  const [reconPackage, setReconPackage] = useState('');
  const [reconShares, setReconShares] = useState('');
  const [vaultSeed, setVaultSeed] = useState<string | null>(null);

  // zkTLS (Reclaim)
  const [reclaimCfg, setReclaimCfg] = useState<{ configured: boolean; note?: string } | null>(null);
  const [reclaimProvider, setReclaimProvider] = useState('');
  const [reclaimUrl, setReclaimUrl] = useState<string | null>(null);
  const [reclaimBusy, setReclaimBusy] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [id, did, tpls, rStatus] = await Promise.all([
        getIdentity().catch(() => null),
        getUserDid().catch(() => null),
        attestTemplates().catch(() => []),
        reclaimStatus().catch(() => null),
      ]);
      setIdentity(id);
      setDidDoc(did);
      setTemplates(tpls);
      setReclaimCfg(rStatus);
      setNotFound(!id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error cargando identidad');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleSetup = async () => {
    setError(null);
    setSetupMsg(null);
    try {
      const res = await setupIdentity({ threshold: recoveryK, total: recoveryN });
      const shares = (res as { shares?: unknown[] }).shares;
      setSetupMsg(
        `Identidad creada. DID: ${(res.identity as { did?: string })?.did ?? 'ok'}` +
          (Array.isArray(shares) ? ` — ${shares.length} shares de recovery generadas (guardalas, no se vuelven a mostrar).` : '')
      );
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Setup falló');
    }
  };

  const handleCreatePersona = async () => {
    if (!alias.trim()) return;
    setError(null);
    try {
      await createPersona(alias.trim(), purpose);
      setAlias('');
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo crear la persona');
    }
  };

  const handlePresentation = async () => {
    setError(null);
    setPresentationJson(null);
    try {
      const disclosed = fields
        .split(',')
        .map((f) => f.trim())
        .filter(Boolean);
      const res = await createPresentation(vcId.trim(), disclosed, domain.trim());
      setPresentationJson(JSON.stringify(res, null, 2));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo crear la presentación');
    }
  };

  const handleAttest = async () => {
    setError(null);
    setAttestResult(null);
    try {
      const params: Record<string, string> = {};
      if (attestParam.trim()) {
        const [k, ...rest] = attestParam.split('=');
        if (k && rest.length) params[k.trim()] = rest.join('=').trim();
      }
      const res = await attestWeb(attestTemplate, params);
      setAttestResult(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Atestación falló');
    }
  };

  const handleEscrow = async () => {
    setError(null);
    setEscrowMsg(null);
    try {
      const shares = JSON.parse(sharesJson);
      if (!Array.isArray(shares)) throw new Error('shares debe ser un array JSON');
      const res = (await escrowShares(shares, escrowDelay)) as Record<string, unknown>;
      setEscrowMsg(`Escrow depositado: ${JSON.stringify(res).slice(0, 300)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Escrow falló');
    }
  };

  const handleReconstruct = async () => {
    setError(null);
    setVaultSeed(null);
    try {
      const pkg = JSON.parse(reconPackage);
      const shares = JSON.parse(reconShares);
      if (!Array.isArray(shares)) throw new Error('shares debe ser un array JSON');
      const res = await reconstructVaultSeed(pkg, shares);
      setVaultSeed(res.vault_seed);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Reconstrucción falló');
    }
  };

  const handleReclaim = async () => {
    setError(null);
    setReclaimUrl(null);
    setReclaimBusy(true);
    try {
      const session = await createReclaimSession(reclaimProvider.trim());
      setReclaimUrl(session.request_url);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo iniciar la sesión zkTLS');
    } finally {
      setReclaimBusy(false);
    }
  };

  const handleClaim = async () => {
    setError(null);
    try {
      const res = (await claimEscrow()) as { shares?: unknown };
      setEscrowMsg(`Claim ejecutado: ${JSON.stringify(res).slice(0, 200)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Claim falló (timelock no vencido o sin escrow)');
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-slate-400">
        <RefreshCw className="mr-2 animate-spin" size={18} /> Cargando identidad soberana…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
            <ShieldCheck className="text-emerald-400" size={26} />
            Identidad Soberana
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            DID propio, credenciales verificables, selective disclosure y recovery social.
          </p>
        </div>
        <button
          type="button"
          onClick={refresh}
          className="rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800"
        >
          <RefreshCw size={16} className="inline" /> Actualizar
        </button>
      </header>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">
          <AlertTriangle size={16} /> {error}
        </div>
      )}

      {notFound ? (
        <Card title="Activar identidad soberana" icon={<KeyRound size={16} />}>
          <p className="mb-4 text-sm text-slate-400">
            Todavía no tenés una identidad soberana. Al crearla se genera un DID{' '}
            <code>did:web</code> con clave Ed25519 real y opcionalmente shares de recovery
            Shamir (k-de-n).
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs text-slate-400">
              Threshold (k)
              <input
                type="number"
                min={1}
                max={9}
                value={recoveryK}
                onChange={(e) => setRecoveryK(Number(e.target.value))}
                className="mt-1 block w-20 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-sm text-white"
              />
            </label>
            <label className="text-xs text-slate-400">
              Shares (n)
              <input
                type="number"
                min={recoveryK}
                max={10}
                value={recoveryN}
                onChange={(e) => setRecoveryN(Number(e.target.value))}
                className="mt-1 block w-20 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-sm text-white"
              />
            </label>
            <button
              type="button"
              onClick={handleSetup}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500"
            >
              Crear identidad
            </button>
          </div>
          {setupMsg && (
            <p className="mt-3 rounded bg-emerald-950/40 px-3 py-2 text-xs text-emerald-300">
              {setupMsg}
            </p>
          )}
        </Card>
      ) : (
        <>
          <Card title="Tu DID" icon={<Fingerprint size={16} />}>
            <div className="flex items-center gap-2">
              <code className="rounded bg-slate-800 px-2 py-1 text-xs text-emerald-300">
                {identity?.identity?.did ?? didDoc?.id ?? '—'}
              </code>
              <CopyButton text={identity?.identity?.did ?? didDoc?.id ?? ''} />
            </div>
            {didDoc?.verification_method?.[0]?.public_key_hex && (
              <p className="mt-2 text-xs text-slate-500">
                Clave pública Ed25519:{' '}
                <code>{didDoc.verification_method[0].public_key_hex.slice(0, 32)}…</code>
              </p>
            )}
          </Card>

          <Card title="Sub-identidades (personas)" icon={<Users size={16} />}>
            <div className="mb-3 flex flex-wrap items-end gap-2">
              <input
                value={alias}
                onChange={(e) => setAlias(e.target.value)}
                placeholder="alias (ej: trabajo, gaming)"
                className="rounded border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm text-white"
              />
              <input
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="propósito"
                className="rounded border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm text-white"
              />
              <button
                type="button"
                onClick={handleCreatePersona}
                className="flex items-center gap-1 rounded-lg bg-slate-700 px-3 py-1.5 text-sm text-white hover:bg-slate-600"
              >
                <Plus size={14} /> Crear
              </button>
            </div>
            <ul className="space-y-1">
              {(identity?.personas ?? []).map((p: Persona) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between rounded bg-slate-800/60 px-3 py-2 text-sm"
                >
                  <span className="text-slate-200">{p.alias}</span>
                  <span className="text-xs text-slate-500">{p.purpose}</span>
                </li>
              ))}
              {(identity?.personas ?? []).length === 0 && (
                <li className="text-xs text-slate-500">Sin personas todavía.</li>
              )}
            </ul>
          </Card>

          <Card title="Selective disclosure" icon={<Share2 size={16} />}>
            <p className="mb-3 text-xs text-slate-400">
              Presentá una VC revelando solo los campos necesarios. El verificador recibe un
              holder nullifier anti-sybil sin ver tu identidad completa.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                value={vcId}
                onChange={(e) => setVcId(e.target.value)}
                placeholder="vc_id"
                className="rounded border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm text-white"
              />
              <input
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder="dominio del verificador (ej: app.com)"
                className="rounded border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm text-white"
              />
              <input
                value={fields}
                onChange={(e) => setFields(e.target.value)}
                placeholder="campos a revelar, separados por coma"
                className="rounded border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm text-white sm:col-span-2"
              />
            </div>
            <button
              type="button"
              onClick={handlePresentation}
              className="mt-3 rounded-lg bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-600"
            >
              Generar presentación
            </button>
            {presentationJson && (
              <pre className="mt-3 max-h-64 overflow-auto rounded bg-slate-950 p-3 text-xs text-slate-300">
                {presentationJson}
              </pre>
            )}
          </Card>

          <Card title="Atestaciones web (zkTLS roadmap)" icon={<Globe size={16} />}>
            <p className="mb-3 text-xs text-slate-400">
              Fetch HTTPS real a fuentes públicas → claims extraídos → VC firmada Ed25519.
            </p>
            <div className="flex flex-wrap items-end gap-2">
              <select
                value={attestTemplate}
                onChange={(e) => setAttestTemplate(e.target.value)}
                className="rounded border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm text-white"
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name ?? t.id}
                  </option>
                ))}
                {templates.length === 0 && <option value="github_public">github_public</option>}
              </select>
              <input
                value={attestParam}
                onChange={(e) => setAttestParam(e.target.value)}
                placeholder="param=valor (ej: username=torvalds)"
                className="rounded border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm text-white"
              />
              <button
                type="button"
                onClick={handleAttest}
                className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-medium text-white hover:bg-violet-600"
              >
                Atestar
              </button>
            </div>
            {attestResult && (
              <pre className="mt-3 max-h-64 overflow-auto rounded bg-slate-950 p-3 text-xs text-slate-300">
                {JSON.stringify(attestResult, null, 2)}
              </pre>
            )}
          </Card>

          <Card title="Atestación zkTLS (Reclaim Protocol)" icon={<Globe size={16} />}>
            {reclaimCfg?.configured ? (
              <>
                <p className="mb-3 text-xs text-slate-400">
                  Prueba criptográfica real de que el dato vino de una sesión TLS auténtica
                  (notario Reclaim + TEE). El proof vuelve directo al servidor — nunca pasa
                  por el browser.
                </p>
                <div className="flex flex-wrap items-end gap-2">
                  <input
                    value={reclaimProvider}
                    onChange={(e) => setReclaimProvider(e.target.value)}
                    placeholder="provider_id (UUID de Reclaim)"
                    className="rounded border border-slate-700 bg-slate-800 px-3 py-1.5 font-mono text-sm text-white"
                  />
                  <button
                    type="button"
                    onClick={handleReclaim}
                    disabled={reclaimBusy || !reclaimProvider.trim()}
                    className="rounded-lg bg-cyan-700 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-600 disabled:opacity-50"
                  >
                    {reclaimBusy ? 'Generando…' : 'Iniciar witness zkTLS'}
                  </button>
                </div>
                {reclaimUrl && (
                  <div className="mt-3 rounded bg-cyan-950/40 p-3 text-xs">
                    <p className="mb-2 text-cyan-300">
                      Abrí este link para completar la atestación (firma + witness TLS):
                    </p>
                    <a
                      href={reclaimUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="break-all font-mono text-cyan-200 underline"
                    >
                      {reclaimUrl}
                    </a>
                    <p className="mt-2 text-slate-400">
                      Al terminar, la VC <code>ZkTLSAttestation</code> se emite sola —
                      refrescá para verla en tus credenciales.
                    </p>
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-slate-400">
                zkTLS no configurado en este entorno. Requiere{' '}
                <code>RECLAIM_APP_ID</code> + <code>RECLAIM_APP_SECRET</code> (portal de
                Reclaim Developer) y URLs públicas para el callback
                (<code>RECLAIM_CALLBACK_URL</code>). Mientras tanto, las atestaciones web
                de arriba cubren el caso de uso con prueba de integridad (no zkTLS).
              </p>
            )}
          </Card>

          <Card title="Recovery social" icon={<KeyRound size={16} />}>
            <p className="mb-3 text-xs text-slate-400">
              Shares Shamir (GF 2⁸, k-de-n) + escrow con timelock. El claim libera las
              shares solo después del delay.
            </p>
            <label className="mb-2 block text-xs text-slate-400">
              Shares JSON (array de {`{index, data_hex, commitment}`})
              <textarea
                value={sharesJson}
                onChange={(e) => setSharesJson(e.target.value)}
                rows={3}
                placeholder='[{"index":1,"data_hex":"…","commitment":"…"}]'
                className="mt-1 w-full rounded border border-slate-700 bg-slate-800 px-3 py-1.5 font-mono text-xs text-white"
              />
            </label>
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-xs text-slate-400">
                Delay escrow (seg)
                <input
                  type="number"
                  value={escrowDelay}
                  onChange={(e) => setEscrowDelay(Number(e.target.value))}
                  className="mt-1 block w-28 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-sm text-white"
                />
              </label>
              <button
                type="button"
                onClick={handleEscrow}
                className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-600"
              >
                Depositar escrow
              </button>
              <button
                type="button"
                onClick={handleClaim}
                className="rounded-lg border border-slate-600 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800"
              >
                Reclamar escrow
              </button>
            </div>
            {escrowMsg && <p className="mt-2 text-xs text-slate-400">{escrowMsg}</p>}

            <div className="mt-4 border-t border-slate-800 pt-4">
              <p className="mb-2 text-xs font-medium text-slate-300">
                Reconstruir vault_seed (k shares + recovery package)
              </p>
              <label className="mb-2 block text-xs text-slate-400">
                Recovery package JSON
                <textarea
                  value={reconPackage}
                  onChange={(e) => setReconPackage(e.target.value)}
                  rows={2}
                  placeholder='{"shares":[…],"threshold":2,"total":3,"secret_hash":"…"}'
                  className="mt-1 w-full rounded border border-slate-700 bg-slate-800 px-3 py-1.5 font-mono text-xs text-white"
                />
              </label>
              <label className="mb-2 block text-xs text-slate-400">
                Shares JSON (k elementos)
                <textarea
                  value={reconShares}
                  onChange={(e) => setReconShares(e.target.value)}
                  rows={2}
                  placeholder='[{"index":1,"data_hex":"…","commitment":"…"}]'
                  className="mt-1 w-full rounded border border-slate-700 bg-slate-800 px-3 py-1.5 font-mono text-xs text-white"
                />
              </label>
              <button
                type="button"
                onClick={handleReconstruct}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-600"
              >
                Reconstruir
              </button>
              {vaultSeed && (
                <p className="mt-2 rounded bg-emerald-950/40 px-3 py-2 font-mono text-xs text-emerald-300">
                  vault_seed: {vaultSeed}
                </p>
              )}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
