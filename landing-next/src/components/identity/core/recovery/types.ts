/**
 * exists.global - ZK Blind Social Recovery Types
 * Threshold cryptography & Verifiable Secret Sharing (VSS)
 */

export type GuardianType = 'HardwareKey' | 'TrustedPeer' | 'InstitutionalGuardian' | 'OfflineVault';

export interface GuardianShare {
  shareIndex: number;
  shareHex: string;
  commitmentHash: string;
  guardianAlias: string;
  guardianType: GuardianType;
  threshold: number;
  totalShares: number;
}

export interface BlindGuardian {
  id: string;
  alias: string;
  type: GuardianType;
  commitmentHash: string;
  shareIndex: number;
  status: 'Active' | 'Invoked';
  addedAt: number;
}

export interface RecoveryPackage {
  identityDID: string;
  threshold: number;
  totalShares: number;
  commitments: string[];
  shares: GuardianShare[];
  recoveryHash: string;
  createdAt: number;
}

export interface RecoveryResult {
  success: boolean;
  reconstructedKeyHex?: string;
  matchedSharesCount: number;
  thresholdRequired: number;
  details: string;
}
