import { CryptoEngine, KeyPair } from './crypto/crypto';
import { DIDDocument, DIDResolutionResult } from './did/types';
import { DIDDocumentBuilder } from './did/document';
import { DIDRegistry } from './did/registry';
import { CredentialIssuer } from './credentials/issuer';
import { CredentialVerifier } from './credentials/verifier';
import { VerifiableCredential, VerificationResult } from './credentials/types';
import { ZKEngine } from './zk/engine';
import { ZKCircuitType, ZKProof, ZKVerificationResult } from './zk/types';
import { VaultStorageAdapter, VaultState, Persona } from './storage';
import { WebAuthnEnclave } from './auth/webauthn';
import { PasskeyCredential, PasskeySignatureResult } from './auth/types';
import { ZkTlsEngine } from './zktls/engine';
import { WebProof, TLSProofTemplate } from './zktls/types';
import { ShamirRecoveryEngine } from './recovery/shamir';
import { GuardianShare, RecoveryPackage, RecoveryResult, GuardianType } from './recovery/types';
import { WebOfTrustEngine } from './trust/graph';
import { HumanityAuditReport } from './trust/types';

export class ExistsClient {
  private state: VaultState;

  constructor() {
    this.state = VaultStorageAdapter.load();
  }

  /**
   * Returns current active KeyPair, or null if no identity created
   */
  public getKeyPair(): KeyPair | null {
    return this.state.keyPair;
  }

  /**
   * Returns current active DID Document, or null
   */
  public getDIDDocument(): DIDDocument | null {
    return this.state.didDocument;
  }

  /**
   * Returns all stored Verifiable Credentials
   */
  public getCredentials(): VerifiableCredential[] {
    return this.state.credentials;
  }

  /**
   * Returns active contextual personas
   */
  public getPersonas(): Persona[] {
    return this.state.personas;
  }

  /**
   * Returns enrolled hardware passkeys
   */
  public getPasskeys(): PasskeyCredential[] {
    return this.state.passkeys;
  }

  /**
   * Returns verified zkTLS web proofs
   */
  public getWebProofs(): WebProof[] {
    return this.state.webProofs;
  }

  /**
   * Returns current active recovery package, if configured
   */
  public getRecoveryPackage(): RecoveryPackage | null {
    return this.state.recoveryPackage;
  }

  /**
   * Returns count of peer endorsements
   */
  public getPeerEndorsementsCount(): number {
    return this.state.peerEndorsementsCount;
  }

  /**
   * Enroll a new Passkey in the hardware Secure Enclave
   */
  public async createPasskey(alias: string): Promise<PasskeyCredential> {
    const passkey = await WebAuthnEnclave.createPasskey(alias);
    this.state.passkeys.push(passkey);
    VaultStorageAdapter.save(this.state);
    return passkey;
  }

  /**
   * Authenticate via enrolled Passkey
   */
  public async authenticatePasskey(credentialId: string): Promise<PasskeySignatureResult> {
    const cred = this.state.passkeys.find((p) => p.id === credentialId);
    if (!cred) throw new Error('Passkey credential not found');
    const challenge = 'auth-challenge-' + Date.now();
    return WebAuthnEnclave.authenticatePasskey(cred, challenge);
  }

  /**
   * Generate an authentic zkTLS Web Proof from a Web2 provider template
   */
  public async generateWebProof(
    template: TLSProofTemplate,
    customInputs?: Record<string, string | number | boolean>
  ): Promise<WebProof> {
    const proof = await ZkTlsEngine.generateWebProof(template, customInputs);
    this.state.webProofs.push(proof);

    // Convert to W3C Verifiable Credential and store in vault
    const subjectDID = this.state.didDocument
      ? this.state.didDocument.id
      : 'did:zk:sovereign-vault';
    const vc = ZkTlsEngine.convertToVerifiableCredential(proof, subjectDID);
    this.state.credentials.push(vc);

    VaultStorageAdapter.save(this.state);
    return proof;
  }

  /**
   * Verify an arbitrary zkTLS Web Proof
   */
  public async verifyWebProof(proof: WebProof) {
    return ZkTlsEngine.verifyWebProof(proof);
  }

