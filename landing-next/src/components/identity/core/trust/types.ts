/**
 * exists.global - Web of Trust & Proof-of-Humanity Types
 * Biometrics-Free Sybil Resistance Protocol
 */

export type TrustCategory = 'Hardware' | 'WebProof' | 'P2PEndorsement' | 'GenesisTenure';

export interface TrustFactor {
  factorId: string;
  title: string;
  category: TrustCategory;
  maxScore: number;
  achievedScore: number;
  isVerified: boolean;
  evidenceHash: string;
  description: string;
}

export interface HumanityAuditReport {
  totalScore: number;
  maxPossibleScore: number;
  thresholdMet: boolean;
  sybilResistanceProbability: number; // e.g. 99.8%
  confidenceTier:
    'No Verificado' | 'Soberanía Básica' | 'Alta Certeza Humana' | 'Resistencia Institucional';
  factors: TrustFactor[];
  evaluationHash: string;
  timestamp: number;
}
