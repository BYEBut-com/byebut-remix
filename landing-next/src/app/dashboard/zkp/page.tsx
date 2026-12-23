'use client';

import React, { useState } from 'react';
import { authenticatedFetch, buildApiUrl } from '@/lib/api';
import { ShieldCheck, Lock, CheckCircle, AlertTriangle, RefreshCw } from 'lucide-react';
import { generateSchnorrProof, type SchnorrProof } from '@/lib/zkp/schnorr';

interface VerificationResult {
  verified: boolean;
  scope: string;
  proof_hash: string;
}

function isVerificationResult(
  value: unknown,
  expectedProofHash: string
): value is VerificationResult {
  if (typeof value !== 'object' || value === null) return false;
  const result = value as Record<string, unknown>;

  return (
    typeof result.verified === 'boolean' &&
    result.scope === 'proof_of_knowledge_only_no_policy_or_authorization' &&
    result.proof_hash === expectedProofHash
  );
}

export default function ZkpDashboardPage() {
  const [tenantId, setTenantId] = useState('org_default_latam');
  const [generatedProof, setGeneratedProof] = useState<SchnorrProof | null>(null);
  const [verificationResult, setVerificationResult] = useState<VerificationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setVerificationResult(null);

    try {
      setGeneratedProof(generateSchnorrProof(tenantId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al generar la prueba');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async () => {
    if (!generatedProof) return;
    setLoading(true);
    setError(null);

    try {
      const res = await authenticatedFetch(buildApiUrl('/api/v1/zkp/verify'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proof: generatedProof }),
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: Falló verificación de ZKP`);
      }

      const data: unknown = await res.json();
      if (!isVerificationResult(data, generatedProof.proof_hash)) {
        throw new Error(
          'El verificador devolvió una respuesta inválida o no vinculada a esta prueba.'
        );
      }
      setVerificationResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al verificar la prueba');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100 p-8">
      {/* Header */}
      <div className="max-w-6xl mx-auto mb-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-3 bg-indigo-500/10 border border-indigo-500/20 rounded-xl">
              <ShieldCheck className="w-8 h-8 text-indigo-400" />
            </div>
            <div>
              <div className="flex items-center space-x-3">
                <h1 className="text-2xl font-bold tracking-tight text-white">
                  Demostrador Schnorr sobre Ristretto255
                </h1>
                <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-indigo-300 border border-indigo-800/40">
                  Sector: Web3
                </span>
              </div>
              <p className="text-sm text-slate-400 mt-1">
                Prueba criptográfica de conocimiento generada localmente. No demuestra una política
                emitida, identidad ni autorización.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Generar Proof Form */}
        <div className="bg-[#0B0F19] border border-slate-800 rounded-2xl p-6 shadow-xl">
          <div className="flex items-center space-x-2 mb-6">
            <Lock className="w-5 h-5 text-indigo-400" />
            <h2 className="text-lg font-semibold text-white">Generar prueba local</h2>
          </div>

          <form onSubmit={handleGenerate} className="space-y-4">
            <div>
              <label
                className="block text-xs font-medium text-slate-400 mb-1"
                htmlFor="fld-tenant-id"
              >
                Tenant ID
              </label>
              <input
                id="fld-tenant-id"
                type="text"
                value={tenantId}
                onChange={(e) => setTenantId(e.target.value)}
                className="w-full bg-slate-900/60 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                required
              />
              <span className="text-xs text-slate-500 mt-1 block">
                Se genera un testigo aleatorio efímero en este navegador; no se comprueba ninguna
                credencial emitida.
              </span>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-medium transition flex items-center justify-center space-x-2 disabled:opacity-50"
            >
              {loading && <RefreshCw className="w-4 h-4 animate-spin" />}
              <span>Generar prueba demo con testigo aleatorio</span>
            </button>
          </form>

          {error && (
            <div
              role="alert"
              className="mt-4 p-3 bg-red-500/10 border border-red-500/20 rounded-lg flex items-center space-x-2 text-sm text-red-400"
            >
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Verifier & Inspector */}
        <div className="bg-[#0B0F19] border border-slate-800 rounded-2xl p-6 shadow-xl">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center space-x-2">
              <CheckCircle className="w-5 h-5 text-emerald-400" />
              <h2 className="text-lg font-semibold text-white">Comprobación de consistencia</h2>
            </div>
            {generatedProof && (
              <button
                onClick={handleVerify}
                disabled={loading}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-medium transition flex items-center space-x-1.5"
              >
                <span>Verificar prueba</span>
              </button>
            )}
          </div>

          {generatedProof ? (
            <div className="space-y-4 font-mono text-xs">
              <div className="p-3 bg-slate-900/80 border border-slate-800 rounded-lg">
                <span className="text-slate-500 block mb-1">PROOF HASH:</span>
                <span className="text-indigo-300 break-all">{generatedProof.proof_hash}</span>
              </div>

              <div className="p-3 bg-slate-900/80 border border-slate-800 rounded-lg">
                <span className="text-slate-500 block mb-1">COMMITMENT:</span>
                <span className="text-emerald-300 break-all">{generatedProof.commitment}</span>
              </div>

              <div className="p-3 bg-slate-900/80 border border-slate-800 rounded-lg">
                <span className="text-slate-500 block mb-1">TENANT:</span>
                <span className="text-amber-300 break-all">{generatedProof.tenant_id}</span>
              </div>

              {verificationResult && (
                <div
                  className={`p-4 rounded-xl border flex items-center justify-between ${
                    verificationResult.verified
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                      : 'bg-red-500/10 border-red-500/30 text-red-400'
                  }`}
                >
                  <div>
                    <span className="font-bold text-sm block">
                      {verificationResult.verified
                        ? 'PRUEBA DE CONOCIMIENTO VÁLIDA'
                        : 'PRUEBA INVÁLIDA'}
                    </span>
                    <span className="text-xs">Alcance: {verificationResult.scope}</span>
                  </div>
                  <CheckCircle className="w-6 h-6" />
                </div>
              )}
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-slate-500 border border-dashed border-slate-800 rounded-xl">
              <ShieldCheck className="w-12 h-12 stroke-[1.5] mb-2 opacity-40" />
              <p className="text-sm">Generá una prueba para validar su ecuación criptográfica.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
