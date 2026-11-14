export type ZKCircuitType =
  'AgeGating' | 'ProofOfHumanity' | 'ResidencyVerification' | 'SybilResistanceNullifier';

export interface ZKProof {
  circuit: ZKCircuitType;
  protocol: 'Groth16-BN254' | 'Bulletproofs';
  pi_a: [string, string];
  pi_b: [[string, string], [string, string]];
  pi_c: [string, string];
  publicSignals: string[];
  nullifierHash?: string;
  commitment: string;
  timestamp: number;
}

export interface ZKVerificationQuery {
  circuit: ZKCircuitType;
  params: Record<string, unknown>;
}

export interface ZKVerificationResult {
  isValid: boolean;
  circuit: ZKCircuitType;
  verifiedAt: string;
  latencyMs: number;
  publicSignals: Record<string, string>;
  details: string;
}
