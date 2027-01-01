'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { buildApiUrl } from '@/lib/api';
import { readLatestBedsAttestation, type BedsAttestation } from './verificationData';

type JsonRecord = Record<string, unknown>;

type VerificationState =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'error'; message: string }
  | { status: 'loaded'; attestation: BedsAttestation };

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readSnapshotValue(payload: JsonRecord, key: string): string {
  const value = payload[key];
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return 'No disponible';
}

export default function BedsVerificationPage() {
  const { ref } = useParams<{ ref: string }>();
  const [state, setState] = useState<VerificationState>({ status: 'loading' });

  useEffect(() => {
    let active = true;

    async function loadAttestation() {
      try {
        const response = await fetch(
          buildApiUrl(`/api/v1/smart-tv/beds/badge/${encodeURIComponent(ref)}`),
          { cache: 'no-store' }
        );

        if (response.status === 404) {
          if (active) setState({ status: 'missing' });
          return;
        }

        if (!response.ok) {
          if (active) {
            setState({
              status: 'error',
              message: `No se pudo consultar el registro (HTTP ${response.status}).`,
            });
          }
          return;
        }

        const attestation = readLatestBedsAttestation(await response.json());
        if (!attestation) {
          if (active) {
            setState({
              status: 'error',
              message: 'El servicio devolvió una respuesta de verificación inválida.',
            });
          }
          return;
        }

        if (active) setState({ status: 'loaded', attestation });
      } catch (error) {
        if (active) {
          setState({
            status: 'error',
            message: 'No se pudo establecer conexión con el servicio de consulta.',
          });
        }
      }
    }

    void loadAttestation();
    return () => {
      active = false;
    };
  }, [ref]);

  return (
    <main className="min-h-screen bg-[#09090b] text-white">
      <Header />
      <section className="mx-auto max-w-4xl px-5 py-20">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
          Registro de atestación BEDS
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Consulta de snapshot</h1>
        <p className="mt-4 max-w-3xl text-sm leading-relaxed text-zinc-400">
          Esta página consulta el registro público del snapshot. El hash permite identificar los
          datos registrados; no demuestra que las mediciones de origen sean correctas ni equivale a
          una certificación o auditoría independiente.
        </p>

        <div className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-6">
          {state.status === 'loading' && (
            <p role="status" className="text-sm text-zinc-300">
              Consultando el registro…
            </p>
          )}
          {state.status === 'missing' && (
            <p role="status" className="text-sm text-amber-300">
              No hay una atestación registrada para esta referencia.
            </p>
          )}
          {state.status === 'error' && (
            <p role="alert" className="text-sm text-rose-300">
              {state.message}
            </p>
          )}
          {state.status === 'loaded' && (
            <>
              <p className="text-xs uppercase tracking-wider text-emerald-300">
                Snapshot encontrado ·{' '}
                {readSnapshotValue(state.attestation.payload, 'program_status')}
              </p>
              <dl className="mt-5 grid gap-4 sm:grid-cols-2">
                {[
                  [
                    'Estado de medición',
                    readRecordString(state.attestation.payload.methodology, 'status'),
                  ],
                  ['Sesiones', readSnapshotValue(state.attestation.payload, 'sessions')],
                  [
                    'Dispositivos',
                    readSnapshotValue(state.attestation.payload, 'devices_reporting'),
                  ],
                  ['Finalidad declarada', state.attestation.finality],
                  [
                    'Fecha registrada',
                    new Date(state.attestation.createdAt * 1000).toLocaleString('es-UY'),
                  ],
                  ['Hash', state.attestation.hash],
                ].map(([label, value]) => (
                  <div key={label} className="min-w-0 rounded-lg border border-white/10 p-4">
                    <dt className="text-xs uppercase tracking-wider text-zinc-500">{label}</dt>
                    <dd className="mt-2 break-all text-sm text-zinc-200">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-5 text-xs leading-relaxed text-zinc-500">
                El registro declara una auto-atestación. Los valores estimados o reportados no se
                validan de forma independiente desde esta página.
              </p>
            </>
          )}
        </div>

        <Link
          href="/beds/badge"
          className="mt-6 inline-flex text-sm font-semibold text-cyan-300 underline underline-offset-4"
        >
          Volver a información del badge
        </Link>
      </section>
      <FooterPremium />
    </main>
  );
}

function readRecordString(value: unknown, key: string): string {
  if (!isRecord(value)) return 'No disponible';
  const field = value[key];
  return typeof field === 'string' || typeof field === 'number' ? String(field) : 'No disponible';
}
