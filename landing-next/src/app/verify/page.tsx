'use client';

import React, { useState } from 'react';
import { ShieldCheck, CheckCircle, XCircle, FileSearch } from 'lucide-react';
import { verifyCredentialPublic, verifyPresentationPublic } from '@/lib/identity/client';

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
    <div className="mx-auto max-w-3xl px-6 py-16 bg-[#F6F3EC] min-h-screen">
      <div className="mb-8 text-center">
        <FileSearch className="mx-auto mb-3 text-[#E8451E]" size={40} />
        <h1 className="text-3xl font-bold text-[#141210]">Verificador público</h1>
        <p className="mt-2 text-sm text-[#5C564D]">
          Pegá una Verifiable Credential o una presentation (selective disclosure) en JSON. La
          verificación es criptográfica real (Ed25519/JWS) — no requiere cuenta.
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
                ? 'bg-[#E8451E] text-[#FAF8F4]'
                : 'border border-[#DDD6C8] text-[#2B2723] hover:bg-[#FAF8F4]'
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
        className="w-full rounded-xl border border-zinc-700 bg-[#FAF8F4] p-4 font-mono text-xs text-[#2B2723] placeholder:text-zinc-600"
      />

      <button
        type="button"
        onClick={handleVerify}
        disabled={loading || !jsonInput.trim()}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#E8451E] px-6 py-3 font-semibold text-[#FAF8F4] hover:bg-[#CF3A17] disabled:opacity-50"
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
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
          <XCircle size={16} /> {error}
        </div>
      )}

      {result && (
        <div
          className={`mt-4 rounded-xl border p-5 ${
            valid ? 'border-emerald-300 bg-emerald-50' : 'border-red-300 bg-red-50'
          }`}
        >
          <div className="mb-2 flex items-center gap-2 text-lg font-semibold">
            {valid ? (
              <>
                <CheckCircle className="text-[#E8451E]" size={22} />
                <span className="text-emerald-700">Válido</span>
              </>
            ) : (
              <>
                <XCircle className="text-red-600" size={22} />
                <span className="text-red-700">Inválido</span>
              </>
            )}
          </div>
          <pre className="max-h-96 overflow-auto rounded bg-[#F6F3EC]/60 p-3 text-xs text-[#2B2723]">
            {JSON.stringify(result, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
