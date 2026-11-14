'use client';

import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Search,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  X,
  Code,
  Cpu,
} from 'lucide-react';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Card, CardContent } from './ui/Card';
import { Tooltip } from './ui/Tooltip';
import { useToast } from './ui/Toast';
import { useIdentity } from '../context/IdentityContext';
import { DIDResolutionResult } from '../core/did/types';
import { DIDParser } from '../core/did/parser';

export const VerificationSection: React.FC = () => {
  const { activeDID, resolveDID } = useIdentity();
  const [did, setDid] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [isValidFormat, setIsValidFormat] = useState<boolean | null>(null);
  const [isCopied, setIsCopied] = useState(false);
  const [resolutionResult, setResolutionResult] = useState<DIDResolutionResult | null>(null);
  const [showJsonDoc, setShowJsonDoc] = useState(false);
  const { toast } = useToast();

  // Populate input if empty with active identity as a helpful starting point
  useEffect(() => {
    if (!did && activeDID) {
      setDid(activeDID);
    }
  }, [activeDID, did]);

  // Real-time validation as user types
  useEffect(() => {
    if (!did) {
      setIsValidFormat(null);
      return;
    }
    const parsed = DIDParser.parse(did);
    setIsValidFormat(parsed.isValid);
  }, [did]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!did.trim() || !isValidFormat) {
      setStatus('error');
      toast({
        variant: 'error',
        title: 'Verificación Fallida',
        description:
          'Formato de DID inválido. Debe comenzar con did:zk: y tener al menos 8 caracteres de hash.',
      });
      return;
    }

    setStatus('loading');
    setResolutionResult(null);

    try {
      // Real cryptographic resolution against our Core DID Registry
      const result = await resolveDID(did.trim());

      if (result.didDocument && !result.didResolutionMetadata.error) {
        setResolutionResult(result);
        setStatus('success');
        toast({
          variant: 'success',
          title: 'DID Criptográficamente Resuelto',
          description: `Resolución W3C completada en ${result.didResolutionMetadata.durationMs}ms con verificación ZK.`,
        });
      } else {
        setStatus('error');
        toast({
          variant: 'error',
          title: 'DID No Encontrado',
          description:
            'El identificador no pudo ser resuelto en el registro ni en el bloque génesis.',
        });
      }
    } catch {
      setStatus('error');
    }
  };

  const handleCopy = () => {
    if (!did) return;
    navigator.clipboard.writeText(did);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  const getInputRingColor = () => {
    if (isValidFormat === true) return 'focus-visible:ring-emerald-500 border-emerald-700/50';
    if (isValidFormat === false) return 'focus-visible:ring-red-500 border-red-700/50';
    return 'border-zinc-800';
  };

  return (
    <section className="identity-scope w-full py-20 px-4 bg-zinc-900/20 border-y border-zinc-800/30 backdrop-blur-sm relative z-10">
      <div className="container mx-auto max-w-3xl">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-mono mb-4">
            <Cpu className="h-3.5 w-3.5" />
            <span>Motor W3C DID Core 1.0 & ZK-SNARKs</span>
          </div>
          <h2 className="text-3xl font-bold tracking-tight text-white mb-4">
            Verificador Criptográfico de Identidad
          </h2>
          <p className="text-muted-foreground text-sm max-w-xl mx-auto">
            Consulta y resuelve matemáticamente cualquier DID soberano en la red. Inspecciona su
            documento canónico, claves de verificación y anclaje en el bloque génesis.
          </p>
        </div>

        <Card className="bg-zinc-950/70 border-zinc-800/80 shadow-2xl backdrop-blur-md">
          <CardContent className="pt-6">
            <form onSubmit={handleVerify} className="flex flex-col sm:flex-row gap-3">
              <Tooltip content="Formato estándar W3C: did:zk:<hash-fingerprint>">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
                  <Input
                    value={did}
                    onChange={(e) => {
                      setDid(e.target.value);
                      if (status !== 'idle') setStatus('idle');
                    }}
                    placeholder="did:zk:..."
                    className={`pl-9 bg-zinc-900/50 text-white placeholder:text-zinc-600 transition-colors duration-300 font-mono text-xs sm:text-sm ${getInputRingColor()}`}
                    aria-invalid={isValidFormat === false}
                  />
                </div>
              </Tooltip>
              <Button
                type="submit"
                disabled={status === 'loading' || !did}
                className="min-w-[150px]"
              >
                {status === 'loading' ? (
                  <span className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 animate-pulse text-emerald-400" />
                    Resolviendo ZK...
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4" />
                    Resolver DID
                  </span>
                )}
              </Button>
            </form>

            {/* Quick Helper Chips */}
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
              <span>Probar con:</span>
              {activeDID && (
                <button
                  type="button"
                  onClick={() => {
                    setDid(activeDID);
                    setStatus('idle');
                  }}
                  className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 hover:border-emerald-500/50 text-zinc-300 font-mono hover:text-white transition-colors"
                >
                  Tu DID actual
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setDid('did:zk:00000000genesisroot');
                  setStatus('idle');
                }}
                className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 hover:border-emerald-500/50 text-zinc-300 font-mono hover:text-white transition-colors"
              >
                Génesis Protocol Root
              </button>
            </div>

            {did && isValidFormat === false && (
              <p className="text-xs text-red-400 mt-2">
                Formato de DID inválido. Debe comenzar con &apos;did:zk:&apos; y contener al menos 8
                caracteres de hash.
              </p>
            )}

            {/* Success Result Card */}
            {status === 'success' && resolutionResult?.didDocument && (
              <div className="relative mt-6 p-5 rounded-xl bg-emerald-950/20 border border-emerald-500/30 flex flex-col gap-4 animate-enter-from-top">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-white flex items-center gap-2">
                        Identidad Verificada Criptográficamente
                        <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          {resolutionResult.didDocumentMetadata?.proofProtocol || 'zk-SNARKs'}
                        </span>
                      </h4>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        Resolución W3C completada en{' '}
                        {resolutionResult.didResolutionMetadata.durationMs}ms sin revelar datos
                        privados.
                      </p>
                    </div>
                  </div>

                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Cerrar notificación"
                    className="h-7 w-7 text-zinc-400 hover:text-white"
                    onClick={() => setStatus('idle')}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>

                {/* Technical Metadata Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono bg-zinc-950/70 p-3 rounded-lg border border-zinc-900">
                  <div>
                    <span className="text-zinc-500 block">CANONICAL DID:</span>
                    <span className="text-emerald-400 break-all">
                      {resolutionResult.didDocument.id}
                    </span>
                  </div>
                  <div>
                    <span className="text-zinc-500 block">GENESIS BLOCK ANCHOR:</span>
                    <span className="text-zinc-300 break-all">
                      {resolutionResult.didDocumentMetadata?.genesisBlockHash?.slice(0, 22)}...
                    </span>
                  </div>
                  <div>
                    <span className="text-zinc-500 block">VERIFICATION METHOD:</span>
                    <span className="text-zinc-300">
                      {resolutionResult.didDocument.verificationMethod[0]?.type}
                    </span>
                  </div>
                  <div>
                    <span className="text-zinc-500 block">PUBLIC KEY FINGERPRINT:</span>
                    <span className="text-zinc-300 break-all">
                      {resolutionResult.didDocument.verificationMethod[0]?.publicKeyHex?.slice(
                        0,
                        18
                      )}
                      ...
                    </span>
                  </div>
                </div>

                {/* Actions & JSON Toggle */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800/60">
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setShowJsonDoc(!showJsonDoc)}
                      className="text-xs h-7 gap-1 border-zinc-800 text-zinc-300 hover:text-white"
                    >
                      <Code className="h-3 w-3" />
                      {showJsonDoc ? 'Ocultar JSON-LD' : 'Ver W3C Document'}
                    </Button>
                    <span className="text-[11px] text-zinc-500">MIME: application/did+ld+json</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs text-emerald-400 transition-opacity duration-300 ${isCopied ? 'opacity-100' : 'opacity-0'}`}
                    >
                      ¡Copiado!
                    </span>
                    <Tooltip content={isCopied ? '¡Copiado!' : 'Copiar DID'}>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleCopy}
                        className="h-7 px-2 text-zinc-400 hover:text-white text-xs"
                      >
                        {isCopied ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400 mr-1" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 mr-1" />
                        )}
                        Copiar
                      </Button>
                    </Tooltip>
                  </div>
                </div>

                {/* Collapsible Canonical JSON-LD view */}
                {showJsonDoc && (
                  <pre className="mt-2 p-3 rounded-lg bg-black text-[11px] font-mono text-emerald-300/90 overflow-x-auto max-h-56 border border-zinc-900">
                    {JSON.stringify(resolutionResult.didDocument, null, 2)}
                  </pre>
                )}
              </div>
            )}

            {/* Error Result */}
            {status === 'error' && (
              <div className="relative mt-6 p-4 rounded-lg bg-red-950/20 border border-red-900/50 flex items-start gap-3 animate-enter-from-top">
                <XCircle className="h-5 w-5 text-red-500 mt-0.5 shrink-0" />
                <div className="flex-1">
                  <h4 className="font-semibold text-red-400 text-sm">Verificación Fallida</h4>
                  <p className="text-xs text-red-400/80 mt-1">
                    El identificador ingresado no pudo ser validado por la red. Asegúrate de
                    ingresar un DID con formato válido (ej.{' '}
                    <code className="bg-red-950/60 px-1 py-0.5 rounded text-red-300">
                      did:zk:00000000genesisroot
                    </code>
                    ).
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Cerrar notificación"
                  className="h-6 w-6 text-red-400/70 hover:text-red-400"
                  onClick={() => setStatus('idle')}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </section>
  );
};
