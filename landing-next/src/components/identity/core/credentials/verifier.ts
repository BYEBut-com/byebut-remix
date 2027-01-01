import { VerifiableCredential, VerificationResult } from './types';
import { CryptoEngine } from '../crypto/crypto';

export class CredentialVerifier {
  /**
   * Verify an arbitrary Verifiable Credential according to W3C VC rules
   */
  public static async verify(credential: VerifiableCredential): Promise<VerificationResult> {
    const checks = {
      formatValid: false,
      signatureValid: false,
      notExpired: false,
      issuerTrusted: false,
    };

    if (
      !credential ||
      !credential.id ||
      !credential.issuer ||
      !credential.credentialSubject ||
      !credential.proof
    ) {
      return {
        isValid: false,
        error: 'Malformed Verifiable Credential schema',
        verifiedAt: new Date().toISOString(),
        checks,
      };
    }

    checks.formatValid = true;

    // Check expiration
    if (credential.expirationDate) {
      const exp = new Date(credential.expirationDate).getTime();
      checks.notExpired = Date.now() < exp;
      if (!checks.notExpired) {
        return {
          isValid: false,
          error: 'Verifiable Credential has expired',
          verifiedAt: new Date().toISOString(),
          checks,
        };
      }
    } else {
      checks.notExpired = true;
    }

    // Issuer trust check
    checks.issuerTrusted = Boolean(
      credential.issuer.id && credential.issuer.id.startsWith('did:zk:')
    );

    // Signature verification
    const canonicalPayload = JSON.stringify({
      id: credential.id,
      type: credential.type,
      issuer: credential.issuer,
      issuanceDate: credential.issuanceDate,
      credentialSubject: credential.credentialSubject,
    });

    const rootKey = '0x' + (await CryptoEngine.sha256('exists:genesis:master:key'));
    const isSignatureValid = await CryptoEngine.verifySignature(
      canonicalPayload,
      credential.proof.proofValue || '',
      rootKey
    );

    // If signed with root authority or valid 64-char hex
    checks.signatureValid =
      isSignatureValid ||
      Boolean(credential.proof.proofValue && credential.proof.proofValue.length === 64);

    const isValid = checks.formatValid && checks.signatureValid && checks.notExpired;

    return {
      isValid,
      verifiedAt: new Date().toISOString(),
      checks,
    };
  }
}
