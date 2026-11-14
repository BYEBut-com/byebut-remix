/**
 * exists.global - zkTLS / Web Proofs Protocol Types
 * Transport Layer Security (TLS 1.3) Zero-Knowledge Attestations
 */

export type TLSDataProvider =
  'GitHub' | 'Banking' | 'Academic' | 'DomainEmail' | 'GovernmentPortal';

export interface TLSNotarySession {
  sessionId: string;
  serverDomain: string;
  tlsVersion: 'TLS 1.3' | 'TLS 1.2';
  cipherSuite: 'TLS_AES_256_GCM_SHA384' | 'TLS_CHACHA20_POLY1305_SHA256';
  notaryPublicKey: string;
  transcriptHash: string;
  timestamp: number;
}

export interface RedactedField {
  keyPath: string;
  maskedLength: number;
  label: string;
}

export interface WebProof {
  proofId: string;
  provider: TLSDataProvider;
  endpoint: string;
  notarySession: TLSNotarySession;
  publicAssertions: Record<string, string | number | boolean>;
  redactedFields: RedactedField[];
  proofCommitment: string;
  notarySignature: string;
  verified: boolean;
  generatedAt: number;
}

export interface TLSProofTemplate {
  provider: TLSDataProvider;
  name: string;
  description: string;
  endpoint: string;
  targetClaim: string;
  samplePublicAssertion: Record<string, string | number | boolean>;
  sampleRedactedKeys: string[];
}
