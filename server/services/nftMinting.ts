/**
 * ByeBut Backend - Carbon NFT Minting & Yield Service
 *
 * Manages the generation, minting calculations, and yield logic for Carbon NFTs
 * representing verified CO2 avoided through Proof of Disconnection (PoD).
 */

import { logger } from './logger.js';
import { randomInt, randomUUID } from 'crypto';

export type NFTRarity = 'Starter' | 'Standard' | 'Premium' | 'Genesis';
export type CertificationLevel = 'Basic' | 'Silver' | 'Gold' | 'Platinum';

export interface CarbonNFTMetadata {
  name: string;
  description: string;
  image: string;
  external_url: string;
  attributes: Array<{
    trait_type: string;
    value: string | number;
  }>;
  verification: {
    method: string;
    co2Kg: number;
    hoursDisconnected: number;
    energySavedKWh: number;
    devicesCount: number;
    organizationId: string;
    issuedAt: string;
    signature: string;
  };
}

export interface MintCarbonNFTInput {
  userId: string;
  organizationId: string;
  co2Grams: number;
  hoursDisconnected: number;
  devicesCount?: number;
  customName?: string;
}

export interface CarbonNFTItem {
  id: string;
  tokenId: string;
  ownerId: string;
  organizationId: string;
  name: string;
  rarity: NFTRarity;
  certificationLevel: CertificationLevel;
  co2Kg: number;
  energySavedKWh: number;
  hoursDisconnected: number;
  dailyYieldKg: number;
  dailyYieldUSD: number;
  estimatedROI: number;
  purchasePriceUSD: number;
  currentValueUSD: number;
  status: 'active' | 'listed' | 'retired';
  isRetired: boolean;
  metadataUri: string;
  imageUrl: string;
  /** PK del listing en carbon_nft_listings cuando el NFT está en venta
   *  (solo lo puebla NFTMarketplaceService.getListings). Permite al frontend
   *  apuntar a POST /api/v1/nft/listings/:id/buy. */
  listingId?: string;
  createdAt: string;
  retiredAt?: string | null;
}

// Pricing constants
export const CARBON_PRICE_PER_KG_USD = 0.05; // $50 per ton = $0.05 per kg

export class NFTMintingService {
  /**
   * Determine NFT Rarity tier based on CO2 avoided
   */
  public determineRarity(co2Kg: number): NFTRarity {
    if (co2Kg >= 100) return 'Genesis';
    if (co2Kg >= 50) return 'Premium';
    if (co2Kg >= 10) return 'Standard';
    return 'Starter';
  }

  /**
   * Determine Certification Level based on hours disconnected and impact
   */
  public determineCertification(hoursDisconnected: number, co2Kg: number): CertificationLevel {
    if (hoursDisconnected >= 150 && co2Kg >= 50) return 'Platinum';
    if (hoursDisconnected >= 80 && co2Kg >= 25) return 'Gold';
    if (hoursDisconnected >= 30 && co2Kg >= 10) return 'Silver';
    return 'Basic';
  }

  /**
   * Calculate multiplier based on Rarity tier
   */
  public getRarityBoost(rarity: NFTRarity): number {
    switch (rarity) {
      case 'Genesis':
        return 1.5; // +50%
      case 'Premium':
        return 1.25; // +25%
      case 'Standard':
        return 1.1; // +10%
      case 'Starter':
        return 1.0; // Base
    }
  }

  /**
   * Calculate multiplier based on Certification Level
   */
  public getCertificationBoost(cert: CertificationLevel): number {
    switch (cert) {
      case 'Platinum':
        return 1.4;
      case 'Gold':
        return 1.25;
      case 'Silver':
        return 1.1;
      case 'Basic':
        return 1.0;
    }
  }

  /**
   * Calculate daily yield rate for a given Carbon NFT
   */
  public calculateDailyYield(
    co2Kg: number,
    rarity: NFTRarity,
    cert: CertificationLevel
  ): { dailyKg: number; dailyUSD: number; estimatedROI: number } {
    // Base daily yield: 0.1% of base CO2 per day
    const baseDailyKg = co2Kg * 0.001;
    const rarityBoost = this.getRarityBoost(rarity);
    const certBoost = this.getCertificationBoost(cert);

    const dailyKg = Number((baseDailyKg * rarityBoost * certBoost).toFixed(4));
    const dailyUSD = Number((dailyKg * CARBON_PRICE_PER_KG_USD).toFixed(4));

    // Estimated annual ROI %
    const annualUSD = dailyUSD * 365;
    const initialValueUSD = Math.max(co2Kg * CARBON_PRICE_PER_KG_USD * 10, 10);
    const estimatedROI = Math.min(Math.round((annualUSD / initialValueUSD) * 100), 120);

    return { dailyKg, dailyUSD, estimatedROI };
  }

