import { VerifiableCredential, CredentialSubject, CredentialProof } from './types';
import { CryptoEngine } from '../crypto/crypto';

export class CredentialIssuer {
  public static readonly ROOT_ISSUER_DID = 'did:zk:00000000genesisroot';
  public static readonly ROOT_ISSUER_NAME = 'exists.global Protocol Authority';

  /**
   * Issues a signed Verifiable Credential conforming to W3C VC 2.0
   */
  public static async issueCredential(
    subjectDid: string,
    credentialType: string,
    claims: Record<string, unknown>,
    options?: {
      issuerDid?: string;
      issuerName?: string;
      issuerPrivateKeyHex?: string;
      expirationDays?: number;
    }
  ): Promise<VerifiableCredential> {
    const issuerDid = options?.issuerDid || this.ROOT_ISSUER_DID;
    const issuerName = options?.issuerName || this.ROOT_ISSUER_NAME;
    const privateKey =
      options?.issuerPrivateKeyHex ||
      '0x' + (await CryptoEngine.sha256('exists:genesis:master:key'));

    const issuanceDate = new Date().toISOString();
    const expirationDate = options?.expirationDays
      ? new Date(Date.now() + options.expirationDays * 86400000).toISOString()
      : undefined;

    const id = `urn:uuid:${CryptoEngine.fastHash(subjectDid + credentialType + issuanceDate)}`;

    const subject: CredentialSubject = {
      id: subjectDid,
      ...claims,
    };

    // Serialize payload to authenticate
    const canonicalPayload = JSON.stringify({
      id,
      type: ['VerifiableCredential', credentialType],
      issuer: { id: issuerDid, name: issuerName },
      issuanceDate,
      credentialSubject: subject,
    });

    const signature = await CryptoEngine.signPayload(canonicalPayload, privateKey);

    const proof: CredentialProof = {
      type: 'Ed25519Signature2020',
      created: issuanceDate,
      verificationMethod: `${issuerDid}#key-1`,
      proofPurpose: 'assertionMethod',
      proofValue: signature,
    };

    return {
      '@context': [
        'https://www.w3.org/2018/credentials/v1',
        'https://schema.exists.global/credentials/v1',
      ],
      id,
      type: ['VerifiableCredential', credentialType],
      issuer: {
        id: issuerDid,
        name: issuerName,
      },
      issuanceDate,
      expirationDate,
      credentialSubject: subject,
      proof,
    };
  }
}
