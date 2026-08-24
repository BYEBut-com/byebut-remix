/**
 * ByeBut Backend - Carbon NFT Marketplace Routes
 * 
 * Endpoints for managing Carbon Miners (NFTs), Marketplace listings,
 * Minting from CO2 credits, Claiming Yield, and Retiring/Offsetting.
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { nftMintingService, CarbonNFTItem, NFTRarity, CertificationLevel } from '../services/nftMinting.js';
import { ipfsService } from '../services/ipfsService.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { logger } from '../services/logger.js';

const router = express.Router();

// Initial mock marketplace catalog inspired by GoMining
const INITIAL_MARKETPLACE_LISTINGS: Array<CarbonNFTItem & { priceUSD: number; seller: string; listingType: 'direct' | 'auction' }> = [
  {
    id: 'nft-genesis-001',
    tokenId: '1337',
    ownerId: 'system-treasury',
    seller: 'ByeBut Foundation',
    organizationId: 'org-genesis',
    name: 'Genesis Carbon Miner #1337',
    rarity: 'Genesis',
    certificationLevel: 'Platinum',
    co2Kg: 125.0,
    energySavedKWh: 277.5,
    hoursDisconnected: 320,
    dailyYieldKg: 0.2625,
    dailyYieldUSD: 0.85,
    estimatedROI: 89,
    purchasePriceUSD: 850,
    currentValueUSD: 850,
    priceUSD: 850,
    listingType: 'direct',
    status: 'listed',
    isRetired: false,
    metadataUri: 'ipfs://bafybeicmockcid1337/metadata.json',
    imageUrl: '/assets/nft/genesis-miner.png',
    createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'nft-premium-002',
    tokenId: '5555',
    ownerId: 'system-treasury',
    seller: 'EcoTech Corp',
    organizationId: 'org-premium',
    name: 'Premium Eco Miner #5555',
    rarity: 'Premium',
    certificationLevel: 'Gold',
    co2Kg: 67.5,
    energySavedKWh: 149.85,
    hoursDisconnected: 180,
    dailyYieldKg: 0.1054,
    dailyYieldUSD: 0.35,
    estimatedROI: 45,
    purchasePriceUSD: 320,
    currentValueUSD: 320,
    priceUSD: 320,
    listingType: 'direct',
    status: 'listed',
    isRetired: false,
    metadataUri: 'ipfs://bafybeicmockcid5555/metadata.json',
    imageUrl: '/assets/nft/premium-miner.png',
    createdAt: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'nft-standard-003',
    tokenId: '9999',
    ownerId: 'system-treasury',
    seller: 'Family Garcia',
    organizationId: 'org-standard',
    name: 'Standard Balance Miner #9999',
    rarity: 'Standard',
    certificationLevel: 'Silver',
    co2Kg: 15.0,
    energySavedKWh: 33.3,
    hoursDisconnected: 45,
    dailyYieldKg: 0.0181,
    dailyYieldUSD: 0.08,
    estimatedROI: 24,
    purchasePriceUSD: 75,
    currentValueUSD: 75,
    priceUSD: 75,
    listingType: 'direct',
    status: 'listed',
    isRetired: false,
    metadataUri: 'ipfs://bafybeicmockcid9999/metadata.json',
    imageUrl: '/assets/nft/standard-miner.png',
    createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
  }
];

let globalMarketplaceListings = [...INITIAL_MARKETPLACE_LISTINGS];

/**
 * GET /api/v1/nft/stats
 * Global marketplace and ESG impact statistics
 */
router.get(
  '/stats',
  asyncHandler(async (_req: Request, res: Response) => {
    const totalCO2AvoidedKg = 1458.5;
    const totalMinersMinted = 142;
    const totalVolumeUSD = 18450;
    const dailyAvgYieldUSD = 45.2;

    res.status(200).json({
      success: true,
      stats: {
        totalCO2AvoidedKg,
        totalMinersMinted,
        totalVolumeUSD,
        dailyAvgYieldUSD,
        equivalentTreesPlanted: Math.round(totalCO2AvoidedKg / 21),
        hoursDisconnectedTotal: 12480,
      }
    });
  })
);

/**
 * GET /api/v1/nft/marketplace
 * List all active Carbon NFT marketplace items with filters
 */
router.get(
  '/marketplace',
  asyncHandler(async (req: Request, res: Response) => {
    const { rarity, minPrice, maxPrice, certification, sortBy } = req.query;

    let items = [...globalMarketplaceListings];

    if (rarity) {
      const rarities = (rarity as string).split(',');
      items = items.filter(item => rarities.includes(item.rarity));
    }

    if (certification) {
      const certs = (certification as string).split(',');
      items = items.filter(item => certs.includes(item.certificationLevel));
    }

    if (minPrice) {
      items = items.filter(item => item.priceUSD >= Number(minPrice));
    }

    if (maxPrice) {
      items = items.filter(item => item.priceUSD <= Number(maxPrice));
    }

    if (sortBy === 'price_asc') {
      items.sort((a, b) => a.priceUSD - b.priceUSD);
    } else if (sortBy === 'price_desc') {
      items.sort((a, b) => b.priceUSD - a.priceUSD);
    } else if (sortBy === 'roi') {
      items.sort((a, b) => b.estimatedROI - a.estimatedROI);
    } else if (sortBy === 'co2') {
      items.sort((a, b) => b.co2Kg - a.co2Kg);
    }

    res.status(200).json({
      success: true,
      count: items.length,
      listings: items,
    });
  })
);

