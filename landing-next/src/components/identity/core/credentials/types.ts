/**
 * W3C Verifiable Credentials Data Model v2.0
 * https://www.w3.org/TR/vc-data-model-2.0/
 */

export interface CredentialSubject {
  id: string; // The holder DID (e.g. did:zk:...)
  [claimKey: string]: unknown;
}

export interface CredentialProof {
  type: 'Ed25519Signature2020' | 'JsonWebSignature2020' | 'ZkProofCircuit2024';
  created: string;
  verificationMethod: string;
  proofPurpose: 'assertionMethod' | 'authentication';
  proofValue?: string;
  jws?: string;
  zkCircuitProof?: {
    protocol: 'Groth16' | 'Bulletproofs';
    pi_a: string[];
    pi_b: string[][];
    pi_c: string[];
    publicSignals: string[];
  };
}

export interface VerifiableCredential {
  '@context': string[];
  id: string;
  type: string[];
  issuer: {
    id: string;
    name?: string;
  };
  issuanceDate: string;
  expirationDate?: string;
  credentialSubject: CredentialSubject;
  proof: CredentialProof;
}

export interface VerificationResult {
  isValid: boolean;
  error?: string;
  verifiedAt: string;
  checks: {
    formatValid: boolean;
    signatureValid: boolean;
    notExpired: boolean;
    issuerTrusted: boolean;
  };
}
