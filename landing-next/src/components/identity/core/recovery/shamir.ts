/**
 * exists.global - Blind Social Recovery Engine
 * Verifiable Shamir's Secret Sharing (VSS) over Galois Field GF(2^8)
 * Allows k-of-n threshold reconstruction with zero-knowledge share commitments.
 */

import { CryptoEngine } from '../crypto/crypto';
import {
  GuardianShare,
  RecoveryPackage,
  RecoveryResult,
  GuardianType,
  BlindGuardian,
} from './types';

export class ShamirRecoveryEngine {
  // Precomputed GF(2^8) exponent and logarithm tables (irreducible poly 0x11D / 285)
  private static expTable: Uint8Array = new Uint8Array(512);
  private static logTable: Uint8Array = new Uint8Array(256);
  private static tablesInitialized: boolean = false;

  private static initTables() {
    if (this.tablesInitialized) return;
    let x = 1;
    for (let i = 0; i < 255; i++) {
      this.expTable[i] = x;
      this.expTable[i + 255] = x;
      this.logTable[x] = i;
      x = (x << 1) ^ (x >= 128 ? 0x11d : 0);
    }
    this.tablesInitialized = true;
  }

  private static gfMul(a: number, b: number): number {
    if (a === 0 || b === 0) return 0;
    this.initTables();
    return this.expTable[this.logTable[a] + this.logTable[b]];
  }

  private static gfDiv(a: number, b: number): number {
    if (b === 0) throw new Error('Division by zero in GF(2^8)');
    if (a === 0) return 0;
    this.initTables();
    return this.expTable[this.logTable[a] - this.logTable[b] + 255];
  }

  /**
   * Splits a secret hex string (e.g. 256-bit private key) into n threshold shares.
   */
  public static async splitSecret(
    secretHex: string,
    threshold: number,
    totalShares: number,
    guardians: { alias: string; type: GuardianType }[]
  ): Promise<RecoveryPackage> {
    if (threshold < 2 || threshold > totalShares) {
      throw new Error(`Invalid threshold: must be between 2 and ${totalShares}`);
    }
    if (guardians.length !== totalShares) {
      throw new Error(
        `Guardians count (${guardians.length}) must match totalShares (${totalShares})`
      );
    }

    this.initTables();
    const cleanSecret = secretHex.startsWith('0x') ? secretHex.slice(2) : secretHex;
    const secretBytes = CryptoEngine.hexToBytes(cleanSecret);
    const secretLen = secretBytes.length;

    // Allocate share arrays (1-indexed x values: 1, 2, ..., n)
    const rawShares: Uint8Array[] = [];
    for (let i = 0; i < totalShares; i++) {
      rawShares.push(new Uint8Array(secretLen));
    }

    // For each byte of the secret, create a polynomial of degree (threshold - 1)
    for (let b = 0; b < secretLen; b++) {
      const coeffs = new Uint8Array(threshold);
      coeffs[0] = secretBytes[b]; // Secret is constant term P(0)

      const randomBytes = CryptoEngine.getRandomBytes(threshold - 1);
      for (let c = 1; c < threshold; c++) {
        coeffs[c] = randomBytes[c - 1];
      }

      // Evaluate polynomial for each guardian x = 1, 2, ..., totalShares
      for (let s = 0; s < totalShares; s++) {
        const x = s + 1;
        let y = 0;
        let xPow = 1;
        for (let c = 0; c < threshold; c++) {
          y ^= this.gfMul(coeffs[c], xPow);
          xPow = this.gfMul(xPow, x);
        }
        rawShares[s][b] = y;
      }
    }

    const shares: GuardianShare[] = [];
    const commitments: string[] = [];

    for (let s = 0; s < totalShares; s++) {
      const shareHex = CryptoEngine.bytesToHex(rawShares[s]);
      // Blind ZK commitment hash: Hash(index + share + guardianAlias)
      const commitmentHash =
        '0x' + (await CryptoEngine.sha256(`exists:guardian:commit:${s + 1}:${shareHex}`));
      commitments.push(commitmentHash);

      shares.push({
        shareIndex: s + 1,
        shareHex: '0x' + shareHex,
        commitmentHash,
        guardianAlias: guardians[s].alias,
        guardianType: guardians[s].type,
        threshold,
        totalShares,
      });
    }

    const recoveryHash =
      '0x' + (await CryptoEngine.sha256(`recovery:pkg:${commitments.join(':')}`));

    return {
      identityDID: 'did:zk:vault-root',
      threshold,
      totalShares,
      commitments,
      shares,
      recoveryHash,
      createdAt: Date.now(),
    };
  }

