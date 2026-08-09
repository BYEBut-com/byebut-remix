/**
 * QuantumSecurityDashboard - Dashboard para seguridad post-cuántica
 * 
 * Muestra:
 * - Zero-knowledge proofs para compliance
 * - Homomorphic encryption para analytics
 * - Post-quantum keys generation
 */

import { useState } from 'react';
import { Shield, Lock, Eye, EyeOff, Key, Zap, FileCheck, AlertTriangle, Loader2, Download, Upload } from 'lucide-react';
import { useQuantumSecurity } from '../../../hooks/hooks/useQuantumSecurity';
import { motion, AnimatePresence } from 'motion/react';

interface QuantumSecurityDashboardProps {
  userId?: string;
}

export function QuantumSecurityDashboard({ userId }: QuantumSecurityDashboardProps) {
  const {
    zkProofEnabled,
    homomorphicEncryptionEnabled,
    postQuantumReady,
    generateZKProof,
    verifyZKProof,
    encryptForAnalytics,
    analyzeEncrypted,
    generatePostQuantumKeys,
  } = useQuantumSecurity();

  const [activeTab, setActiveTab] = useState<'zk-proofs' | 'homomorphic' | 'post-quantum'>('zk-proofs');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGenerateZKProof = async () => {
    setLoading(true);
    setError(null);
    try {
      const proof = await generateZKProof(
        { userId, screenTimeCompliance: true, timestamp: Date.now() },
        'El usuario cumplió con los límites de pantalla'
      );
      setResult({ type: 'zk-proof', data: proof });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al generar ZK proof');
    } finally {
      setLoading(false);
    }
  };

  const handleEncryptForAnalytics = async () => {
    setLoading(true);
    setError(null);
    try {
      const encrypted = await encryptForAnalytics({
        userId,
        screenTimeData: { daily: 4.5, weekly: 31.5 },
        appUsage: { social: 2.3, entertainment: 3.2 },
      });
      setResult({ type: 'encrypted', data: encrypted });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cifrar datos');
    } finally {
      setLoading(false);
    }
  };

  const handleAnalyzeEncrypted = async () => {
    if (!result || result.type !== 'encrypted') return;
    
    setLoading(true);
    setError(null);
    try {
      const analysis = await analyzeEncrypted(result.data);
      setResult({ type: 'analysis', data: analysis });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al analizar datos cifrados');
    } finally {
      setLoading(false);
    }
  };

  const handleGeneratePostQuantumKeys = async () => {
    setLoading(true);
    setError(null);
    try {
      const keys = await generatePostQuantumKeys();
      setResult({ type: 'keys', data: keys });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al generar claves post-cuánticas');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 rounded-2xl p-6 text-white min-h-[600px]">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="relative">
            <Shield className="w-8 h-8 text-purple-400" />
            <Zap className="w-4 h-4 text-yellow-400 absolute -top-1 -right-1 animate-pulse" />
          </div>
          <div>
            <h2 className="text-xl font-bold">Quantum-Ready Security</h2>
            <p className="text-sm text-gray-400">Seguridad post-cuántica y privacidad zero-knowledge</p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm ${
            zkProofEnabled ? 'bg-green-500/20 text-green-400' : 'bg-gray-500/20 text-gray-400'
          }`}>
            <Eye className="w-4 h-4" />
            ZK Proofs
          </div>
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm ${
            homomorphicEncryptionEnabled ? 'bg-green-500/20 text-green-400' : 'bg-gray-500/20 text-gray-400'
          }`}>
            <Lock className="w-4 h-4" />
            Homomorphic
          </div>
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm ${
            postQuantumReady ? 'bg-green-500/20 text-green-400' : 'bg-gray-500/20 text-gray-400'
          }`}>
            <Key className="w-4 h-4" />
            Post-Quantum
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-red-500/20 border border-red-500/50 rounded-lg p-4 mb-4 flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-red-400" />
          <p className="text-sm">{error}</p>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 mb-6 border-b border-slate-700">
        {[
          { id: 'zk-proofs', label: 'Zero-Knowledge Proofs', icon: Eye },
          { id: 'homomorphic', label: 'Homomorphic Encryption', icon: Lock },
          { id: 'post-quantum', label: 'Post-Quantum Keys', icon: Key },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-medium transition-colors border-b-2 ${
              activeTab === tab.id
                ? 'text-purple-400 border-purple-400'
                : 'text-gray-400 border-transparent hover:text-white'
            }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <AnimatePresence mode="wait">
        {activeTab === 'zk-proofs' && (
          <motion.div
            key="zk-proofs"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
          >
            <div className="bg-slate-800/50 rounded-xl p-6 mb-4">
              <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <Eye className="w-5 h-5 text-purple-400" />
                Zero-Knowledge Proofs
              </h3>
              <p className="text-sm text-gray-400 mb-4">
                Genera pruebas criptográficas que demuestran cumplimiento sin revelar datos sensibles.
              </p>
              
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div className="bg-slate-900/50 rounded-lg p-4">
                  <h4 className="font-medium mb-2">Caso de Uso: Compliance Escolar</h4>
                  <p className="text-xs text-gray-400 mb-3">
                    Demostrar que el hijo cumplió límites de pantalla sin revelar qué apps usó.
                  </p>
                  <button
                    onClick={handleGenerateZKProof}
                    disabled={loading}
                    className="w-full bg-purple-500 hover:bg-purple-600 disabled:bg-purple-500/50 text-white rounded-lg py-2 px-4 text-sm font-medium transition-colors flex items-center justify-center gap-2"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileCheck className="w-4 h-4" />}
                    Generar ZK Proof
                  </button>
                </div>
                
                <div className="bg-slate-900/50 rounded-lg p-4">
                  <h4 className="font-medium mb-2">Beneficio</h4>
                  <ul className="text-xs text-gray-400 space-y-1">
                    <li>✓ Privacidad total de datos</li>
                    <li>✓ Compliance matemáticamente verificable</li>
                    <li>✓ Sin revelar información sensible</li>
                  </ul>
                </div>
              </div>

              {result && result.type === 'zk-proof' && (
                <div className="bg-green-500/20 border border-green-500/50 rounded-lg p-4">
                  <h4 className="font-medium mb-2 text-green-400">ZK Proof Generado</h4>
                  <div className="text-xs space-y-1 text-gray-300">
                    <p><span className="text-gray-500">Proof ID:</span> {result.data.proof}</p>
                    <p><span className="text-gray-500">Timestamp:</span> {result.data.timestamp}</p>
                    <p><span className="text-gray-500">Verification Key:</span> {result.data.verificationKey}</p>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}

        {activeTab === 'homomorphic' && (
          <motion.div
            key="homomorphic"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
          >
            <div className="bg-slate-800/50 rounded-xl p-6 mb-4">
              <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <Lock className="w-5 h-5 text-purple-400" />
                Homomorphic Encryption
              </h3>
              <p className="text-sm text-gray-400 mb-4">
                Cifra datos para que puedan analizarse sin ser desencriptados, manteniendo privacidad total.
              </p>
              
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div className="bg-slate-900/50 rounded-lg p-4">
                  <h4 className="font-medium mb-2">Caso de Uso: Analytics Privados</h4>
                  <p className="text-xs text-gray-400 mb-3">
                    Analizar patrones de uso de empleados sin ver contenido específico.
                  </p>
                  <button
                    onClick={handleEncryptForAnalytics}
                    disabled={loading}
                    className="w-full bg-purple-500 hover:bg-purple-600 disabled:bg-purple-500/50 text-white rounded-lg py-2 px-4 text-sm font-medium transition-colors flex items-center justify-center gap-2"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                    Cifrar Datos
                  </button>
                </div>
                
                <div className="bg-slate-900/50 rounded-lg p-4">
                  <h4 className="font-medium mb-2">Beneficio</h4>
                  <ul className="text-xs text-gray-400 space-y-1">
                    <li>✓ Analytics sin exposición de datos</li>
                    <li>✓ Privacidad matemáticamente garantizada</li>
                    <li>✓ Cumplimiento con regulaciones</li>
                  </ul>
                </div>
              </div>

              {result && result.type === 'encrypted' && (
                <div className="bg-green-500/20 border border-green-500/50 rounded-lg p-4 mb-4">
                  <h4 className="font-medium mb-2 text-green-400">Datos Cifrados</h4>
                  <div className="text-xs space-y-1 text-gray-300">
                    <p><span className="text-gray-500">Algorithm:</span> {result.data.metadata.algorithm}</p>
                    <p><span className="text-gray-500">Key Size:</span> {result.data.metadata.keySize} bits</p>
                  </div>
                  <button
                    onClick={handleAnalyzeEncrypted}
                    disabled={loading}
                    className="mt-3 bg-blue-500 hover:bg-blue-600 disabled:bg-blue-500/50 text-white rounded-lg py-2 px-4 text-sm font-medium transition-colors flex items-center justify-center gap-2"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <EyeOff className="w-4 h-4" />}
                    Analizar Cifrado
                  </button>
                </div>
              )}

              {result && result.type === 'analysis' && (
                <div className="bg-blue-500/20 border border-blue-500/50 rounded-lg p-4">
                  <h4 className="font-medium mb-2 text-blue-400">Análisis Completado (Sin Desencriptar)</h4>
                  <div className="text-xs space-y-1 text-gray-300">
                    <p><span className="text-gray-500">Risk Level:</span> {result.data.riskLevel}</p>
                    <p><span className="text-gray-500">Confidence:</span> {Math.round(result.data.confidence * 100)}%</p>
                    <div className="mt-2">
                      <p className="text-gray-500 mb-1">Insights:</p>
                      <ul className="list-disc list-inside text-gray-300">
                        {result.data.insights.map((insight: string, i: number) => (
                          <li key={i}>{insight}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}

        {activeTab === 'post-quantum' && (
          <motion.div
            key="post-quantum"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
          >
            <div className="bg-slate-800/50 rounded-xl p-6 mb-4">
              <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <Key className="w-5 h-5 text-purple-400" />
                Post-Quantum Cryptography
              </h3>
              <p className="text-sm text-gray-400 mb-4">
                Claves criptográficas resistentes a computación cuántica future-proof.
              </p>
              
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div className="bg-slate-900/50 rounded-lg p-4">
                  <h4 className="font-medium mb-2">Caso de Uso: Future-Proof Security</h4>
                  <p className="text-xs text-gray-400 mb-3">
                    Proteger datos contra ataques cuánticos futuros (2025-2035+).
                  </p>
                  <button
                    onClick={handleGeneratePostQuantumKeys}
                    disabled={loading}
                    className="w-full bg-purple-500 hover:bg-purple-600 disabled:bg-purple-500/50 text-white rounded-lg py-2 px-4 text-sm font-medium transition-colors flex items-center justify-center gap-2"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                    Generar Claves PQ
                  </button>
                </div>
                
                <div className="bg-slate-900/50 rounded-lg p-4">
                  <h4 className="font-medium mb-2">Beneficio</h4>
                  <ul className="text-xs text-gray-400 space-y-1">
                    <li>✓ Protección contra ataques cuánticos</li>
                    <li>✓ Algoritmos: Lattice, Lamport, Hash-based</li>
                    <li>✓ Compatibilidad con sistemas actuales</li>
                  </ul>
                </div>
              </div>

              {result && result.type === 'keys' && (
                <div className="bg-green-500/20 border border-green-500/50 rounded-lg p-4">
                  <h4 className="font-medium mb-2 text-green-400">Claves Post-Cuánticas Generadas</h4>
                  <div className="text-xs space-y-1 text-gray-300">
                    <p><span className="text-gray-500">Key Type:</span> {result.data.keyType}</p>
                    <p><span className="text-gray-500">Timestamp:</span> {result.data.timestamp}</p>
                    <p className="text-gray-500 mt-2">Public Key (truncated):</p>
                    <code className="block bg-slate-900 p-2 rounded text-xs break-all">
                      {result.data.publicKey.substring(0, 50)}...
                    </code>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}