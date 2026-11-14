import { KeyPair } from './crypto/crypto';
import { DIDDocument } from './did/types';
import { VerifiableCredential } from './credentials/types';
import { PasskeyCredential } from './auth/types';
import { WebProof } from './zktls/types';
import { RecoveryPackage } from './recovery/types';

export interface Persona {
  id: string;
  name: string;
  did: string;
  purpose: 'Professional' | 'Social' | 'Anonymous' | 'Financial';
  createdAt: number;
}

export interface VaultState {
  keyPair: KeyPair | null;
  didDocument: DIDDocument | null;
  credentials: VerifiableCredential[];
  personas: Persona[];
  passkeys: PasskeyCredential[];
  webProofs: WebProof[];
  recoveryPackage: RecoveryPackage | null;
  peerEndorsementsCount: number;
}

export class VaultStorageAdapter {
  private static readonly STORAGE_KEY = 'exists:vault:v1';

  public static load(): VaultState {
    const empty: VaultState = {
      keyPair: null,
      didDocument: null,
      credentials: [],
      personas: [],
      passkeys: [],
      webProofs: [],
      recoveryPackage: null,
      peerEndorsementsCount: 3, // Default bootstrap peer endorsements
    };

    if (typeof window === 'undefined' || !window.localStorage) {
      return empty;
    }

    try {
      const data = window.localStorage.getItem(this.STORAGE_KEY);
      if (!data) return empty;
      const parsed = JSON.parse(data);
      return {
        ...empty,
        ...parsed,
        passkeys: parsed.passkeys || [],
        webProofs: parsed.webProofs || [],
        personas: parsed.personas || [],
        credentials: parsed.credentials || [],
        peerEndorsementsCount:
          typeof parsed.peerEndorsementsCount === 'number' ? parsed.peerEndorsementsCount : 3,
      };
    } catch {
      return empty;
    }
  }

  public static save(state: VaultState): void {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    try {
      window.localStorage.setItem(this.STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }

  public static clear(): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(this.STORAGE_KEY);
    }
  }
}
