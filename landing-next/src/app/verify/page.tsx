'use client';

import React, { useState } from 'react';
import { ShieldCheck, CheckCircle, XCircle, FileSearch } from 'lucide-react';
import {
  verifyCredentialPublic,
  verifyPresentationPublic,
} from '@/lib/identity/client';

type Mode = 'vc' | 'presentation';

export default function VerifyPage() {
  const [mode, setMode] = useState<Mode>('vc');
  const [jsonInput, setJsonInput] = useState('');
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [valid, setValid] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleVerify = async () => {
    setError(null);
    setResult(null);
    setValid(null);
    setLoading(true);
    try {
      const parsed = JSON.parse(jsonInput);
      if (mode === 'vc') {
        const res = await verifyCredentialPublic(parsed);
        setResult(res as Record<string, unknown>);
        setValid(res.is_valid === true);
      } else {
        const res = await verifyPresentationPublic(parsed);
        setResult(res as Record<string, unknown>);
        setValid(res.is_valid === true);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'JSON inválido o verificación fallida');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <div className="mb-8 text-center">
        <FileSearch className="mx-auto mb-3 text-sky-400" size={40} />
        <h1 className="text-3xl font-bold text-white">Verificador público</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Pegá una Verifiable Credential o una presentation (selective disclosure) en JSON.
          La verificación es criptográfica real (Ed25519/JWS) — no requiere cuenta.
        </p>
      </div>

      <div className="mb-4 flex gap-2">
        {(['vc', 'presentation'] as Mode[]).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m);
              setResult(null);
              setValid(null);
              setError(null);
            }}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${
              mode === m
                ? 'bg-sky-700 text-white'
                : 'border border-zinc-700 text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            {m === 'vc' ? 'Verifiable Credential' : 'Presentation'}
          </button>
        ))}
      </div>

      <textarea
        value={jsonInput}
        onChange={(e) => setJsonInput(e.target.value)}
        rows={14}
        placeholder={
          mode === 'vc'
            ? '{ "@context": [...], "id": "...", "proof": { "jws": "..." } }'
            : '{ "presentation": { ... } } o la presentation directa'
        }
        className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-4 font-mono text-xs text-zinc-200 placeholder:text-zinc-600"
      />

      <button
        type="button"
        onClick={handleVerify}
        disabled={loading || !jsonInput.trim()}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
      >
        {loading ? (
          'Verificando…'
        ) : (
          <>
            <ShieldCheck size={18} /> Verificar
          </>
        )}
      </button>

      {error && (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">
          <XCircle size={16} /> {error}
        </div>
      )}

      {result && (
        <div
          className={`mt-4 rounded-xl border p-5 ${
            valid
              ? 'border-emerald-800 bg-emerald-950/40'
              : 'border-red-900/60 bg-red-950/40'
          }`}
        >
          <div className="mb-2 flex items-center gap-2 text-lg font-semibold">
            {valid ? (
              <>
                <CheckCircle className="text-emerald-400" size={22} />
                <span className="text-emerald-300">Válido</span>
              </>
            ) : (
              <>
                <XCircle className="text-red-400" size={22} />
                <span className="text-red-300">Inválido</span>
              </>
            )}
          </div>
          <pre className="max-h-96 overflow-auto rounded bg-zinc-950/60 p-3 text-xs text-zinc-300">
            {JSON.stringify(result, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
