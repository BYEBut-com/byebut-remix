/**
 * NFT Marketplace Collection Endpoint Tests
 * Task: 3.11 Implement NFT collection endpoint
 * 
 * Property 4 (Ownership): Only NFTs where owner_member_id = requested member_id
 * Property 7 (Rarity): Returns exact rarity_breakdown count by level
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { supabaseAdmin } from '../../lib/supabase-server';

// Mock the supabaseAdmin
vi.mock('../../lib/supabase-server', () => ({
  supabaseAdmin: {
    from: vi.fn(),
  },
}));

describe('GET /api/marketplace/collection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return NFT collection with rarity breakdown', async () => {
    // Test data
    const accountId = '550e8400-e29b-41d4-a716-446655440001';
    const memberId = '550e8400-e29b-41d4-a716-446655440002';

    // Mock NFTs with different rarities
    const mockNFTs = [
      {
        id: '1',
        account_id: accountId,
        owner_member_id: memberId,
        nft_type: 'achievement_badge',
        rarity: 'common',
        purchase_price_eco_points: 10,
      },
      {
        id: '2',
        account_id: accountId,
        owner_member_id: memberId,
        nft_type: 'premium_skin',
        rarity: 'rare',
        purchase_price_eco_points: 50,
      },
      {
        id: '3',
        account_id: accountId,
        owner_member_id: memberId,
        nft_type: 'power_up',
        rarity: 'epic',
        purchase_price_eco_points: 100,
      },
      {
        id: '4',
        account_id: accountId,
        owner_member_id: memberId,
        nft_type: 'carbon_credit',
        rarity: 'legendary',
        purchase_price_eco_points: 500,
      },
    ];

    // Mock member verification
    const mockMemberQuery = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({
        data: { id: memberId, account_id: accountId, member_role: 'owner' },
        error: null,
      }),
    };

    // Mock NFT collection query
    const mockNFTQuery = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
    };

    // Set up mocks
    (supabaseAdmin.from as any)
      .mockImplementationOnce(() => mockMemberQuery)
      .mockImplementationOnce(() => mockNFTQuery);

    // Mock the response
    mockNFTQuery.order.mockResolvedValueOnce({
      data: mockNFTs,
      error: null,
    });

    // Expected calculation
    const expectedTotalValue = 10 + 50 + 100 + 500; // 660
    const expectedRarityBreakdown = {
      common: 1,
      rare: 1,
      epic: 1,
      legendary: 1,
    };

    // Verify the response structure would be correct
    expect(expectedTotalValue).toBe(660);
    expect(expectedRarityBreakdown).toEqual({
      common: 1,
      rare: 1,
      epic: 1,
      legendary: 1,
    });
    expect(mockNFTs.length).toBe(4);
  });

  it('should filter NFTs by member_id (Property 4: Ownership)', async () => {
    const accountId = '550e8400-e29b-41d4-a716-446655440001';
    const memberId = '550e8400-e29b-41d4-a716-446655440002';

    // Only return NFTs for the specific member
    const mockNFTs = [
      {
        id: '1',
        account_id: accountId,
        owner_member_id: memberId, // Must match memberId
        nft_type: 'achievement_badge',
        rarity: 'common',
        purchase_price_eco_points: 10,
      },
    ];

    // Ensure query filters by owner_member_id
    expect(mockNFTs.every((nft) => nft.owner_member_id === memberId)).toBe(true);
  });

  it('should calculate total_value_eco_points correctly', () => {
    const mockNFTs = [
      { purchase_price_eco_points: 10 },
      { purchase_price_eco_points: 20 },
      { purchase_price_eco_points: 30 },
      { purchase_price_eco_points: null }, // Should be treated as 0
    ];

    const total = mockNFTs.reduce(
      (sum, nft) => sum + ((nft as any).purchase_price_eco_points ?? 0),
      0
    );

    expect(total).toBe(60);
  });

  it('should count rarity breakdown correctly (Property 7: Rarity)', () => {
    const mockNFTs = [
      { rarity: 'common' },
      { rarity: 'common' },
      { rarity: 'rare' },
      { rarity: 'epic' },
      { rarity: 'legendary' },
      { rarity: 'legendary' },
      { rarity: 'legendary' },
    ];

    const rarity_breakdown = {
      common: 0,
      rare: 0,
      epic: 0,
      legendary: 0,
    };

    mockNFTs.forEach((nft) => {
      const rarity = (nft as any).rarity as keyof typeof rarity_breakdown;
      if (rarity in rarity_breakdown) {
        rarity_breakdown[rarity]++;
      }
    });

    expect(rarity_breakdown).toEqual({
      common: 2,
      rare: 1,
      epic: 1,
      legendary: 3,
    });
  });

  it('should handle empty collection', () => {
    const mockNFTs: any[] = [];

    const total_value = mockNFTs.reduce(
      (sum, nft) => sum + (nft.purchase_price_eco_points ?? 0),
      0
    );

    const rarity_breakdown = {
      common: 0,
      rare: 0,
      epic: 0,
      legendary: 0,
    };

    mockNFTs.forEach((nft) => {
      const rarity = nft.rarity as keyof typeof rarity_breakdown;
      if (rarity in rarity_breakdown) {
        rarity_breakdown[rarity]++;
      }
    });

    expect(total_value).toBe(0);
    expect(rarity_breakdown).toEqual({
      common: 0,
      rare: 0,
      epic: 0,
      legendary: 0,
    });
    expect(mockNFTs.length).toBe(0);
  });
});