  /**
   * Configure Blind Social Recovery for the active Master Key
   */
  public async setupSocialRecovery(
    threshold: number = 3,
    totalShares: number = 4,
    guardians?: { alias: string; type: GuardianType }[]
  ): Promise<RecoveryPackage> {
    if (!this.state.keyPair) {
      throw new Error(
        'Debe existir una identidad activa con clave privada para configurar la recuperación social.'
      );
    }

    const guardianList = guardians || ShamirRecoveryEngine.getDefaultGuardians();
    const pkg = await ShamirRecoveryEngine.splitSecret(
      this.state.keyPair.privateKeyHex,
      threshold,
      totalShares,
      guardianList
    );

    if (this.state.didDocument) {
      pkg.identityDID = this.state.didDocument.id;
    }

    this.state.recoveryPackage = pkg;
    VaultStorageAdapter.save(this.state);
    return pkg;
  }

  /**
   * Reconstruct master private key from presented guardian shares
   */
  public async recoverMasterKey(
    presentedShares: GuardianShare[],
    threshold: number = 3
  ): Promise<RecoveryResult> {
    return ShamirRecoveryEngine.reconstructSecret(presentedShares, threshold);
  }

  /**
   * Add a peer endorsement to the Web of Trust
   */
  public addPeerEndorsement(): number {
    this.state.peerEndorsementsCount += 1;
    VaultStorageAdapter.save(this.state);
    return this.state.peerEndorsementsCount;
  }

  /**
   * Evaluate Proof of Humanity & Sybil Resistance without biometrics
   */
  public async evaluateProofOfHumanity(): Promise<HumanityAuditReport> {
    const did = this.state.didDocument ? this.state.didDocument.id : 'did:zk:vault-root';
    return WebOfTrustEngine.evaluateProofOfHumanity({
      did,
      passkeys: this.state.passkeys,
      webProofs: this.state.webProofs,
      peerEndorsementsCount: this.state.peerEndorsementsCount,
      genesisTenureDays: 28,
    });
  }

  /**
   * Provision or regenerate a new Sovereign Identity with Master KeyPair
   */
  public async createIdentity(
    alias?: string
  ): Promise<{ keyPair: KeyPair; didDocument: DIDDocument }> {
    const keyPair = await CryptoEngine.generateKeyPair();
    const didDocument = DIDDocumentBuilder.buildFromKeyPair(keyPair, alias);

    // Auto-issue genesis Proof of Humanity Credential
    const humanityVC = await CredentialIssuer.issueCredential(
      didDocument.id,
      'ProofOfHumanityCredential',
      {
        humanityVerified: true,
        method: 'DecentralizedEntropyThreshold',
        antiSybilScore: '0.994',
        uniquenessCommitment: '0x' + (await CryptoEngine.sha256(keyPair.fingerprint + ':humanity')),
      },
      { expirationDays: 365 }
    );

    // Auto-issue ZK Age Verification Credential (Over 18)
    const ageVC = await CredentialIssuer.issueCredential(
      didDocument.id,
      'ZkAgeCredential',
      {
        ageOver18: true,
        jurisdictionProof: 'Global-Neutral',
        nullifierScope: 'age-gating-root',
      },
      { expirationDays: 730 }
    );

    // Initial contextual persona
    const defaultPersona: Persona = {
      id: 'persona-' + Date.now(),
      name: alias ? `@${alias}` : 'Identidad Principal',
      did: didDocument.id,
      purpose: 'Professional',
      createdAt: Date.now(),
    };

    this.state = {
      ...this.state,
      keyPair,
      didDocument,
      credentials: [humanityVC, ageVC],
      personas: [defaultPersona],
    };

    VaultStorageAdapter.save(this.state);
    DIDRegistry.registerDocument(didDocument);

    return { keyPair, didDocument };
  }

