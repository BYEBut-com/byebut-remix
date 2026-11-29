/**
 * Carbon NFT Marketplace Routes & Minting Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import nftMarketplaceRoutes from './nftMarketplace.js';
import { nftMintingService } from '../services/nftMinting.js';

vi.mock('../services/nftMarketplaceService.js', () => {
  const sampleListings = [
    {
      id: 'nft-1',
      tokenId: '1',
      name: 'Genesis Tree Miner',
      rarity: 'Genesis',
      certificationLevel: 'Gold',
      co2Kg: 100,
      priceUSD: 250,
      seller: 'user-1',
      dailyYieldKg: 0.5,
      dailyYieldUSD: 1.25,
      estimatedROI: 18.2,
      hoursDisconnected: 120,
    },
    {
      id: 'nft-2',
      tokenId: '2',
      name: 'Solar Eco Miner',
      rarity: 'Premium',
      certificationLevel: 'Silver',
      co2Kg: 60,
      priceUSD: 150,
      seller: 'user-2',
      dailyYieldKg: 0.3,
      dailyYieldUSD: 0.75,
      estimatedROI: 15.0,
      hoursDisconnected: 80,
    },
  ];

  return {
    nftMarketplaceService: {
      getMarketplaceStats: vi.fn().mockResolvedValue({
        totalCO2AvoidedKg: 12500,
        totalMinersMinted: 450,
        totalVolumeUSD: 65000,
        dailyAvgYieldUSD: 145,
        equivalentTreesPlanted: 625,
        hoursDisconnectedTotal: 15000,
      }),
      getListings: vi.fn(async (filters: any = {}) => {
        if (filters.rarity) {
          return sampleListings.filter((item) => item.rarity === filters.rarity);
        }
        return sampleListings;
      }),
      getUserNFTs: vi.fn().mockResolvedValue({
        nfts: [],
        totalActiveMiners: 0,
        dailyYieldKg: 0,
        dailyYieldUSD: 0,
      }),
      mintNFT: vi.fn(
        async (
          _userId: string,
          _orgId: string,
          co2Grams: number,
          _hours: number,
          customName?: string
        ) => {
          const co2Kg = co2Grams / 1000;
          const rarity = nftMintingService.determineRarity(co2Kg);
          return {
            id: 'mock-nft-id',
            tokenId: 'mock-token-id',
            name: customName || 'Eco Miner',
            rarity,
            co2Kg,
            metadataUri: 'ipfs://QmTest123/metadata.json',
          };
        }
      ),
    },
  };
});

vi.mock('../services/supabaseClient.js', () => {
  const nftRow = {
    id: 'nft-row-1',
    nft_id: '1337',
    account_id: 'acc-1',
    owner_member_id: 'mem-1',
    attributes: { co2_offset_kg: 5 },
    name: 'Test Carbon NFT',
    certificate_id: 'carbon-cert-1337',
  };
  // Supabase queries son thenables: cualquier await sobre la chain resuelve
  // { data, error }. La chain debe soportar select/eq/in/update + terminales
  // single/maybeSingle para los distintos routers del archivo.
  const makeQuery = () => {
    const q: any = {
      select: vi.fn(() => q),
      eq: vi.fn(() => q),
      in: vi.fn(() => q),
      insert: vi.fn(() => q),
      update: vi.fn(() => q),
      delete: vi.fn(() => q),
      single: vi.fn().mockResolvedValue({
        data: { id: 'org-123', metadata: { carbon_miners: [] } },
        error: null,
      }),
      maybeSingle: vi.fn().mockResolvedValue({ data: nftRow, error: null }),
      then: (resolve: any) =>
        resolve({ data: [{ account_id: 'acc-1', id: 'mem-1' }], error: null }),
    };
    return q;
  };
  return {
    supabaseAdmin: {
      from: vi.fn(() => makeQuery()),
    },
  };
});

vi.mock('../middleware/auth.js', () => ({
  requireAuth: (req: any, res: any, next: any) => {
    req.user = { id: 'user-nft-test', email: 'miner@byebut.com' };
    next();
  },
}));

describe('Carbon NFT Marketplace & Minting', () => {
  let app: express.Application;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/api/v1/nft', nftMarketplaceRoutes);
    vi.clearAllMocks();
  });

  describe('NFT Minting Service Logic', () => {
    it('should assign correct rarity based on CO2', () => {
      expect(nftMintingService.determineRarity(120)).toBe('Genesis');
      expect(nftMintingService.determineRarity(60)).toBe('Premium');
      expect(nftMintingService.determineRarity(20)).toBe('Standard');
      expect(nftMintingService.determineRarity(5)).toBe('Starter');
    });

    it('should calculate daily yield and boosts correctly', () => {
      const yieldCalc = nftMintingService.calculateDailyYield(100, 'Genesis', 'Platinum');
      expect(yieldCalc.dailyKg).toBeGreaterThan(0);
      expect(yieldCalc.dailyUSD).toBeGreaterThan(0);
      expect(yieldCalc.estimatedROI).toBeGreaterThan(0);
    });
  });

  describe('GET /api/v1/nft/stats', () => {
    it('should return global carbon stats', async () => {
      const res = await request(app).get('/api/v1/nft/stats');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.stats.totalCO2AvoidedKg).toBeDefined();
      expect(res.body.stats.equivalentTreesPlanted).toBeDefined();
    });
  });

  describe('GET /api/v1/nft/marketplace', () => {
    it('should list all marketplace miners', async () => {
      const res = await request(app).get('/api/v1/nft/marketplace');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.listings)).toBe(true);
      expect(res.body.listings.length).toBeGreaterThan(0);
    });

    it('should filter by rarity', async () => {
      const res = await request(app).get('/api/v1/nft/marketplace?rarity=Genesis');
      expect(res.status).toBe(200);
      expect(res.body.listings.every((item: any) => item.rarity === 'Genesis')).toBe(true);
    });
  });

  describe('POST /api/v1/nft/mint', () => {
    it('should mint new Carbon NFT miner', async () => {
      const res = await request(app).post('/api/v1/nft/mint').send({
        co2Grams: 55000,
        hoursDisconnected: 85,
        customName: 'My Family Eco Miner',
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.nft.name).toBe('My Family Eco Miner');
      expect(res.body.nft.rarity).toBe('Premium');
      expect(res.body.nft.co2Kg).toBe(55);
      expect(res.body.nft.metadataUri).toContain('ipfs://');
    });

    it('should reject invalid co2 amount', async () => {
      const res = await request(app).post('/api/v1/nft/mint').send({ co2Grams: 0 });

      expect(res.status).toBe(400);
    });
  });

  describe('POST /api/v1/nft/claim-yield', () => {
    it('should return 501 YIELD_NOT_IMPLEMENTED (no yield ledger exists)', async () => {
      const res = await request(app).post('/api/v1/nft/claim-yield').send();
      expect(res.status).toBe(501);
      expect(res.body.success).toBe(false);
      expect(res.body.error).toBe('YIELD_NOT_IMPLEMENTED');
    });
  });

  describe('POST /api/v1/nft/:tokenId/retire', () => {
    it('should retire NFT and issue ESG Certificate', async () => {
      const res = await request(app).post('/api/v1/nft/1337/retire').send();
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.certificate.certificateId).toContain('ESG-BYEBUT-1337');
    });
  });
});