  /**
   * Generate OpenSea / ERC-721 compliant metadata JSON
   */
  public generateMetadata(item: {
    tokenId: string;
    co2Kg: number;
    hoursDisconnected: number;
    energySavedKWh: number;
    rarity: NFTRarity;
    certificationLevel: CertificationLevel;
    organizationId: string;
    imageUrl?: string;
  }): CarbonNFTMetadata {
    const imageUrl = item.imageUrl || `/assets/nft/${item.rarity.toLowerCase()}.png`;

    return {
      name: `ByeBut Carbon Miner #${item.tokenId}`,
      description: `Verified Proof of Disconnection (PoD) Carbon Credit NFT. Represents ${item.co2Kg} kg of CO2 emissions avoided.`,
      image: imageUrl,
      external_url: `https://byebut.com/nft/${item.tokenId}`,
      attributes: [
        { trait_type: 'CO2 Avoided (kg)', value: item.co2Kg },
        { trait_type: 'Energy Saved (kWh)', value: item.energySavedKWh },
        { trait_type: 'Hours Disconnected', value: item.hoursDisconnected },
        { trait_type: 'Rarity', value: item.rarity },
        { trait_type: 'Certification Level', value: item.certificationLevel },
        { trait_type: 'Verification Method', value: 'Proof of Disconnection (IoT + AI)' },
        {
          trait_type: 'Generation',
          value: item.rarity === 'Genesis' ? 'Genesis Gen-1' : 'Standard Gen-1',
        },
      ],
      verification: {
        method: 'Proof of Disconnection (PoD)',
        co2Kg: item.co2Kg,
        hoursDisconnected: item.hoursDisconnected,
        energySavedKWh: item.energySavedKWh,
        devicesCount: 1,
        organizationId: item.organizationId,
        issuedAt: new Date().toISOString(),
        signature: `0x${Buffer.from(`byebut-${item.tokenId}-${Date.now()}`).toString('hex')}`,
      },
    };
  }

  /**
   * Process minting of a Carbon NFT from accumulated CO2 credits
   */
  public async mintFromCredits(input: MintCarbonNFTInput): Promise<CarbonNFTItem> {
    const co2Kg = Number((input.co2Grams / 1000).toFixed(2));
    const energySavedKWh = Number((co2Kg * 2.22).toFixed(2)); // Standard conversion factor
    const rarity = this.determineRarity(co2Kg);
    const certificationLevel = this.determineCertification(input.hoursDisconnected, co2Kg);

    const { dailyKg, dailyUSD, estimatedROI } = this.calculateDailyYield(
      co2Kg,
      rarity,
      certificationLevel
    );
    const tokenId = `${Date.now().toString().slice(-6)}${randomInt(0, 1000)}`;

    const metadata = this.generateMetadata({
      tokenId,
      co2Kg,
      hoursDisconnected: input.hoursDisconnected,
      energySavedKWh,
      rarity,
      certificationLevel,
      organizationId: input.organizationId,
    });

    const nftItem: CarbonNFTItem = {
      id: `nft-${Date.now()}-${randomUUID().replace(/-/g, '').slice(0, 5)}`,
      tokenId,
      ownerId: input.userId,
      organizationId: input.organizationId,
      name: input.customName || `Carbon Miner #${tokenId}`,
      rarity,
      certificationLevel,
      co2Kg,
      energySavedKWh,
      hoursDisconnected: input.hoursDisconnected,
      dailyYieldKg: dailyKg,
      dailyYieldUSD: dailyUSD,
      estimatedROI,
      purchasePriceUSD: Number((co2Kg * CARBON_PRICE_PER_KG_USD * 10).toFixed(2)),
      currentValueUSD: Number((co2Kg * CARBON_PRICE_PER_KG_USD * 12).toFixed(2)),
      status: 'active',
      isRetired: false,
      metadataUri: `ipfs://bafybeicmockcid${tokenId}/metadata.json`,
      imageUrl: `/assets/nft/${rarity.toLowerCase()}.png`,
      createdAt: new Date().toISOString(),
    };

    logger.info(`[NFTMinting] Minted Carbon NFT #${tokenId} for user ${input.userId}`, {
      co2Kg,
      rarity,
      certificationLevel,
    });

    return nftItem;
  }
}

export const nftMintingService = new NFTMintingService();
export default nftMintingService;