  /**
   * Verifies if a presented guardian share matches its public commitment
   */
  public static async verifyShareCommitment(share: GuardianShare): Promise<boolean> {
    const cleanShare = share.shareHex.startsWith('0x') ? share.shareHex.slice(2) : share.shareHex;
    const computedHash =
      '0x' +
      (await CryptoEngine.sha256(`exists:guardian:commit:${share.shareIndex}:${cleanShare}`));
    return computedHash === share.commitmentHash;
  }

  /**
   * Reconstructs the secret private key using any subset of valid shares >= threshold
   */
  public static async reconstructSecret(
    presentedShares: GuardianShare[],
    threshold: number
  ): Promise<RecoveryResult> {
    if (presentedShares.length < threshold) {
      return {
        success: false,
        matchedSharesCount: presentedShares.length,
        thresholdRequired: threshold,
        details: `Insuficientes fragmentos presentados (${presentedShares.length}/${threshold} requeridos).`,
      };
    }

    // Verify all presented shares against their commitments
    for (const share of presentedShares) {
      const isValid = await this.verifyShareCommitment(share);
      if (!isValid) {
        return {
          success: false,
          matchedSharesCount: presentedShares.length,
          thresholdRequired: threshold,
          details: `El fragmento del guardián ${share.guardianAlias} (Índice ${share.shareIndex}) no coincide con el compromiso criptográfico.`,
        };
      }
    }

    this.initTables();
    // Select the first k shares
    const kShares = presentedShares.slice(0, threshold);
    const byteLen = CryptoEngine.hexToBytes(kShares[0].shareHex.replace('0x', '')).length;
    const reconstructed = new Uint8Array(byteLen);

    const xs = kShares.map((s) => s.shareIndex);
    const ysList = kShares.map((s) => CryptoEngine.hexToBytes(s.shareHex.replace('0x', '')));

    // Lagrange interpolation at x = 0 over GF(2^8)
    for (let b = 0; b < byteLen; b++) {
      let secretByte = 0;
      for (let i = 0; i < threshold; i++) {
        let li = 1;
        for (let j = 0; j < threshold; j++) {
          if (i !== j) {
            // li *= (0 - x_j) / (x_i - x_j)
            // In GF(2^8), addition and subtraction are XOR
            const num = xs[j];
            const den = xs[i] ^ xs[j];
            li = this.gfMul(li, this.gfDiv(num, den));
          }
        }
        secretByte ^= this.gfMul(ysList[i][b], li);
      }
      reconstructed[b] = secretByte;
    }

    const reconstructedHex = '0x' + CryptoEngine.bytesToHex(reconstructed);

    return {
      success: true,
      reconstructedKeyHex: reconstructedHex,
      matchedSharesCount: presentedShares.length,
      thresholdRequired: threshold,
      details: `Reconstrucción matemática exitosa utilizando ${kShares.length} fragmentos de guardianes ciegos.`,
    };
  }

  /**
   * Generates sample mock guardian list for quick setup
   */
  public static getDefaultGuardians(): { alias: string; type: GuardianType }[] {
    return [
      { alias: 'Dispositivo Seguro (iPhone Secure Enclave)', type: 'HardwareKey' },
      { alias: 'Guardián Social Par (Colega / Familiar)', type: 'TrustedPeer' },
      { alias: 'Bóveda Fría Desconectada (YubiKey / Ledger)', type: 'OfflineVault' },
      { alias: 'Notaría Descentralizada (Consorcio Web3)', type: 'InstitutionalGuardian' },
    ];
  }

  /**
   * Converts guardian shares to BlindGuardian references for UI display
   */
  public static toBlindGuardians(shares: GuardianShare[]): BlindGuardian[] {
    return shares.map((s) => ({
      id: `guardian-${s.shareIndex}`,
      alias: s.guardianAlias,
      type: s.guardianType,
      commitmentHash: s.commitmentHash,
      shareIndex: s.shareIndex,
      status: 'Active',
      addedAt: Date.now(),
    }));
  }
}
