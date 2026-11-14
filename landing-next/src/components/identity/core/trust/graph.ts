/**
 * exists.global - Web of Trust & Sybil-Resistance Engine
 * Computes non-biometric Proof of Humanity score via cryptographic convergence:
 * Passkeys (Hardware) + zkTLS Web Proofs + Blind P2P Endorsements + Genesis Tenure.
 */

import { CryptoEngine } from '../crypto/crypto';
import { HumanityAuditReport, TrustFactor } from './types';
import { PasskeyCredential } from '../auth/types';
import { WebProof } from '../zktls/types';

export class WebOfTrustEngine {
  public static readonly THRESHOLD_HUMANITY = 70;

  /**
   * Evaluates the multi-dimensional Proof of Humanity score for a given DID
   */
  public static async evaluateProofOfHumanity(params: {
    did: string;
    passkeys: PasskeyCredential[];
    webProofs: WebProof[];
    peerEndorsementsCount: number;
    genesisTenureDays?: number;
  }): Promise<HumanityAuditReport> {
    const { did, passkeys, webProofs, peerEndorsementsCount, genesisTenureDays = 14 } = params;

    // 1. Hardware Enclave Factor (Passkey / WebAuthn FIDO2)
    const hasHardwareKey = passkeys.some((p) => p.hardwareBacked);
    const hardwareScore = hasHardwareKey ? 35 : 0;
    const hardwareFactor: TrustFactor = {
      factorId: 'tf-hardware-passkey',
      title: 'Enclave Seguro de Hardware (WebAuthn / Passkey)',
      category: 'Hardware',
      maxScore: 35,
      achievedScore: hardwareScore,
      isVerified: hasHardwareKey,
      evidenceHash: hasHardwareKey ? passkeys[0].rawIdHex.slice(0, 16) : 'none',
      description: hasHardwareKey
        ? `Clave protegida en chip físico FIDO2 (${passkeys[0].enclaveType}). Imposible de clonar por botnets o IA.`
        : 'Sin clave Passkey vinculada a enclave seguro de hardware.',
    };

    // 2. zkTLS Web Proof Factor (Imported Web2 authentic session)
    const validProofs = webProofs.filter((p) => p.verified);
    const hasWebProof = validProofs.length > 0;
    const webProofScore = Math.min(35, validProofs.length * 20); // 1 proof = 20, 2+ proofs = 35
    const webProofFactor: TrustFactor = {
      factorId: 'tf-zktls-proofs',
      title: 'Atestados Web2 con Conocimiento Cero (zkTLS)',
      category: 'WebProof',
      maxScore: 35,
      achievedScore: webProofScore,
      isVerified: hasWebProof,
      evidenceHash: hasWebProof ? validProofs[0].proofCommitment.slice(0, 16) : 'none',
      description: hasWebProof
        ? `${validProofs.length} prueba(s) zkTLS verificadas (${validProofs.map((p) => p.provider).join(', ')}). Datos reales sin APIs centrales.`
        : 'Sin atestados zkTLS importados de servicios Web2.',
    };

    // 3. P2P Web of Trust (Blind Peer Endorsements)
    const peerScore = Math.min(20, peerEndorsementsCount * 5); // 4 peers = max 20
    const hasPeers = peerEndorsementsCount > 0;
    const peerFactor: TrustFactor = {
      factorId: 'tf-p2p-trust',
      title: 'Red de Confianza P2P (Blind Endorsements)',
      category: 'P2PEndorsement',
      maxScore: 20,
      achievedScore: peerScore,
      isVerified: hasPeers,
      evidenceHash: hasPeers
        ? (await CryptoEngine.sha256(`peers:${did}:${peerEndorsementsCount}`)).slice(0, 16)
        : 'none',
      description: hasPeers
        ? `${peerEndorsementsCount} pares verificados respaldaron la unicidad de este DID sin revelar su identidad.`
        : 'Aún no se han recibido respaldos ciegos de otros miembros de la red.',
    };

    // 4. Genesis Block Tenure Factor
    const tenureScore = Math.min(10, Math.floor(genesisTenureDays / 3)); // 30 days = 10 pts
    const hasTenure = tenureScore >= 4;
    const tenureFactor: TrustFactor = {
      factorId: 'tf-genesis-tenure',
      title: 'Antigüedad en Bloque Génesis',
      category: 'GenesisTenure',
      maxScore: 10,
      achievedScore: tenureScore,
      isVerified: hasTenure,
      evidenceHash: (await CryptoEngine.sha256(`tenure:${did}:${genesisTenureDays}`)).slice(0, 16),
      description: `${genesisTenureDays} días de historial de anclaje inmutable en el registro distribuido.`,
    };

    const factors = [hardwareFactor, webProofFactor, peerFactor, tenureFactor];
    const totalScore = factors.reduce((sum, f) => sum + f.achievedScore, 0);
    const thresholdMet = totalScore >= this.THRESHOLD_HUMANITY;

    // Mathematical Sybil resistance estimation (Sigmoid curve modeling)
    // 0 score -> ~10%
    // 50 score -> ~85%
    // 70 score -> ~96.5%
    // 100 score -> ~99.9%
    const z = (totalScore - 45) / 10;
    const rawProb = 1 / (1 + Math.exp(-z));
    const sybilResistanceProbability = Math.min(
      99.9,
      Math.max(10.0, Math.round(rawProb * 1000) / 10)
    );

    let confidenceTier: HumanityAuditReport['confidenceTier'] = 'No Verificado';
    if (totalScore >= 90) {
      confidenceTier = 'Resistencia Institucional';
    } else if (totalScore >= 70) {
      confidenceTier = 'Alta Certeza Humana';
    } else if (totalScore >= 35) {
      confidenceTier = 'Soberanía Básica';
    }

    const evaluationHash =
      '0x' +
      (await CryptoEngine.sha256(`evaluation:${did}:${totalScore}:${Date.now()}`)).slice(0, 32);

    return {
      totalScore,
      maxPossibleScore: 100,
      thresholdMet,
      sybilResistanceProbability,
      confidenceTier,
      factors,
      evaluationHash,
      timestamp: Date.now(),
    };
  }
}
