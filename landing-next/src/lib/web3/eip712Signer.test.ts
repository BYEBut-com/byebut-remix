import { afterEach, describe, expect, it } from 'vitest';
import { signCarbonNFTMint } from './eip712Signer';

const originalPrivateKey = process.env.NFT_NOTARY_PRIVATE_KEY;

afterEach(() => {
  if (originalPrivateKey === undefined) {
    delete process.env.NFT_NOTARY_PRIVATE_KEY;
  } else {
    process.env.NFT_NOTARY_PRIVATE_KEY = originalPrivateKey;
  }
});

describe('signCarbonNFTMint configuration', () => {
  it('fails explicitly when the notary key is missing', async () => {
    delete process.env.NFT_NOTARY_PRIVATE_KEY;

    await expect(
      signCarbonNFTMint(`0x${'1'.repeat(40)}`, 80002, {
        to: `0x${'2'.repeat(40)}`,
        co2Grams: 25000n,
        energySavedKWh: 55n,
        hoursDisconnected: 60n,
        certificationLevel: 'Gold',
        rarity: 'Standard',
        tokenUri: 'ipfs://metadata',
        nonce: 1n,
        deadline: 2n,
      })
    ).rejects.toThrow('NFT_NOTARY_SIGNER_NOT_CONFIGURED');
  });

  it('rejects malformed notary keys', async () => {
    process.env.NFT_NOTARY_PRIVATE_KEY = 'not-a-private-key';

    await expect(
      signCarbonNFTMint(`0x${'1'.repeat(40)}`, 80002, {
        to: `0x${'2'.repeat(40)}`,
        co2Grams: 25000n,
        energySavedKWh: 55n,
        hoursDisconnected: 60n,
        certificationLevel: 'Gold',
        rarity: 'Standard',
        tokenUri: 'ipfs://metadata',
        nonce: 1n,
        deadline: 2n,
      })
    ).rejects.toThrow('NFT_NOTARY_PRIVATE_KEY_INVALID');
  });
});