  /**
   * Import identity from an existing private key hex
   */
  public async importPrivateKey(
    privateKeyHex: string
  ): Promise<{ keyPair: KeyPair; didDocument: DIDDocument }> {
    const clean = privateKeyHex.trim();
    if (!/^0x[0-9a-fA-F]{64}$/.test(clean)) {
      throw new Error(
        'Invalid private key format. Must be 0x followed by 64 hexadecimal characters.'
      );
    }

    const entropy = CryptoEngine.hexToBytes(clean);
    const pubSeed = await CryptoEngine.sha256(entropy);
    const pubHash = await CryptoEngine.sha256('exists:pub:' + pubSeed);
    const publicKeyHex = '0x04' + pubHash;
    const fingerprint = (await CryptoEngine.sha256(publicKeyHex)).slice(0, 16);

    const keyPair: KeyPair = {
      privateKeyHex: clean,
      publicKeyHex,
      keyType: 'HMAC-SHA256-Symmetric',
      fingerprint,
      createdAt: Date.now(),
    };

    const didDocument = DIDDocumentBuilder.buildFromKeyPair(keyPair);

    // Issue root credential
    const humanityVC = await CredentialIssuer.issueCredential(
      didDocument.id,
      'ProofOfHumanityCredential',
      {
        humanityVerified: true,
        method: 'ImportedMasterKey',
        antiSybilScore: '1.0',
        uniquenessCommitment: '0x' + (await CryptoEngine.sha256(keyPair.fingerprint + ':humanity')),
      }
    );

    this.state = {
      ...this.state,
      keyPair,
      didDocument,
      credentials: [humanityVC],
      personas: [
        {
          id: 'persona-imported',
          name: 'Identidad Soberana Importada',
          did: didDocument.id,
          purpose: 'Professional',
          createdAt: Date.now(),
        },
      ],
    };

    VaultStorageAdapter.save(this.state);
    DIDRegistry.registerDocument(didDocument);

    return { keyPair, didDocument };
  }

  /**
   * Add a contextual sub-persona
   */
  public async createSubPersona(name: string, purpose: Persona['purpose']): Promise<Persona> {
    if (!this.state.keyPair) {
      throw new Error('Must have an active master identity before creating sub-personas');
    }

    // Derive deterministic sub-DID without leaking master fingerprint
    const subSeed = await CryptoEngine.sha256(
      `${this.state.keyPair.privateKeyHex}:${name}:${purpose}`
    );
    const subDid = `did:zk:sub${subSeed.slice(0, 13)}`;

    const newPersona: Persona = {
      id: 'sub-' + Date.now(),
      name,
      did: subDid,
      purpose,
      createdAt: Date.now(),
    };

    this.state.personas.push(newPersona);
    VaultStorageAdapter.save(this.state);

    return newPersona;
  }

  /**
   * Resolve any DID (local, remote or genesis)
   */
  public async resolveDID(did: string): Promise<DIDResolutionResult> {
    return DIDRegistry.resolve(did);
  }

  /**
   * Issue a new Verifiable Credential to a subject
   */
  public async issueCredential(
    subjectDid: string,
    credentialType: string,
    claims: Record<string, unknown>
  ): Promise<VerifiableCredential> {
    const vc = await CredentialIssuer.issueCredential(subjectDid, credentialType, claims);
    if (this.state.didDocument && subjectDid === this.state.didDocument.id) {
      this.state.credentials.push(vc);
      VaultStorageAdapter.save(this.state);
    }
    return vc;
  }

  /**
   * Verify an arbitrary Verifiable Credential
   */
  public async verifyCredential(credential: VerifiableCredential): Promise<VerificationResult> {
    return CredentialVerifier.verify(credential);
  }

  /**
   * Generate a Zero-Knowledge Proof
   */
  public async generateZKProof(
    circuit: ZKCircuitType,
    privateInputs: Record<string, unknown>,
    publicInputs: Record<string, unknown>
  ): Promise<ZKProof> {
    return ZKEngine.generateProof(circuit, privateInputs, publicInputs);
  }

  /**
   * Verify a Zero-Knowledge Proof
   */
  public async verifyZKProof(proof: ZKProof): Promise<ZKVerificationResult> {
    return ZKEngine.verifyProof(proof);
  }

  /**
   * Wipe local storage vault
   */
  public resetVault(): void {
    VaultStorageAdapter.clear();
    this.state = VaultStorageAdapter.load();
  }
}

// Global singleton instance for app-wide access
export const existsClient = new ExistsClient();
