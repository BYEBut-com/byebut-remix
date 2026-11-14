/**
 * W3C DID Core 1.0 Specifications & Data Model
 * https://www.w3.org/TR/did-core/
 */

export interface VerificationMethod {
  id: string;
  type: 'Ed25519VerificationKey2020' | 'JsonWebKey2020';
  controller: string;
  publicKeyHex?: string;
  publicKeyMultibase?: string;
}

export interface ServiceEndpoint {
  id: string;
  type: string;
  serviceEndpoint: string;
  description?: string;
}

export interface DIDDocument {
  '@context': string | string[];
  id: string; // e.g. "did:zk:7f2a1d4c6b8a3c5e"
  alsoKnownAs?: string[];
  verificationMethod: VerificationMethod[];
  authentication: string[]; // references verificationMethod.id
  assertionMethod: string[];
  capabilityInvocation?: string[];
  capabilityDelegation?: string[];
  service?: ServiceEndpoint[];
  created: string; // ISO 8601
  updated?: string;
  versionId?: string;
}

export interface DIDResolutionMetadata {
  contentType?: string;
  error?: 'invalidDid' | 'notFound' | 'representationNotSupported' | 'deactivated';
  retrievedAt: string;
  durationMs: number;
}

export interface DIDDocumentMetadata {
  created: string;
  updated?: string;
  deactivated?: boolean;
  versionId: string;
  canonicalId?: string;
  genesisBlockHash?: string;
  proofProtocol: 'zk-SNARKs-Groth16' | 'Bulletproofs' | 'Ed25519';
}

export interface DIDResolutionResult {
  didDocument: DIDDocument | null;
  didDocumentMetadata: DIDDocumentMetadata | null;
  didResolutionMetadata: DIDResolutionMetadata;
}