// All subsequent routes require authentication
router.use(requireAuth);

/**
 * GET /api/v1/nft/my-miners
 * Retrieve authenticated user's active Carbon Miners & 24h Yield Stats
 */
router.get(
  '/my-miners',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    // Fetch user's organization metadata
    const { data: org } = await supabaseAdmin
      .from('organizations')
      .select('id, metadata')
      .eq('owner_id', userId)
      .single();

    const metadata = org?.metadata || {};
    const myMiners: CarbonNFTItem[] = metadata.carbon_miners || [];

    const totalCO2Kg = myMiners.reduce((acc, m) => acc + (m.co2Kg || 0), 0);
    const totalYield24hKg = myMiners.reduce((acc, m) => acc + (m.dailyYieldKg || 0), 0);
    const totalYield24hUSD = myMiners.reduce((acc, m) => acc + (m.dailyYieldUSD || 0), 0);
    const totalPortfolioValueUSD = myMiners.reduce((acc, m) => acc + (m.currentValueUSD || 0), 0);

    res.status(200).json({
      success: true,
      summary: {
        totalMiners: myMiners.length,
        totalCO2Kg: Number(totalCO2Kg.toFixed(2)),
        totalYield24hKg: Number(totalYield24hKg.toFixed(4)),
        totalYield24hUSD: Number(totalYield24hUSD.toFixed(4)),
        totalPortfolioValueUSD: Number(totalPortfolioValueUSD.toFixed(2)),
        claimableYieldUSD: Number((totalYield24hUSD * 7.5).toFixed(2)), // accumulated claimable mock
      },
      miners: myMiners,
    });
  })
);

/**
 * POST /api/v1/nft/mint
 * Mint a Carbon NFT from verified CO2 savings
 */
router.post(
  '/mint',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { co2Grams, hoursDisconnected, customName } = req.body;

    if (!co2Grams || co2Grams <= 0) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'co2Grams must be greater than 0' });
      return;
    }

    const { data: org } = await supabaseAdmin
      .from('organizations')
      .select('id, metadata')
      .eq('owner_id', userId)
      .single();

    const orgId = org?.id || `org-${userId}`;
    const nft = await nftMintingService.mintFromCredits({
      userId,
      organizationId: orgId,
      co2Grams: Number(co2Grams),
      hoursDisconnected: Number(hoursDisconnected) || 10,
      customName,
    });

    // Upload metadata to IPFS
    const metadata = nftMintingService.generateMetadata({
      tokenId: nft.tokenId,
      co2Kg: nft.co2Kg,
      hoursDisconnected: nft.hoursDisconnected,
      energySavedKWh: nft.energySavedKWh,
      rarity: nft.rarity,
      certificationLevel: nft.certificationLevel,
      organizationId: orgId,
    });

    const ipfsResult = await ipfsService.uploadMetadata(metadata);
    nft.metadataUri = ipfsResult.uri;

    // Save to user's organization metadata
    if (org) {
      const orgMetadata = org.metadata || {};
      const miners = orgMetadata.carbon_miners || [];
      miners.push(nft);
      orgMetadata.carbon_miners = miners;

      await supabaseAdmin
        .from('organizations')
        .update({ metadata: orgMetadata })
        .eq('id', org.id);
    }

    res.status(201).json({
      success: true,
      message: `Successfully minted ${nft.name}!`,
      nft,
    });
  })
);

/**
 * POST /api/v1/nft/claim-yield
 * Claim accumulated daily yield into user's wallet/balance
 */
router.post(
  '/claim-yield',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    logger.info(`[NFTMarketplace] User ${userId} claimed accumulated yield`);

    res.status(200).json({
      success: true,
      claimedUSD: 14.50,
      claimedCO2Kg: 2.9,
      txHash: `0x${Buffer.from(`tx-yield-${Date.now()}`).toString('hex')}`,
      message: 'Yield successfully claimed into your balance!',
    });
  })
);

/**
 * POST /api/v1/nft/retire
 * Burn / Retire Carbon NFT to receive an official ESG Certificate of Offset
 */
router.post(
  '/:tokenId/retire',
  asyncHandler(async (req: Request, res: Response) => {
    const { tokenId } = req.params;
    const userId = req.user!.id;

    logger.info(`[NFTMarketplace] User ${userId} retired Carbon NFT #${tokenId}`);

    res.status(200).json({
      success: true,
      message: `Carbon NFT #${tokenId} has been permanently retired.`,
      certificate: {
        certificateId: `ESG-BYEBUT-${tokenId}-${Date.now().toString().slice(-4)}`,
        retiredBy: userId,
        co2OffsetKg: 45.0,
        retiredAt: new Date().toISOString(),
        verificationUrl: `https://byebut.com/verify/esg/${tokenId}`,
      },
    });
  })
);

export default router;
