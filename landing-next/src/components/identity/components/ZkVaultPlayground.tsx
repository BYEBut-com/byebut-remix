'use client';

import React, { useState } from 'react';
import { Sparkles, CheckCircle, Cpu, Eye, Lock, RefreshCw, Award } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from './ui/Card';
import { Button } from './ui/Button';
import { useToast } from './ui/Toast';
import { useIdentity } from '../context/IdentityContext';
import { ZKProof, ZKVerificationResult } from '../core/zk/types';

export const ZkVaultPlayground: React.FC = () => {
  const { activeDID, credentials, generateZKProof, verifyZKProof } = useIdentity();
  const [selectedCircuit, setSelectedCircuit] = useState<'AgeGating' | 'ProofOfHumanity'>(
    'AgeGating'
  );
  const [isComputing, setIsComputing] = useState(false);
  const [latestProof, setLatestProof] = useState<ZKProof | null>(null);
  const [verificationResult, setVerificationResult] = useState<ZKVerificationResult | null>(null);
  const [showProofDetails, setShowProofDetails] = useState(false);
  const { toast } = useToast();

  const handleExecuteCircuit = async () => {
    setIsComputing(true);
    setLatestProof(null);
    setVerificationResult(null);

    try {
      let proof: ZKProof;

      if (selectedCircuit === 'AgeGating') {
        // Private input: actual birth year (e.g. 1998)
        // Public input: required minimum age (18)
        proof = await generateZKProof('AgeGating', { birthYear: 1998 }, { minAge: 18 });
      } else {
        // Sybil resistance nullifier
        proof = await generateZKProof(
          'ProofOfHumanity',
          { secret: activeDID || 'sovereign-master-secret' },
          { actionScope: 'exists-governance-proposal-01' }
        );
      }

      setLatestProof(proof);

      // Verify the generated ZK proof immediately using ZKEngine
      const verifyRes = await verifyZKProof(proof);
      setVerificationResult(verifyRes);

      toast({
        variant: 'success',
        title: 'Prueba Zero-Knowledge Generada & Verificada',
        description: `Circuito ${selectedCircuit} validado en ${verifyRes.latencyMs}ms sin exponer datos privados.`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al computar el circuito ZK';
      toast({
        variant: 'error',
        title: 'Fallo de Testigo ZK',
        description: msg,
      });
    } finally {
      setIsComputing(false);
    }
  };

  return (
    <section id="zk-playground" className="identity-scope w-full py-20 px-4 container mx-auto z-10">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-mono mb-4">
            <Lock className="h-3.5 w-3.5" />
            <span>Zero-Knowledge Cryptography Sandbox</span>
          </div>
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-white mb-3">
            Bóveda de Credenciales & Pruebas ZK en Vivo
          </h2>
          <p className="text-muted-foreground text-sm md:text-base max-w-2xl mx-auto">
            Experimenta cómo la criptografía de conocimiento cero permite demostrar atributos y
            unicidad matemática frente a terceros sin divulgar jamás tu información privada.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Stored Verifiable Credentials */}
          <div className="lg:col-span-5 space-y-4">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-2">
              <Award className="h-4 w-4 text-emerald-400" />
              Tus Credenciales Verificables (W3C VC 2.0)
            </h3>

            {credentials.length === 0 ? (
              <Card className="bg-zinc-900/30 border-zinc-800 p-6 text-center text-zinc-500 text-sm">
                No hay credenciales en la bóveda local. Genera una identidad para recibir
                credenciales génesis.
              </Card>
            ) : (
              credentials.map((vc) => {
                const typeName = vc.type[1] || 'Credencial Soberana';
                return (
                  <Card
                    key={vc.id}
                    className="bg-zinc-950/60 border-zinc-800/80 hover:border-zinc-700 transition-colors"
                  >
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-emerald-950/60 text-emerald-400 border border-emerald-900/40">
                          {vc.proof.type.replace('Signature2020', '')}
                        </span>
                        <span className="text-[10px] text-zinc-500 font-mono">
                          {new Date(vc.issuanceDate).toLocaleDateString()}
                        </span>
                      </div>
                      <CardTitle className="text-lg text-white mt-1">{typeName}</CardTitle>
                      <CardDescription className="text-xs text-zinc-400">
                        Emisor: {vc.issuer.name || vc.issuer.id}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="pt-0 text-xs font-mono space-y-1 bg-zinc-900/30 mx-4 mb-4 p-3 rounded border border-zinc-800/40">
                      {Object.entries(vc.credentialSubject)
                        .filter(([k]) => k !== 'id')
                        .map(([k, v]) => (
                          <div key={k} className="flex justify-between items-center text-zinc-400">
                            <span className="text-zinc-500">{k}:</span>
                            <span className="text-emerald-400 font-medium">{String(v)}</span>
                          </div>
                        ))}
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>

          {/* Right Column: ZK Proof Circuit Execution */}
          <div className="lg:col-span-7">
            <Card className="bg-zinc-950/70 border-zinc-800/90 shadow-2xl backdrop-blur-md">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Cpu className="h-5 w-5 text-primary" />
                    <CardTitle className="text-xl text-white">
                      Generador de Pruebas ZK-SNARK
                    </CardTitle>
                  </div>
                  <span className="text-[11px] font-mono text-zinc-400">
                    Curva: BN254 / Groth16
                  </span>
                </div>
                <CardDescription className="text-xs text-zinc-400">
                  Selecciona una afirmación criptográfica para generar una prueba matemática en tu
                  navegador.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-6">
                {/* Circuit Selector */}
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedCircuit('AgeGating')}
                    className={`p-3 rounded-lg border text-left transition-all ${
                      selectedCircuit === 'AgeGating'
                        ? 'bg-primary/10 border-primary text-white shadow-sm'
                        : 'bg-zinc-900/40 border-zinc-800 text-zinc-400 hover:text-white'
                    }`}
                  >
                    <div className="font-semibold text-sm">Prueba de Edad (≥ 18)</div>
                    <div className="text-[11px] text-zinc-500 mt-1">
                      Demuestra ser mayor de 18 años sin revelar tu año ni fecha de nacimiento.
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedCircuit('ProofOfHumanity')}
                    className={`p-3 rounded-lg border text-left transition-all ${
                      selectedCircuit === 'ProofOfHumanity'
                        ? 'bg-primary/10 border-primary text-white shadow-sm'
                        : 'bg-zinc-900/40 border-zinc-800 text-zinc-400 hover:text-white'
                    }`}
                  >
                    <div className="font-semibold text-sm">Resistencia Sybil</div>
                    <div className="text-[11px] text-zinc-500 mt-1">
                      Genera un nullifier único para una votación sin revelar qué DID eres.
                    </div>
                  </button>
                </div>

                {/* Circuit Parameters Explanation */}
                <div className="p-3.5 rounded-lg bg-zinc-900/50 border border-zinc-800 text-xs text-zinc-300 space-y-2">
                  <div className="flex items-center gap-1.5 text-primary font-semibold">
                    <Lock className="h-3.5 w-3.5" />
                    <span>Entrada Privada (Testigo Secreto):</span>
                  </div>
                  <p className="text-zinc-400 text-[11px] font-mono pl-5">
                    {selectedCircuit === 'AgeGating'
                      ? 'witness = { birthYear: 1998, blindingEntropy: "0x7a3f..." }'
                      : 'witness = { sovereignPrivateKey: "0x...", salt: "0x89c..." }'}
                  </p>

                  <div className="flex items-center gap-1.5 text-emerald-400 font-semibold pt-1">
                    <Eye className="h-3.5 w-3.5" />
                    <span>Señal Pública (Visible al Verificador):</span>
                  </div>
                  <p className="text-zinc-400 text-[11px] font-mono pl-5">
                    {selectedCircuit === 'AgeGating'
                      ? 'public = { minAge: 18, conditionSatisfied: true, commitment: "0x..." }'
                      : 'public = { actionScope: "proposal-01", nullifierHash: "0x..." }'}
                  </p>
                </div>

                {/* Execution Button */}
                <Button
                  onClick={handleExecuteCircuit}
                  disabled={isComputing}
                  className="w-full h-11 text-sm font-medium"
                >
                  {isComputing ? (
                    <span className="flex items-center gap-2">
                      <RefreshCw className="h-4 w-4 animate-spin text-emerald-400" />
                      Calculando Polinomios QAP & Curvas Groth16...
                    </span>
                  ) : (
                    <span className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4" />
                      Ejecutar Circuito ZK & Probar
                    </span>
                  )}
                </Button>

                {/* Output Result */}
                {verificationResult && latestProof && (
                  <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-500/30 space-y-3 animate-enter">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CheckCircle className="h-5 w-5 text-emerald-400" />
                        <span className="font-semibold text-white text-sm">
                          Prueba ZK Verificada en {verificationResult.latencyMs}ms
                        </span>
                      </div>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                        PAIRING_CHECK_OK
                      </span>
                    </div>

                    <p className="text-xs text-zinc-300">{verificationResult.details}</p>

                    <div className="grid grid-cols-2 gap-2 text-[11px] font-mono bg-zinc-950/70 p-2.5 rounded border border-zinc-900">
                      <div>
                        <span className="text-zinc-500 block">COMMITMENT HASH:</span>
                        <span className="text-emerald-400 break-all">
                          {latestProof.commitment.slice(0, 22)}...
                        </span>
                      </div>
                      {latestProof.nullifierHash && (
                        <div>
                          <span className="text-zinc-500 block">NULLIFIER HASH:</span>
                          <span className="text-emerald-400 break-all">
                            {latestProof.nullifierHash.slice(0, 22)}...
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="pt-2 flex justify-between items-center">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowProofDetails(!showProofDetails)}
                        className="text-xs h-7 text-zinc-400 hover:text-white"
                      >
                        {showProofDetails
                          ? 'Ocultar Coordenadas Groth16'
                          : 'Ver Coordenadas de Curva Elíptica (pi_a, pi_b, pi_c)'}
                      </Button>
                    </div>

                    {showProofDetails && (
                      <pre className="p-3 bg-black text-[10px] font-mono text-emerald-400/90 rounded overflow-x-auto max-h-48 border border-zinc-900">
                        {JSON.stringify(
                          {
                            protocol: latestProof.protocol,
                            pi_a: latestProof.pi_a,
                            pi_b: latestProof.pi_b,
                            pi_c: latestProof.pi_c,
                            publicSignals: latestProof.publicSignals,
                          },
                          null,
                          2
                        )}
                      </pre>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </section>
  );
};
