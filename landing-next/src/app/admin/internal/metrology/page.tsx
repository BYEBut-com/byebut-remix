'use client';

import { useCallback, useEffect, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';

/**
 * Metrología — capa de certificación digital de calibración (interno).
 * Instrumentos → eventos de calibración → certificados anclados → verify.
 * Proxy: /api/v1/metrology/* → rust-prediction-sidecar :8087.
 */

type Instrument = {
  id: string;
  ref: string;
  kind?: string;
  description?: string;
  instrument_class?: string;
  serial?: string;
  unit?: string;
  status?: string;
};

type CertRow = {
  id: string;
  certificate_id: string;
  instrument_id: string;
  canonical_hash: string;
  status: string;
  valid_until?: string;
  anchored: boolean;
  created_at: string;
};

type Issuer = {
  id: string;
  did: string;
  legal_name: string;
  jurisdiction: string;
  kind: string;
  status: string;
};

type IssuerDetail = Issuer & {
  accreditations: {
    id: string;
    body: string;
    standard: string;
    status: string;
    valid_to?: string;
    cert_number?: string;
  }[];
  scopes: { cert_kind: string; domain_pack: string; subscope?: string; status: string }[];
  events: { id: number; at: string; type: string }[];
};

async function api(path: string, init?: RequestInit) {
  const res = await authenticatedFetch(`/api/v1/metrology/${path.replace(/^\//, '')}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.message || body.error || `HTTP ${res.status}`);
  return body;
}

export default function MetrologyPage() {
  const [instruments, setInstruments] = useState<Instrument[]>([]);
  const [certs, setCerts] = useState<CertRow[]>([]);
  const [health, setHealth] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Formularios
  const [instForm, setInstForm] = useState({
    ref: '',
    kind: 'instrument',
    description: '',
    instrument_class: '',
    serial: '',
    unit: '',
    resolution: '',
  });
  const [eventFor, setEventFor] = useState<string | null>(null);
  const [eventJson, setEventJson] = useState(
    JSON.stringify(
      {
        procedure_ref: 'OIML R-76 / EURAMET cg-18',
        decision_rule: 'ilac_g8_simple_acceptance',
        points: [
          {
            nominal: 100,
            reference_value: 100.003,
            u_ref: 0.01,
            measured_value: 100.012,
            u_inst: 0.008,
          },
        ],
      },
      null,
      2
    )
  );
  const [certForm, setCertForm] = useState({
    instrument_id: '',
    event_id: '',
    valid_until: '',
    issuer_did: '',
  });
  const [verifyHash, setVerifyHash] = useState('');
  const [verifyResult, setVerifyResult] = useState<Record<string, unknown> | null>(null);
  const [lastEvent, setLastEvent] = useState<Record<string, unknown> | null>(null);

  // Issuer Registry
  const [issuers, setIssuers] = useState<Issuer[]>([]);
  const [issuerForm, setIssuerForm] = useState({
    did: '',
    legal_name: '',
    jurisdiction: '',
    kind: 'lab',
  });
  const [issuerDetail, setIssuerDetail] = useState<IssuerDetail | null>(null);
  const [scopeForm, setScopeForm] = useState({
    cert_kind: 'calibration_certificate',
    domain_pack: '',
    subscope: '',
  });
  const [accredForm, setAccredForm] = useState({
    body: '',
    standard: 'ISO/IEC 17025',
    cert_number: '',
    valid_to: '',
  });

  const refresh = useCallback(async () => {
    try {
      const [h, inst, cer, iss] = await Promise.all([
        api('/health'),
        api('/instruments?limit=100'),
        api('/certificates?limit=100'),
        api('/issuers?limit=100'),
      ]);
      setHealth(h);
      setInstruments(inst.instruments ?? []);
      setCerts(cer.certificates ?? []);
      setIssuers(iss.issuers ?? []);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error cargando metrología');
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    } finally {
      setBusy(false);
    }
  };

  const createInstrument = () =>
    run(async () => {
      const body: Record<string, unknown> = {
        ref: instForm.ref,
        kind: instForm.kind || 'instrument',
        description: instForm.description || undefined,
        instrument_class: instForm.instrument_class || undefined,
        serial: instForm.serial || undefined,
        unit: instForm.unit || undefined,
      };
      if (instForm.resolution) body.resolution = Number(instForm.resolution);
      await api('/instruments', { method: 'POST', body: JSON.stringify(body) });
      setInstForm({ ...instForm, ref: '', description: '', serial: '' });
    });

  const submitEvent = (instrumentId: string) =>
    run(async () => {
      const parsed = JSON.parse(eventJson) as Record<string, unknown>;
      const res = await api(`/instruments/${instrumentId}/events`, {
        method: 'POST',
        body: JSON.stringify(parsed),
      });
      setLastEvent(res);
      setEventFor(null);
      // Sugerir el evento recién creado para emitir certificado
      if (res.event_id) {
        setCertForm((f) => ({
          ...f,
          instrument_id: instrumentId,
          event_id: res.event_id as string,
        }));
      }
    });

  const issueCertificate = () =>
    run(async () => {
      const body: Record<string, unknown> = {
        instrument_id: certForm.instrument_id,
        event_id: certForm.event_id,
      };
      if (certForm.valid_until) body.valid_until = certForm.valid_until;
      if (certForm.issuer_did) {
        const iss = issuers.find((i) => i.did === certForm.issuer_did);
        body.issuer = { did: certForm.issuer_did, legal_name: iss?.legal_name };
      }
      await api('/certificates', { method: 'POST', body: JSON.stringify(body) });
      setCertForm({ instrument_id: '', event_id: '', valid_until: '', issuer_did: '' });
    });

  const doVerify = () =>
    run(async () => {
      const res = await api(`/verify/${encodeURIComponent(verifyHash.trim())}`);
      setVerifyResult(res);
    });

  const revoke = (id: string) =>
    run(async () => {
      const reason = window.prompt('Motivo de la revocación:');
      if (reason === null) return;
      await api(`/certificates/${id}/revoke`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason || undefined, status: 'revoked' }),
      });
    });

  const downloadVc = (id: string) =>
    run(async () => {
      const res = await api(`certificates/${encodeURIComponent(id)}/vc`);
      const vc = res?.verifiable_credential ?? res;
      const blob = new Blob([JSON.stringify(vc, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `calibration-vc-${id}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    });

  // ---- Issuer Registry ----
  const createIssuer = () =>
    run(async () => {
      await api('/issuers', {
        method: 'POST',
        body: JSON.stringify({
          did: issuerForm.did,
          legal_name: issuerForm.legal_name,
          jurisdiction: issuerForm.jurisdiction || 'UY',
          kind: issuerForm.kind,
        }),
      });
      setIssuerForm({ did: '', legal_name: '', jurisdiction: '', kind: 'lab' });
    });

  const loadIssuerDetail = (id: string) =>
    run(async () => {
      const res = await api(`/issuers/${id}`);
      setIssuerDetail((d) => (d?.id === id ? null : res));
    });

  const setIssuerStatus = (id: string, status: string) =>
    run(async () => {
      const reason = window.prompt(`Motivo del cambio a ${status}:`);
      if (reason === null) return;
      await api(`/issuers/${id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status, reason: reason || undefined }),
      });
      if (issuerDetail?.id === id) await loadIssuerDetail(id);
    });

  const grantScope = (id: string) =>
    run(async () => {
      await api(`/issuers/${id}/scopes`, {
        method: 'POST',
        body: JSON.stringify({
          cert_kind: scopeForm.cert_kind,
          domain_pack: scopeForm.domain_pack || '*',
          subscope: scopeForm.subscope || undefined,
        }),
      });
      setScopeForm({ ...scopeForm, subscope: '' });
      if (issuerDetail?.id === id) await loadIssuerDetail(id);
    });

  const addAccreditation = (id: string) =>
    run(async () => {
      await api(`/issuers/${id}/accreditations`, {
        method: 'POST',
        body: JSON.stringify({
          body: accredForm.body,
          standard: accredForm.standard,
          cert_number: accredForm.cert_number || undefined,
          valid_to: accredForm.valid_to || undefined,
          scope: { domain_packs: ['*'] },
        }),
      });
      setAccredForm({ body: '', standard: 'ISO/IEC 17025', cert_number: '', valid_to: '' });
      if (issuerDetail?.id === id) await loadIssuerDetail(id);
    });

  const setAccredStatus = (issuerId: string, accId: string, status: string) =>
    run(async () => {
      await api(`/issuers/${issuerId}/accreditations/${accId}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      await loadIssuerDetail(issuerId);
    });

  return (
    <main className="min-h-screen bg-slate-950 p-6 text-slate-100">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Metrología</h1>
          <p className="mt-1 text-sm text-slate-400">
            Capa de certificación digital de calibración — instrumentos, conformidad, certificados
            anclados y verificación. Herramienta interna.
          </p>
        </div>
        <span
          className={`rounded px-2 py-1 text-xs ${
            health?.store ? 'bg-emerald-900/50 text-emerald-300' : 'bg-red-900/50 text-red-300'
          }`}
        >
          store: {health?.store ? 'ok' : 'down'}
        </span>
      </div>

      {error && <p className="mt-3 text-sm text-red-300">{error}</p>}

      {/* Instrumentos */}
      <section className="mt-6">
        <h2 className="text-sm font-medium text-slate-300">Instrumentos</h2>
        <div className="mt-2 flex flex-wrap items-end gap-2 rounded border border-slate-800 bg-slate-900/50 p-3">
          <input
            value={instForm.ref}
            onChange={(e) => setInstForm({ ...instForm, ref: e.target.value })}
            placeholder="Ref (ej: BAL-001)"
            className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm"
          />
          <input
            value={instForm.description}
            onChange={(e) => setInstForm({ ...instForm, description: e.target.value })}
            placeholder="Descripción"
            className="w-56 rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm"
          />
          <input
            value={instForm.instrument_class}
            onChange={(e) => setInstForm({ ...instForm, instrument_class: e.target.value })}
            placeholder="Clase (balance, pressure…)"
            className="w-44 rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm"
          />
          <input
            value={instForm.serial}
            onChange={(e) => setInstForm({ ...instForm, serial: e.target.value })}
            placeholder="N° serie"
            className="w-36 rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm"
          />
          <input
            value={instForm.unit}
            onChange={(e) => setInstForm({ ...instForm, unit: e.target.value })}
            placeholder="Unidad (g, bar…)"
            className="w-28 rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm"
          />
          <input
            value={instForm.resolution}
            onChange={(e) => setInstForm({ ...instForm, resolution: e.target.value })}
            placeholder="Resolución"
            className="w-28 rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm"
          />
          <button
            type="button"
            disabled={busy || !instForm.ref}
            onClick={() => void createInstrument()}
            className="rounded bg-emerald-600 px-3 py-1.5 text-sm disabled:opacity-40"
          >
            Registrar
          </button>
        </div>
        <ul className="mt-3 space-y-1">
          {instruments.map((i) => (
            <li
              key={i.id}
              className="flex items-center justify-between rounded border border-slate-800 bg-slate-900/40 px-3 py-2 text-sm"
            >
              <span>
                <span className="font-mono text-emerald-300">{i.ref}</span>{' '}
                <span className="text-slate-400">
                  {i.description ?? ''} {i.instrument_class ? `· ${i.instrument_class}` : ''}
                  {i.serial ? ` · S/N ${i.serial}` : ''}
                </span>
              </span>
              <span className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEventFor(eventFor === i.id ? null : i.id)}
                  className="rounded border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800"
                >
                  Calibrar
                </button>
                <button
                  type="button"
                  onClick={() => setCertForm((f) => ({ ...f, instrument_id: i.id, event_id: '' }))}
                  className="rounded border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800"
                >
                  Certificar
                </button>
              </span>
            </li>
          ))}
          {instruments.length === 0 && (
            <li className="text-sm text-slate-500">Sin instrumentos registrados.</li>
          )}
        </ul>

        {eventFor && (
          <div className="mt-3 rounded border border-slate-800 bg-slate-900/60 p-3">
            <p className="mb-2 text-xs text-slate-400">
              Evento de calibración — JSON con points[] (reference_value = patrón, measured_value =
              instrumento, u_ref/u_inst = incertidumbres expandidas k=2, tolerance = MPE si aplica).
              decision_rule: ilac_g8_simple_acceptance | oiml_r76_guard_band | simple_tolerance.
            </p>
            <textarea
              value={eventJson}
              onChange={(e) => setEventJson(e.target.value)}
              rows={12}
              className="w-full rounded border border-slate-700 bg-slate-950 p-2 font-mono text-xs"
            />
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void submitEvent(eventFor)}
                className="rounded bg-emerald-600 px-3 py-1.5 text-sm disabled:opacity-40"
              >
                Evaluar y registrar
              </button>
              <button
                type="button"
                onClick={() => setEventFor(null)}
                className="rounded border border-slate-700 px-3 py-1.5 text-sm"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {lastEvent && (
          <pre className="mt-3 max-h-64 overflow-auto rounded border border-slate-800 bg-slate-950 p-3 text-xs">
            {JSON.stringify(lastEvent, null, 2)}
          </pre>
        )}
      </section>

      {/* Certificados */}
      <section className="mt-8">
        <h2 className="text-sm font-medium text-slate-300">Certificados</h2>
        <div className="mt-2 flex flex-wrap items-end gap-2 rounded border border-slate-800 bg-slate-900/50 p-3">
          <select
            value={certForm.instrument_id}
            onChange={(e) => setCertForm({ ...certForm, instrument_id: e.target.value })}
            className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm"
          >
            <option value="">Instrumento…</option>
            {instruments.map((i) => (
              <option key={i.id} value={i.id}>
                {i.ref}
              </option>
            ))}
          </select>
          <input
            value={certForm.event_id}
            onChange={(e) => setCertForm({ ...certForm, event_id: e.target.value })}
            placeholder="event_id (evt_…)"
            className="w-64 rounded border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono text-sm"
          />
          <input
            value={certForm.valid_until}
            onChange={(e) => setCertForm({ ...certForm, valid_until: e.target.value })}
            placeholder="Válido hasta (YYYY-MM-DD, default +1a)"
            className="w-56 rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm"
          />
          <select
            value={certForm.issuer_did}
            onChange={(e) => setCertForm({ ...certForm, issuer_did: e.target.value })}
            className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm"
            title="Emisor (vacío = ByeBut trusted service)"
          >
            <option value="">Emisor: ByeBut</option>
            {issuers
              .filter((i) => i.status === 'active')
              .map((i) => (
                <option key={i.id} value={i.did}>
                  {i.legal_name} ({i.jurisdiction})
                </option>
              ))}
          </select>
          <button
            type="button"
            disabled={busy || !certForm.instrument_id || !certForm.event_id}
            onClick={() => void issueCertificate()}
            className="rounded bg-emerald-600 px-3 py-1.5 text-sm disabled:opacity-40"
          >
            Emitir certificado
          </button>
        </div>
        <ul className="mt-3 space-y-1">
          {certs.map((c) => (
            <li
              key={c.id}
              className="flex items-center justify-between rounded border border-slate-800 bg-slate-900/40 px-3 py-2 text-sm"
            >
              <span className="font-mono text-xs">
                <span className="text-emerald-300">{c.certificate_id}</span>{' '}
                <span className="text-slate-500">{c.canonical_hash.slice(0, 16)}…</span>{' '}
                <span
                  className={
                    c.status === 'issued'
                      ? 'text-sky-300'
                      : c.status === 'revoked'
                        ? 'text-red-300'
                        : 'text-amber-300'
                  }
                >
                  {c.status}
                </span>{' '}
                {c.anchored ? (
                  <span className="text-emerald-400">⚓</span>
                ) : (
                  <span className="text-slate-600">sin anclar</span>
                )}{' '}
                <span className="text-slate-500">vto {c.valid_until ?? '—'}</span>{' '}
                <a
                  href={`/verify/${encodeURIComponent(c.canonical_hash)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sky-400 hover:text-sky-300"
                  title="Página pública de verificación"
                >
                  verify↗
                </a>
              </span>
              <span className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void downloadVc(c.id)}
                  className="rounded border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40"
                  title="Descargar Verifiable Credential (W3C, firma Ed25519)"
                >
                  VC
                </button>
                {c.status === 'issued' && (
                  <button
                    type="button"
                    onClick={() => void revoke(c.id)}
                    className="rounded border border-red-900 px-2 py-1 text-xs text-red-300 hover:bg-red-950"
                  >
                    Revocar
                  </button>
                )}
              </span>
            </li>
          ))}
          {certs.length === 0 && (
            <li className="text-sm text-slate-500">Sin certificados emitidos.</li>
          )}
        </ul>
      </section>

      {/* Issuer Registry */}
      <section className="mt-8">
        <h2 className="text-sm font-medium text-slate-300">Issuer Registry</h2>
        <p className="mt-1 text-xs text-slate-500">
          Quién puede emitir qué: DID + status + scopes + acreditaciones. El verify devuelve un
          trust tier (0–3) según acreditación vigente y cobertura de scope.
        </p>
        <div className="mt-2 flex flex-wrap items-end gap-2 rounded border border-slate-800 bg-slate-900/50 p-3">
          <input
            value={issuerForm.did}
            onChange={(e) => setIssuerForm({ ...issuerForm, did: e.target.value })}
            placeholder="did:web:lab.com.uy"
            className="w-64 rounded border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono text-sm"
          />
          <input
            value={issuerForm.legal_name}
            onChange={(e) => setIssuerForm({ ...issuerForm, legal_name: e.target.value })}
            placeholder="Razón social"
            className="w-56 rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm"
          />
          <input
            value={issuerForm.jurisdiction}
            onChange={(e) => setIssuerForm({ ...issuerForm, jurisdiction: e.target.value })}
            placeholder="Jurisdicción (UY, BR, EU…)"
            className="w-44 rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm"
          />
          <select
            value={issuerForm.kind}
            onChange={(e) => setIssuerForm({ ...issuerForm, kind: e.target.value })}
            className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm"
          >
            <option value="lab">lab</option>
            <option value="org">org</option>
            <option value="person">person</option>
            <option value="authority">authority</option>
          </select>
          <button
            type="button"
            disabled={busy || !issuerForm.did || !issuerForm.legal_name}
            onClick={() => void createIssuer()}
            className="rounded bg-emerald-600 px-3 py-1.5 text-sm disabled:opacity-40"
          >
            Registrar issuer
          </button>
        </div>
        <ul className="mt-3 space-y-1">
          {issuers.map((i) => (
            <li
              key={i.id}
              className="flex items-center justify-between rounded border border-slate-800 bg-slate-900/40 px-3 py-2 text-sm"
            >
              <button
                type="button"
                onClick={() => void loadIssuerDetail(i.id)}
                className="text-left"
              >
                <span className="font-mono text-emerald-300">{i.did}</span>{' '}
                <span className="text-slate-400">
                  {i.legal_name} · {i.jurisdiction} · {i.kind}
                </span>{' '}
                <span
                  className={
                    i.status === 'active'
                      ? 'text-sky-300'
                      : i.status === 'suspended'
                        ? 'text-amber-300'
                        : 'text-red-300'
                  }
                >
                  {i.status}
                </span>
              </button>
              <span className="flex gap-2">
                {i.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => void setIssuerStatus(i.id, 'suspended')}
                    className="rounded border border-amber-900 px-2 py-1 text-xs text-amber-300 hover:bg-amber-950"
                  >
                    Suspender
                  </button>
                )}
                {i.status !== 'active' && i.status !== 'revoked' && (
                  <button
                    type="button"
                    onClick={() => void setIssuerStatus(i.id, 'active')}
                    className="rounded border border-emerald-900 px-2 py-1 text-xs text-emerald-300 hover:bg-emerald-950"
                  >
                    Activar
                  </button>
                )}
              </span>
            </li>
          ))}
          {issuers.length === 0 && (
            <li className="text-sm text-slate-500">Sin issuers registrados.</li>
          )}
        </ul>

        {issuerDetail && (
          <div className="mt-3 rounded border border-slate-700 bg-slate-900/60 p-3">
            <div className="flex items-center justify-between">
              <p className="font-mono text-sm text-emerald-300">{issuerDetail.did}</p>
              <button
                type="button"
                onClick={() => setIssuerDetail(null)}
                className="text-xs text-slate-500 hover:text-slate-300"
              >
                cerrar
              </button>
            </div>

            <p className="mt-2 text-xs font-medium text-slate-400">Scopes</p>
            <ul className="mt-1 space-y-1 text-xs">
              {issuerDetail.scopes.map((s, idx) => (
                <li key={idx} className="font-mono text-slate-300">
                  {s.cert_kind} · {s.domain_pack}
                  {s.subscope ? ` · ${s.subscope}` : ''}
                </li>
              ))}
              {issuerDetail.scopes.length === 0 && (
                <li className="text-slate-500">Sin scopes — no puede emitir.</li>
              )}
            </ul>
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <input
                value={scopeForm.cert_kind}
                onChange={(e) => setScopeForm({ ...scopeForm, cert_kind: e.target.value })}
                placeholder="cert_kind"
                className="w-56 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-xs"
              />
              <input
                value={scopeForm.domain_pack}
                onChange={(e) => setScopeForm({ ...scopeForm, domain_pack: e.target.value })}
                placeholder="domain_pack (* = todos)"
                className="w-48 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-xs"
              />
              <input
                value={scopeForm.subscope}
                onChange={(e) => setScopeForm({ ...scopeForm, subscope: e.target.value })}
                placeholder="subscope (opcional)"
                className="w-40 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-xs"
              />
              <button
                type="button"
                disabled={busy || !scopeForm.cert_kind}
                onClick={() => void grantScope(issuerDetail.id)}
                className="rounded bg-sky-700 px-2 py-1 text-xs disabled:opacity-40"
              >
                Otorgar scope
              </button>
            </div>

            <p className="mt-3 text-xs font-medium text-slate-400">Acreditaciones</p>
            <ul className="mt-1 space-y-1 text-xs">
              {issuerDetail.accreditations.map((a) => (
                <li key={a.id} className="flex items-center justify-between">
                  <span className="font-mono text-slate-300">
                    {a.body} · {a.standard}
                    {a.cert_number ? ` · ${a.cert_number}` : ''}{' '}
                    <span
                      className={
                        a.status === 'verified'
                          ? 'text-emerald-300'
                          : a.status === 'pending'
                            ? 'text-amber-300'
                            : 'text-red-300'
                      }
                    >
                      {a.status}
                    </span>{' '}
                    <span className="text-slate-500">vto {a.valid_to ?? '—'}</span>
                  </span>
                  {a.status === 'pending' && (
                    <span className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => void setAccredStatus(issuerDetail.id, a.id, 'verified')}
                        className="rounded border border-emerald-900 px-2 py-0.5 text-emerald-300 hover:bg-emerald-950"
                      >
                        verificar
                      </button>
                      <button
                        type="button"
                        onClick={() => void setAccredStatus(issuerDetail.id, a.id, 'revoked')}
                        className="rounded border border-red-900 px-2 py-0.5 text-red-300 hover:bg-red-950"
                      >
                        revocar
                      </button>
                    </span>
                  )}
                </li>
              ))}
              {issuerDetail.accreditations.length === 0 && (
                <li className="text-slate-500">Sin acreditaciones — tier máximo 1.</li>
              )}
            </ul>
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <input
                value={accredForm.body}
                onChange={(e) => setAccredForm({ ...accredForm, body: e.target.value })}
                placeholder="Organismo (OUA, UKAS, DAkkS…)"
                className="w-52 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs"
              />
              <input
                value={accredForm.standard}
                onChange={(e) => setAccredForm({ ...accredForm, standard: e.target.value })}
                placeholder="Estándar"
                className="w-44 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs"
              />
              <input
                value={accredForm.cert_number}
                onChange={(e) => setAccredForm({ ...accredForm, cert_number: e.target.value })}
                placeholder="N° certificado"
                className="w-40 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs"
              />
              <input
                value={accredForm.valid_to}
                onChange={(e) => setAccredForm({ ...accredForm, valid_to: e.target.value })}
                placeholder="Vence (YYYY-MM-DD)"
                className="w-40 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs"
              />
              <button
                type="button"
                disabled={busy || !accredForm.body}
                onClick={() => void addAccreditation(issuerDetail.id)}
                className="rounded bg-sky-700 px-2 py-1 text-xs disabled:opacity-40"
              >
                Agregar acreditación
              </button>
            </div>
            <p className="mt-3 text-[11px] text-slate-500">
              {issuerDetail.events.length} eventos de auditoría registrados (registered,
              scope_granted, accreditation_status, status_changed…).
            </p>
          </div>
        )}
      </section>

      {/* Verificación */}
      <section className="mt-8">
        <h2 className="text-sm font-medium text-slate-300">Verificar certificado</h2>
        <div className="mt-2 flex gap-2">
          <input
            value={verifyHash}
            onChange={(e) => setVerifyHash(e.target.value)}
            placeholder="sha256 del certificado (o certificate_id)"
            className="w-full max-w-xl rounded border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm"
          />
          <button
            type="button"
            disabled={busy || !verifyHash.trim()}
            onClick={() => void doVerify()}
            className="rounded bg-emerald-600 px-4 py-2 text-sm disabled:opacity-40"
          >
            Verificar
          </button>
        </div>
        {verifyResult && (
          <pre className="mt-3 max-h-96 overflow-auto rounded border border-slate-800 bg-slate-950 p-3 text-xs">
            {JSON.stringify(verifyResult, null, 2)}
          </pre>
        )}
      </section>
    </main>
  );
}
