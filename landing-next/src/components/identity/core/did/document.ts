import { DIDDocument, VerificationMethod, ServiceEndpoint } from './types';
import { KeyPair } from '../crypto/crypto';

export class DIDDocumentBuilder {
  /**
   * Generates a canonical W3C-compliant DID Document from a KeyPair and optional alias
   */
  public static buildFromKeyPair(keyPair: KeyPair, alias?: string): DIDDocument {
    const did = `did:zk:${keyPair.fingerprint}`;
    const keyId = `${did}#key-1`;

    const verificationMethod: VerificationMethod = {
      id: keyId,
      type: 'Ed25519VerificationKey2020',
      controller: did,
      publicKeyHex: keyPair.publicKeyHex,
    };

    const services: ServiceEndpoint[] = [
      {
        id: `${did}#zk-relay`,
        type: 'ZeroKnowledgeRelayService',
        serviceEndpoint: 'https://relay.exists.global/zk/v1',
        description: 'Decentralized ZK-SNARK witness generation & verification endpoint',
      },
      {
        id: `${did}#identity-hub`,
        type: 'DecentralizedIdentityHub',
        serviceEndpoint: 'https://hub.exists.global/user/' + keyPair.fingerprint,
        description: 'Encrypted Sovereign Storage for Verifiable Credentials',
      },
    ];

    const doc: DIDDocument = {
      '@context': [
        'https://www.w3.org/ns/did/v1',
        'https://w3id.org/security/suites/ed25519-2020/v1',
        'https://schema.exists.global/zk/v1',
      ],
      id: did,
      alsoKnownAs: alias ? [`https://exists.global/@${alias}`] : undefined,
      verificationMethod: [verificationMethod],
      authentication: [keyId],
      assertionMethod: [keyId],
      capabilityInvocation: [keyId],
      capabilityDelegation: [keyId],
      service: services,
      created: new Date(keyPair.createdAt).toISOString(),
      updated: new Date().toISOString(),
      versionId: '1',
    };

    return doc;
  }
}
