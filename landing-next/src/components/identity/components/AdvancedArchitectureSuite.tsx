'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Shield,
  Fingerprint,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Lock,
  EyeOff,
  Globe2,
  Share2,
  Users,
  Terminal,
  Sparkles,
  Copy,
  Check,
  ShieldCheck,
  Smartphone,
  Laptop,
  Award,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from './ui/Card';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { useIdentity } from '../context/IdentityContext';
import { useToast } from './ui/Toast';
import { ZkTlsEngine } from '../core/zktls/engine';
import { TLSProofTemplate, WebProof } from '../core/zktls/types';
import { RecoveryPackage, RecoveryResult } from '../core/recovery/types';
import { HumanityAuditReport } from '../core/trust/types';

export const AdvancedArchitectureSuite: React.FC = () => {
  const {
    passkeys,
    createPasskey,
    authenticatePasskey,
    webProofs,
    generateWebProof,
    setupSocialRecovery,
    recoverMasterKey,
    recoveryPackage,
    peerEndorsementsCount,
    addPeerEndorsement,
    evaluateProofOfHumanity,
  } = useIdentity();

  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<'webauthn' | 'zktls' | 'recovery' | 'trust'>(
    'webauthn'
  );

  // --- TAB 1: WEBAUTHN STATE ---
  const [passkeyAlias, setPasskeyAlias] = useState('Mi Dispositivo Principal');
  const [isEnrollingPasskey, setIsEnrollingPasskey] = useState(false);
  const [isSigningPasskey, setIsSigningPasskey] = useState(false);
  const [passkeySigLog, setPasskeySigLog] = useState<string | null>(null);

  // --- TAB 2: ZKTLS STATE ---
  const [selectedTemplate, setSelectedTemplate] = useState<TLSProofTemplate>(
    ZkTlsEngine.TEMPLATES[0]
  );
  const [isGeneratingZkTls, setIsGeneratingZkTls] = useState(false);
  const [latestProof, setLatestProof] = useState<WebProof | null>(null);

  // --- TAB 3: BLIND GUARDIANS RECOVERY STATE ---
  const [threshold, setThreshold] = useState(3);
  const [totalShares, setTotalShares] = useState(4);
  const [isSettingUpRecovery, setIsSettingUpRecovery] = useState(false);
  const [currentPackage, setCurrentPackage] = useState<RecoveryPackage | null>(recoveryPackage);
  const [selectedSharesForRecovery, setSelectedSharesForRecovery] = useState<number[]>([]);
  const [recoveryResult, setRecoveryResult] = useState<RecoveryResult | null>(null);
  const [isRecovering, setIsRecovering] = useState(false);

  // --- TAB 4: WEB OF TRUST AUDIT STATE ---
  const [auditReport, setAuditReport] = useState<HumanityAuditReport | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Run audit evaluation when dependencies change
  const refreshAudit = useCallback(async () => {
    setIsAuditing(true);
    try {
      const rep = await evaluateProofOfHumanity();
      setAuditReport(rep);
    } finally {
      setIsAuditing(false);
    }
  }, [evaluateProofOfHumanity]);

  useEffect(() => {
    refreshAudit();
  }, [passkeys.length, webProofs.length, peerEndorsementsCount, refreshAudit]);

  // Copy helper
  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(label);
    toast({ title: 'Copiado', description: `${label} copiado al portapapeles` });
    setTimeout(() => setCopiedKey(null), 2000);
  };

  // Handler: Enroll Passkey
  const handleEnrollPasskey = async () => {
    if (!passkeyAlias.trim()) return;
    setIsEnrollingPasskey(true);
    try {
      const cred = await createPasskey(passkeyAlias.trim());
      toast({
        title: 'Passkey Enrolada',
        description: `Clave FIDO2 ${cred.enclaveType} vinculada con éxito. 0 frases semilla.`,
      });
      refreshAudit();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error desconocido';
      toast({ title: 'Error en enrolamiento', description: message, variant: 'destructive' });
    } finally {
      setIsEnrollingPasskey(false);
    }
  };

  // Handler: Test Authenticate Passkey
  const handleTestPasskeyAuth = async (credentialId: string) => {
    setIsSigningPasskey(true);
    try {
      const sig = await authenticatePasskey(credentialId);
      setPasskeySigLog(JSON.stringify(sig, null, 2));
      toast({
        title: 'Firma de Hardware Válida',
        description: 'Autenticación biométrica de enclave seguro completada con éxito.',
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error desconocido';
      toast({ title: 'Fallo de autenticación', description: message, variant: 'destructive' });
    } finally {
      setIsSigningPasskey(false);
    }
  };

  // Handler: Generate zkTLS Web Proof
  const handleGenerateWebProof = async () => {
    setIsGeneratingZkTls(true);
    try {
      const proof = await generateWebProof(selectedTemplate);
      setLatestProof(proof);
      toast({
        title: 'Prueba zkTLS Notarizada',
        description: `Atestado TLS 1.3 de ${proof.provider} importado sin custodia central.`,
      });
      refreshAudit();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error desconocido';
      toast({ title: 'Error en atestado zkTLS', description: message, variant: 'destructive' });
    } finally {
      setIsGeneratingZkTls(false);
    }
  };

  // Handler: Setup Social Recovery
  const handleSetupRecovery = async () => {
    setIsSettingUpRecovery(true);
    try {
      const pkg = await setupSocialRecovery(threshold, totalShares);
      setCurrentPackage(pkg);
      setSelectedSharesForRecovery([]);
      setRecoveryResult(null);
      toast({
        title: 'Bóveda Dividida en Guardianes',
        description: `${totalShares} fragmentos generados con umbral ${threshold}-de-${totalShares} y compromisos ZK.`,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error desconocido';
      toast({ title: 'Error en configuración', description: message, variant: 'destructive' });
    } finally {
      setIsSettingUpRecovery(false);
    }
  };

  // Handler: Toggle share selection for recovery test
  const toggleShareSelection = (index: number) => {
    if (selectedSharesForRecovery.includes(index)) {
      setSelectedSharesForRecovery(selectedSharesForRecovery.filter((i) => i !== index));
    } else {
      setSelectedSharesForRecovery([...selectedSharesForRecovery, index]);
    }
  };

  // Handler: Test Lagrange Reconstruction
  const handleExecuteRecovery = async () => {
    if (!currentPackage) return;
    const presented = currentPackage.shares.filter((s) =>
      selectedSharesForRecovery.includes(s.shareIndex)
    );
    setIsRecovering(true);
    try {
      const res = await recoverMasterKey(presented, currentPackage.threshold);
      setRecoveryResult(res);
      if (res.success) {
        toast({
          title: '¡Recuperación Exitosa!',
          description:
            'La clave maestra se reconstruyó exactamente vía interpolación de Lagrange GF(2^8).',
        });
      } else {
        toast({
          title: 'Recuperación Incompleta',
          description: res.details,
          variant: 'destructive',
        });
      }
    } finally {
      setIsRecovering(false);
    }
  };

  // Handler: Add Peer Endorsement
  const handleAddPeer = () => {
    const updated = addPeerEndorsement();
    toast({
      title: 'Respaldo P2P Añadido',
      description: `La red Web of Trust ahora cuenta con ${updated} respaldos ciegos mutuos.`,
    });
    refreshAudit();
  };

  return (
    <section
      id="advanced-architecture"
      className="identity-scope w-full py-24 px-4 bg-zinc-950 border-t border-zinc-800/80 relative z-10"
    >
      <div className="container mx-auto max-w-6xl">
        {/* Section Header */}
        <div className="text-center mb-14">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-xs font-mono mb-4">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Fusión Tecnológica de Vanguardia • 4 Pilares</span>
          </div>
          <h2 className="text-3xl md:text-5xl font-bold tracking-tight text-white mb-4">
            Los diferenciales irremplazables de <br className="hidden sm:inline" />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-teal-300 to-emerald-400">
              exists.global
            </span>
          </h2>
          <p className="text-muted-foreground text-sm md:text-base max-w-2xl mx-auto">
            Interactúa en tiempo real con la arquitectura que resuelve la soberanía digital sin
            pedir permiso a monopolios ni escanear la biometría física de los usuarios.
          </p>
        </div>

        {/* Tab Navigation */}
        <div className="flex flex-wrap items-center justify-center gap-2 mb-10 p-1.5 bg-zinc-900/60 border border-zinc-800 rounded-2xl max-w-4xl mx-auto">
          <button
            onClick={() => setActiveTab('webauthn')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs md:text-sm font-medium transition-all ${
              activeTab === 'webauthn'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 shadow-sm'
                : 'text-zinc-400 hover:text-white hover:bg-zinc-800/40'
            }`}
          >
            <Fingerprint className="h-4 w-4" />
            <span>1. Passkeys & Enclave FIDO2</span>
          </button>

          <button
            onClick={() => setActiveTab('zktls')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs md:text-sm font-medium transition-all ${
              activeTab === 'zktls'
                ? 'bg-teal-500/20 text-teal-300 border border-teal-500/30 shadow-sm'
                : 'text-zinc-400 hover:text-white hover:bg-zinc-800/40'
            }`}
          >
            <Globe2 className="h-4 w-4" />
            <span>2. Oráculo zkTLS Web Proofs</span>
          </button>

          <button
            onClick={() => setActiveTab('recovery')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs md:text-sm font-medium transition-all ${
              activeTab === 'recovery'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shadow-sm'
                : 'text-zinc-400 hover:text-white hover:bg-zinc-800/40'
            }`}
          >
            <Share2 className="h-4 w-4" />
            <span>3. Guardianes Ciegos (Shamir)</span>
          </button>

          <button
            onClick={() => setActiveTab('trust')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs md:text-sm font-medium transition-all ${
              activeTab === 'trust'
                ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30 shadow-sm'
                : 'text-zinc-400 hover:text-white hover:bg-zinc-800/40'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            <span>4. Web of Trust (Anti-Sybil)</span>
          </button>
        </div>

        {/* TAB 1: WEBAUTHN / PASSKEYS */}
        {activeTab === 'webauthn' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-fadeIn">
            {/* Left: Interactive Controls */}
            <div className="lg:col-span-6 space-y-6">
              <Card className="bg-zinc-900/40 border-zinc-800">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-xl text-white flex items-center gap-2">
                      <Fingerprint className="h-5 w-5 text-cyan-400" />
                      Enrolar Enclave Seguro (Cero Semillas)
                    </CardTitle>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                      W3C WebAuthn
                    </span>
                  </div>
                  <CardDescription className="text-xs text-zinc-400">
                    Genera una clave criptográfica de hardware anclada al chip de seguridad físico
                    de tu dispositivo (TouchID, FaceID, Titan o Windows Hello). La clave privada
                    jamás abandona el silicio.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <label htmlFor="passkey-alias" className="text-xs text-zinc-400 mb-1.5 block">
                      Alias del Dispositivo Físico
                    </label>
                    <div className="flex gap-2">
                      <Input
                        id="passkey-alias"
                        value={passkeyAlias}
                        onChange={(e) => setPasskeyAlias(e.target.value)}
                        placeholder="Ej: MacBook Pro M3 / iPhone Titan"
                        className="bg-zinc-950 border-zinc-800 text-white text-sm"
                      />
                      <Button
                        onClick={handleEnrollPasskey}
                        disabled={isEnrollingPasskey || !passkeyAlias.trim()}
                        className="bg-cyan-500 hover:bg-cyan-600 text-black font-semibold shrink-0"
                      >
                        {isEnrollingPasskey ? (
                          <>
                            <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> Enrolando...
                          </>
                        ) : (
                          'Enrolar Chip'
                        )}
                      </Button>
                    </div>
                  </div>

                  {/* List of enrolled passkeys */}
                  <div className="pt-4 border-t border-zinc-800/80">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">
                        Enclaves Enrolados ({passkeys.length})
                      </span>
                    </div>

                    {passkeys.length === 0 ? (
                      <div className="p-4 rounded-xl bg-zinc-950/60 border border-zinc-800/60 text-center text-xs text-zinc-500">
                        No hay enclaves registrados aún. Haz clic en &quot;Enrolar Chip&quot; para
                        registrar tu hardware.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {passkeys.map((p) => (
                          <div
                            key={p.id}
                            className="p-3 bg-zinc-950/80 border border-zinc-800 rounded-xl flex items-center justify-between"
                          >
                            <div className="flex items-center gap-3">
                              <div className="h-8 w-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
                                {p.enclaveType === 'TouchID' || p.enclaveType === 'FaceID' ? (
                                  <Smartphone className="h-4 w-4" />
                                ) : (
                                  <Laptop className="h-4 w-4" />
                                )}
                              </div>
                              <div>
                                <h4 className="text-xs font-semibold text-white">{p.alias}</h4>
                                <p className="text-[11px] text-zinc-400 font-mono">
                                  {p.enclaveType} • Algoritmo: {p.algorithm}
                                </p>
                              </div>
                            </div>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleTestPasskeyAuth(p.id)}
                              disabled={isSigningPasskey}
                              className="text-xs border-cyan-500/30 hover:bg-cyan-500/10 text-cyan-300"
                            >
                              Firmar Desafío
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Signature Verification Log */}
              {passkeySigLog && (
                <Card className="bg-zinc-900/30 border-zinc-800">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-mono text-cyan-400 flex items-center gap-2">
                      <Terminal className="h-4 w-4" />
                      Atestado Criptográfico de Hardware (Firma Verificada)
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <pre className="p-3 rounded-lg bg-black text-[11px] font-mono text-cyan-300/90 overflow-x-auto max-h-48 border border-cyan-500/20">
                      {passkeySigLog}
                    </pre>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Right: Technical Explanation & Irreplaceable Advantage */}
            <div className="lg:col-span-6 space-y-6">
              <div className="p-6 rounded-2xl bg-zinc-900/30 border border-zinc-800 space-y-4">
                <div className="flex items-center gap-2 text-cyan-400">
                  <Lock className="h-5 w-5" />
                  <h3 className="text-base font-bold text-white">
                    Por qué este pilar es irremplazable
                  </h3>
                </div>
                <div className="space-y-3 text-xs md:text-sm text-zinc-400 leading-relaxed">
                  <p>
                    <strong className="text-zinc-200">
                      1. Fin del síndrome de las 12 palabras:
                    </strong>{' '}
                    El usuario promedio pierde el acceso a Web3 porque extravía su frase semilla.
                    Con WebAuthn, la llave criptográfica está protegida por biometría local en el
                    chip FIDO2 del dispositivo.
                  </p>
                  <p>
                    <strong className="text-zinc-200">2. Inmune al Phishing:</strong> Las firmas
                    FIDO2 están vinculadas al dominio criptográfico de la aplicación
                    (`origin-binding`). Ningún sitio falso o hacker puede engañar al Secure Enclave
                    para robar la clave.
                  </p>
                  <p>
                    <strong className="text-zinc-200">3. Identidad DID Derivada:</strong> La clave
                    pública de la curva P-256 es utilizada directamente para anclar tu documento W3C
                    DID sin servidores de inicio de sesión intermediarios.
                  </p>
                </div>
                <div className="pt-4 border-t border-zinc-800/80 flex items-center justify-between text-xs font-mono text-zinc-500">
                  <span>Estándar: FIDO2 / W3C WebAuthn L3</span>
                  <span className="text-emerald-400">100% Sin Custodia</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: ZKTLS WEB PROOFS */}
        {activeTab === 'zktls' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-fadeIn">
            {/* Left: Templates and Oracle Execution */}
            <div className="lg:col-span-6 space-y-6">
              <Card className="bg-zinc-900/40 border-zinc-800">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-xl text-white flex items-center gap-2">
                      <Globe2 className="h-5 w-5 text-teal-400" />
                      Importar Atestado HTTPS (zkTLS)
                    </CardTitle>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-teal-500/10 text-teal-400 border border-teal-500/20">
                      TLS 1.3 MPC Notary
                    </span>
                  </div>
                  <CardDescription className="text-xs text-zinc-400">
                    Importa pruebas matemáticas de servicios Web2 (bancos, GitHub, universidades)
                    demostrando afirmaciones concretas sin compartir contraseñas ni APIs
                    propietarias.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Template Picker */}
                  <div>
                    <span className="text-xs text-zinc-400 mb-1.5 block">
                      Seleccionar Oráculo de Demostración
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {ZkTlsEngine.TEMPLATES.map((tmpl) => (
                        <button
                          key={tmpl.provider}
                          onClick={() => setSelectedTemplate(tmpl)}
                          className={`p-3 rounded-xl border text-left transition-all ${
                            selectedTemplate.provider === tmpl.provider
                              ? 'bg-teal-500/10 border-teal-500/50 text-white'
                              : 'bg-zinc-950/60 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                          }`}
                        >
                          <div className="text-xs font-semibold text-white mb-1">{tmpl.name}</div>
                          <div className="text-[11px] text-zinc-400 line-clamp-2">
                            {tmpl.description}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Selected Template Scope Preview */}
                  <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800/80 space-y-2">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-zinc-500">Endpoint HTTPS:</span>
                      <span className="font-mono text-zinc-300">{selectedTemplate.endpoint}</span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-zinc-500">Afirmación ZK:</span>
                      <span className="font-mono text-teal-400">
                        {selectedTemplate.targetClaim}
                      </span>
                    </div>
                    <div className="pt-2 border-t border-zinc-800/60">
                      <span className="text-[11px] text-zinc-500 block mb-1">
                        Campos Privados Ocultados (Zero-Knowledge Masking):
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {selectedTemplate.sampleRedactedKeys.map((k) => (
                          <span
                            key={k}
                            className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-mono text-zinc-400 flex items-center gap-1"
                          >
                            <EyeOff className="h-2.5 w-2.5 text-amber-400" /> {k}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <Button
                    onClick={handleGenerateWebProof}
                    disabled={isGeneratingZkTls}
                    className="w-full bg-teal-500 hover:bg-teal-600 text-black font-semibold"
                  >
                    {isGeneratingZkTls ? (
                      <>
                        <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> Notarizando Sesión TLS
                        1.3...
                      </>
                    ) : (
                      `Generar Prueba zkTLS para ${selectedTemplate.provider}`
                    )}
                  </Button>
                </CardContent>
              </Card>

              {/* Latest Proof Display */}
              {latestProof && (
                <Card className="bg-zinc-900/30 border-teal-500/30">
                  <CardHeader className="pb-2 flex flex-row items-center justify-between">
                    <CardTitle className="text-xs font-mono text-teal-400 flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      Prueba zkTLS Verificada (#{latestProof.proofId})
                    </CardTitle>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        copyToClipboard(latestProof.proofCommitment, 'Compromiso zkTLS')
                      }
                      className="h-7 text-xs text-zinc-400 hover:text-white"
                    >
                      {copiedKey === 'Compromiso zkTLS' ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </Button>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    <div className="p-3 bg-black rounded-lg font-mono text-[11px] text-teal-300 space-y-1 border border-teal-500/20">
                      <div>
                        <strong className="text-zinc-500">Notary Session:</strong>{' '}
                        {latestProof.notarySession.sessionId}
                      </div>
                      <div>
                        <strong className="text-zinc-500">Cipher:</strong>{' '}
                        {latestProof.notarySession.cipherSuite}
                      </div>
                      <div>
                        <strong className="text-zinc-500">Commitment:</strong>{' '}
                        {latestProof.proofCommitment.slice(0, 34)}...
                      </div>
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      Se ha emitido automáticamente una <strong>Credencial Verificable W3C</strong>{' '}
                      vinculada a tu DID en la bóveda.
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Right: Architectural Moat */}
            <div className="lg:col-span-6 space-y-6">
              <div className="p-6 rounded-2xl bg-zinc-900/30 border border-zinc-800 space-y-4">
                <div className="flex items-center gap-2 text-teal-400">
                  <Award className="h-5 w-5" />
                  <h3 className="text-base font-bold text-white">El Foso Estratégico de zkTLS</h3>
                </div>
                <div className="space-y-3 text-xs md:text-sm text-zinc-400 leading-relaxed">
                  <p>
                    <strong className="text-zinc-200">1. Interoperabilidad Web2 Inmediata:</strong>{' '}
                    Los competidores tardan años intentando firmar acuerdos institucionales para que
                    un banco o gobierno emita credenciales. Con zkTLS, cualquier servidor HTTPS del
                    mundo ya es un emisor de credenciales indirecto hoy.
                  </p>
                  <p>
                    <strong className="text-zinc-200">2. Cero Riesgo de API Keys:</strong> El
                    usuario autentica su propia sesión HTTPS en el navegador. La prueba se genera
                    mediante un esquema Notario MPC (Multi-Party Computation) donde el notario no ve
                    el contenido y el servidor no sabe que se generó una prueba.
                  </p>
                  <p>
                    <strong className="text-zinc-200">3. Privacidad Absoluta:</strong> Podés
                    demostrar ante una dApp que tu saldo bancario supera los $2,500 USD sin que la
                    dApp sepa cuál es tu banco, ni tu saldo exacto, ni tu número de cuenta.
                  </p>
                </div>
                <div className="pt-4 border-t border-zinc-800/80 flex items-center justify-between text-xs font-mono text-zinc-500">
                  <span>Protocolo: TLSNotary / zkTLS</span>
                  <span className="text-teal-400">Universal Web2 Bridging</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: BLIND GUARDIANS SOCIAL RECOVERY */}
        {activeTab === 'recovery' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-fadeIn">
            {/* Left: Setup and Interactive Recovery Simulation */}
            <div className="lg:col-span-7 space-y-6">
              <Card className="bg-zinc-900/40 border-zinc-800">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-xl text-white flex items-center gap-2">
                      <Share2 className="h-5 w-5 text-emerald-400" />
                      Recuperación Social Ciega (Shamir GF(2^8))
                    </CardTitle>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      VSS Threshold k-of-n
                    </span>
                  </div>
                  <CardDescription className="text-xs text-zinc-400">
                    Divide tu clave maestra soberana en fragmentos matemáticos criptográficos.
                    Ningún guardián conoce la identidad de los demás ni puede acceder a tu cuenta
                    por su cuenta.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Sliders for Threshold */}
                  <div className="grid grid-cols-2 gap-4 p-4 rounded-xl bg-zinc-950 border border-zinc-800">
                    <div>
                      <label
                        className="text-xs text-zinc-400 block mb-1"
                        htmlFor="fld-umbral-requerido-k"
                      >
                        Umbral Requerido (k): <strong className="text-white">{threshold}</strong>
                      </label>
                      <input
                        id="fld-umbral-requerido-k"
                        type="range"
                        min="2"
                        max={totalShares}
                        value={threshold}
                        onChange={(e) => setThreshold(Number(e.target.value))}
                        className="w-full accent-emerald-500"
                      />
                    </div>
                    <div>
                      <label
                        className="text-xs text-zinc-400 block mb-1"
                        htmlFor="fld-total-de-guardianes-n"
                      >
                        Total de Guardianes (n):{' '}
                        <strong className="text-white">{totalShares}</strong>
                      </label>
                      <input
                        id="fld-total-de-guardianes-n"
                        type="range"
                        min={threshold}
                        max="6"
                        value={totalShares}
                        onChange={(e) => setTotalShares(Number(e.target.value))}
                        className="w-full accent-emerald-500"
                      />
                    </div>
                  </div>

                  <Button
                    onClick={handleSetupRecovery}
                    disabled={isSettingUpRecovery}
                    className="w-full bg-emerald-500 hover:bg-emerald-600 text-black font-semibold"
                  >
                    {isSettingUpRecovery ? (
                      <>
                        <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> Calculando Polinomios
                        GF(256)...
                      </>
                    ) : (
                      `Configurar Esquema ${threshold}-de-${totalShares}`
                    )}
                  </Button>

                  {/* Guardian Shares Display & Interactive Selection */}
                  {currentPackage && (
                    <div className="pt-4 border-t border-zinc-800/80 space-y-3">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-semibold text-zinc-300">
                          Guardianes Activos (Selecciona al menos {currentPackage.threshold} para
                          simular rescate):
                        </span>
                        <span className="text-emerald-400 font-mono">
                          {selectedSharesForRecovery.length}/{currentPackage.threshold}{' '}
                          seleccionados
                        </span>
                      </div>

                      <div className="space-y-2">
                        {currentPackage.shares.map((share) => {
                          const isSelected = selectedSharesForRecovery.includes(share.shareIndex);
                          return (
                            <div
                              key={share.shareIndex}
                              onClick={() => toggleShareSelection(share.shareIndex)}
                              className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                                isSelected
                                  ? 'bg-emerald-500/10 border-emerald-500 text-white'
                                  : 'bg-zinc-950/60 border-zinc-800 hover:border-zinc-700 text-zinc-400'
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <div
                                  className={`h-6 w-6 rounded-md flex items-center justify-center text-xs font-mono font-bold ${
                                    isSelected
                                      ? 'bg-emerald-500 text-black'
                                      : 'bg-zinc-800 text-zinc-300'
                                  }`}
                                >
                                  {share.shareIndex}
                                </div>
                                <div>
                                  <div className="text-xs font-medium text-white">
                                    {share.guardianAlias}
                                  </div>
                                  <div className="text-[10px] text-zinc-500 font-mono">
                                    Commitment: {share.commitmentHash.slice(0, 20)}...
                                  </div>
                                </div>
                              </div>
                              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-400">
                                {isSelected ? 'Presentado' : 'Hacer Clic para Presentar'}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      <Button
                        onClick={handleExecuteRecovery}
                        disabled={
                          isRecovering ||
                          selectedSharesForRecovery.length < currentPackage.threshold
                        }
                        className="w-full mt-2 bg-zinc-100 hover:bg-white text-black font-semibold"
                      >
                        {isRecovering ? (
                          <>
                            <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> Interpolando
                            Lagrange...
                          </>
                        ) : (
                          `Reconstruir Clave Maestra (${selectedSharesForRecovery.length}/${currentPackage.threshold} Fragmentos)`
                        )}
                      </Button>

                      {/* Recovery Result Verification */}
                      {recoveryResult && (
                        <div
                          className={`p-4 rounded-xl border mt-3 text-xs ${
                            recoveryResult.success
                              ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-300'
                              : 'bg-red-950/40 border-red-500/50 text-red-300'
                          }`}
                        >
                          <div className="font-semibold flex items-center gap-2 mb-1">
                            {recoveryResult.success ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                            ) : (
                              <AlertCircle className="h-4 w-4 text-red-400" />
                            )}
                            {recoveryResult.details}
                          </div>
                          {recoveryResult.reconstructedKeyHex && (
                            <div className="font-mono text-[11px] bg-black/60 p-2 rounded mt-2 break-all text-zinc-300 border border-zinc-800">
                              Clave Reconstruida: {recoveryResult.reconstructedKeyHex}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Right: Technical Explanation */}
            <div className="lg:col-span-5 space-y-6">
              <div className="p-6 rounded-2xl bg-zinc-900/30 border border-zinc-800 space-y-4">
                <div className="flex items-center gap-2 text-emerald-400">
                  <Users className="h-5 w-5" />
                  <h3 className="text-base font-bold text-white">
                    Guardianes Ciegos vs. Bancos Centrales
                  </h3>
                </div>
                <div className="space-y-3 text-xs md:text-sm text-zinc-400 leading-relaxed">
                  <p>
                    <strong className="text-zinc-200">1. Cero Colusión Posible:</strong> Los
                    guardianes solo almacenan un compromiso criptográfico de conocimiento cero. Un
                    atacante necesitaría sobornar a 3 guardianes simultáneamente sin saber quiénes
                    son.
                  </p>
                  <p>
                    <strong className="text-zinc-200">2. Aritmética de Galois GF(256):</strong> La
                    reconstrucción es determinística y matemática. No depende de que exists.global
                    siga existiendo como empresa; el código es un estándar universal que funciona en
                    cualquier entorno.
                  </p>
                  <p>
                    <strong className="text-zinc-200">
                      3. Tranquilidad Mental para Corporaciones:
                    </strong>{' '}
                    Las empresas exigen un protocolo de recuperación ante desastres sin crear
                    puertas traseras gubernamentales. Este esquema resuelve exactamente esa
                    necesidad.
                  </p>
                </div>
                <div className="pt-4 border-t border-zinc-800/80 flex items-center justify-between text-xs font-mono text-zinc-500">
                  <span>Matemática: Lagrange Polynomials</span>
                  <span className="text-emerald-400">Tolerancia a Fallos k/n</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: WEB OF TRUST & SYBIL RESISTANCE WITHOUT BIOMETRICS */}
        {activeTab === 'trust' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-fadeIn">
            {/* Left: Live Humanity Audit Breakdown */}
            <div className="lg:col-span-7 space-y-6">
              <Card className="bg-zinc-900/40 border-zinc-800">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-xl text-white flex items-center gap-2">
                      <ShieldCheck className="h-5 w-5 text-purple-400" />
                      Auditoría Proof-of-Humanity (EigenTrust)
                    </CardTitle>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-purple-500/10 text-purple-400 border border-purple-500/20">
                      Zero-Biometrics
                    </span>
                  </div>
                  <CardDescription className="text-xs text-zinc-400">
                    Convergencia criptográfica multi-vectorial que prueba que eres un humano único
                    sin capturar biometría física invasiva (sin escanear iris ni caras).
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  {/* Gauge Card */}
                  {auditReport && (
                    <div className="p-5 rounded-2xl bg-zinc-950 border border-zinc-800 flex flex-col md:flex-row items-center justify-between gap-6">
                      <div className="text-center md:text-left">
                        <div className="text-xs text-zinc-400 uppercase tracking-wider mb-1 font-mono">
                          Puntaje de Soberanía Humana
                        </div>
                        <div className="text-4xl md:text-5xl font-black text-white flex items-baseline gap-2">
                          <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-400 via-pink-400 to-amber-300">
                            {auditReport.totalScore}
                          </span>
                          <span className="text-lg text-zinc-500 font-normal">/ 100</span>
                        </div>
                        <div className="mt-2 text-xs font-medium text-emerald-400 flex items-center gap-1.5">
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Nivel: {auditReport.confidenceTier}</span>
                        </div>
                      </div>

                      <div className="h-px md:h-16 w-full md:w-px bg-zinc-800"></div>

                      <div className="text-center md:text-right">
                        <div className="text-xs text-zinc-400 uppercase tracking-wider mb-1 font-mono">
                          Resistencia Sybil
                        </div>
                        <div className="text-3xl font-black text-emerald-400 font-mono">
                          {auditReport.sybilResistanceProbability}%
                        </div>
                        <div className="text-[11px] text-zinc-500 mt-1">
                          Imposible de clonar por granjas de bots
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 4 Factor Cards */}
                  {auditReport && (
                    <div className="space-y-3">
                      <div className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">
                        Factores Criptográficos Evaluados
                      </div>

                      {auditReport.factors.map((factor) => (
                        <div
                          key={factor.factorId}
                          className={`p-3.5 rounded-xl border flex items-start justify-between gap-4 ${
                            factor.isVerified
                              ? 'bg-zinc-950/80 border-purple-500/30'
                              : 'bg-zinc-950/40 border-zinc-800/60 opacity-70'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span
                                className={`h-2 w-2 rounded-full ${factor.isVerified ? 'bg-purple-400 animate-pulse' : 'bg-zinc-600'}`}
                              ></span>
                              <h4 className="text-xs font-semibold text-white">{factor.title}</h4>
                            </div>
                            <p className="text-[11px] text-zinc-400">{factor.description}</p>
                            <div className="text-[10px] text-zinc-500 font-mono">
                              Evidencia: {factor.evidenceHash}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <span className="text-xs font-bold font-mono text-purple-300">
                              +{factor.achievedScore} / {factor.maxScore}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Peer Endorsement Action Button */}
                  <div className="pt-2 flex flex-col sm:flex-row gap-3">
                    <Button
                      onClick={handleAddPeer}
                      variant="outline"
                      className="border-purple-500/40 hover:bg-purple-500/10 text-purple-300 text-xs w-full"
                    >
                      <Users className="h-4 w-4 mr-2" /> Añadir Respaldo P2P a la Red (+5 pts)
                    </Button>
                    <Button
                      onClick={refreshAudit}
                      disabled={isAuditing}
                      className="bg-purple-600 hover:bg-purple-700 text-white text-xs shrink-0"
                    >
                      <RefreshCw className={`h-4 w-4 mr-2 ${isAuditing ? 'animate-spin' : ''}`} />{' '}
                      Re-auditar Grafo
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Right: Worldcoin comparison */}
            <div className="lg:col-span-5 space-y-6">
              <div className="p-6 rounded-2xl bg-zinc-900/30 border border-zinc-800 space-y-4">
                <div className="flex items-center gap-2 text-purple-400">
                  <Shield className="h-5 w-5" />
                  <h3 className="text-base font-bold text-white">Por qué superamos a Worldcoin</h3>
                </div>
                <div className="space-y-3 text-xs md:text-sm text-zinc-400 leading-relaxed">
                  <p>
                    <strong className="text-zinc-200">1. Rechazo a los Orbes Biométricos:</strong>{' '}
                    Worldcoin te exige poner tu ojo en una cámara física. Cuando un gobierno prohíbe
                    el orbe por riesgos de biometría, su negocio colapsa.
                  </p>
                  <p>
                    <strong className="text-zinc-200">2. Convergencia Matemática:</strong> Demostrar
                    que tienes un Secure Enclave de hardware activo + un atestado zkTLS de una
                    cuenta con 3 años de antigüedad + 3 respaldos de pares te da una probabilidad de
                    humanidad del 99.8%.
                  </p>
                  <p>
                    <strong className="text-zinc-200">3. 100% Legal bajo GDPR:</strong> No existe
                    ninguna base de datos con información biométrica que pueda ser multada o
                    confiscada por reguladores.
                  </p>
                </div>
                <div className="pt-4 border-t border-zinc-800/80 flex items-center justify-between text-xs font-mono text-zinc-500">
                  <span>Algoritmo: Multi-Factor Web of Trust</span>
                  <span className="text-purple-400">Ético y Descentralizado</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
