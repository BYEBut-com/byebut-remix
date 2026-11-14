/**
 * exists.global - WebAuthn / Passkeys Secure Enclave Types
 * FIDO2 / W3C Web Authentication Level 3
 */

export type BiometricEnclaveType =
  'TouchID' | 'FaceID' | 'WindowsHello' | 'TitanChip' | 'HardwareEnclave';

export interface PasskeyCredential {
  id: string;
  rawIdHex: string;
  alias: string;
  enclaveType: BiometricEnclaveType;
  algorithm: 'ES256' | 'Ed25519';
  publicKeyHex: string;
  did: string;
  hardwareBacked: boolean;
  createdAt: number;
  lastUsedAt?: number;
}

export interface PasskeySignatureResult {
  signatureHex: string;
  authenticatorDataHex: string;
  clientDataJson: string;
  challengeHex: string;
  credentialId: string;
  verified: boolean;
  timestamp: number;
}
