/**
 * NFT Marketplace Browse Routes
 *
 * Endpoints for browsing the NFT marketplace.
 * Only tradeable NFTs (is_tradeable = true) are exposed here.
 * The marketplace is global — all users can see each other's tradeable NFTs.
 *
 * Task: 3.9 Implement NFT marketplace browse endpoint
 * Task: 3.10 Implement NFT purchase endpoint
 * Task: 3.11 Implement NFT collection endpoint
 * Requirements: 8.1, 8.2, 8.4, 8.5, 8.6
 * Spec: .kiro/specs/unified-platform-dashboard/design.md §6.1 NFT Marketplace API
 */

import { Router, Request, Response } from 'express';
import {
  validate,
  BrowseNFTsSchema,
  PurchaseNFTSchema,
  GetNFTCollectionSchema,
  EquipNFTSchema,
  CreateTradeOfferSchema,
  AcceptTradeOfferSchema,
  CancelTradeOfferSchema,
  CreateMarketplaceListingSchema,
  BuyMarketplaceListingSchema,
} from '../../schemas/dashboard';
import { supabaseAdmin } from '../../lib/supabase-server';
import { logger } from '../../services/logger';
import {
  purchaseNFT,
  createTradeOffer,
  acceptTradeOffer,
  cancelTradeOffer,
} from '../../services/nftService';
import { cacheGet, cacheSet } from '../../lib/redis';
import { RUST_WS_SIDECAR_URL } from '../../config/sidecar.js';
import { extractJWT, authenticateUser } from '../../middleware/auth';
import crypto from 'crypto';

const router = Router();

// ============================================
// CACHE KEY BUILDER
// ============================================

/**
 * Generate stable cache key hash for marketplace browse query
 *
 * Includes all filter/sort/pagination params to distinguish cache entries
 *
 * @example
 * buildMarketplaceCacheKey({ category: 'premium_skin', rarity: 'epic', page: 1, limit: 20 })
 * // -> "byebut:marketplace:browse:abc123def456"
 */
function buildMarketplaceCacheKey(params: {
  category?: string;
  rarity?: string;
  sort: string;
  page: number;
  limit: number;
}): string {
  // Create deterministic hash of filter params
  const cacheKey = `browse:${params.category || 'all'}:${params.rarity || 'all'}:${params.sort}:${params.page}:${params.limit}`;
  const hash = crypto.createHash('sha256').update(cacheKey).digest('hex').slice(0, 12);
  return `byebut:marketplace:${hash}`;
}

// ============================================
// BROWSE NFT MARKETPLACE (PUBLIC)
// ============================================

/**
 * GET /api/marketplace/nfts
 *
 * List all tradeable NFTs available in the marketplace.
 * Results are cached in Redis with 5-minute TTL for performance.
 *
 * Query params (all optional):
 * - category: 'achievement_badge' | 'premium_skin' | 'power_up' | 'carbon_credit'
 * - rarity:   'common' | 'rare' | 'epic' | 'legendary'
 * - sort:     'newest' | 'popular' | 'price_low' | 'price_high'  (default: newest)
 * - page:     number  (default: 1)
 * - limit:    number  (default: 20, max: 100)
 *
 * Returns: paginated list of tradeable NFTs
 *
 * Caching:
 * - Cache key includes all filter params (category, rarity, sort, page, limit)
 * - TTL: 5 minutes (Requirement 8.2)
 * - Cache hit improves response time from ~500ms to <10ms
 *
 * Cache invalidation happens via:
 * - Automatic 5-minute expiry (Redis)
 * - Manual invalidation when NFT purchase completes (todo: implement)
 */
router.get('/nfts', validate(BrowseNFTsSchema, 'query'), async (req: Request, res: Response) => {
  try {
    // Validated + coerced query params from Zod
    const { category, rarity, sort = 'newest', page, limit } = req.query as any;

    const userId = (req as any).user?.id;
    logger.debug(
      `NFT marketplace browse: user=${userId} category=${category} rarity=${rarity} sort=${sort} page=${page} limit=${limit}`
    );

    // ── 1. Check cache first (Redis) ────────────────────────────────────────
    const cacheKey = buildMarketplaceCacheKey({ category, rarity, sort, page, limit });
    const cachedResult = await cacheGet<{
      nfts: any[];
      total: number;
      page: number;
      total_pages: number;
      cached: true;
      cache_key: string;
    }>(cacheKey);

    if (cachedResult) {
      logger.debug(`✓ NFT marketplace cache HIT: ${cacheKey}`);
      return res.status(200).json({
        ...cachedResult,
      });
    }

    logger.debug(`✗ NFT marketplace cache MISS: ${cacheKey}`);

    // ── 2. Build database query ────────────────────────────────────────────
    let query = supabaseAdmin
      .from('nft_collection')
      .select(
        `
        id,
        account_id,
        owner_member_id,
        nft_type,
        nft_id,
        name,
        title,
        description,
        rarity,
        attributes,
        acquisition_type,
        acquisition_date,
        purchase_price_eco_points,
        is_equipped,
        is_tradeable,
        created_at
        `,
        { count: 'exact' }
      )
      // Only expose tradeable NFTs in the marketplace (Requirement 8.2)
      .eq('is_tradeable', true);

    // ── 3. Apply filters ───────────────────────────────────────────────────
    if (category) {
      query = query.eq('nft_type', category);
    }

    if (rarity) {
      query = query.eq('rarity', rarity);
    }

    // ── 4. Apply sorting ───────────────────────────────────────────────────
    switch (sort) {
      case 'newest':
        query = query.order('created_at', { ascending: false });
        break;
      case 'popular':
        // Approximate popularity by acquisition_date (most recently acquired first)
        // A dedicated popularity counter can replace this once it exists in schema
        query = query.order('acquisition_date', { ascending: false });
        break;
      case 'price_low':
        query = query.order('purchase_price_eco_points', { ascending: true });
        break;
      case 'price_high':
        query = query.order('purchase_price_eco_points', { ascending: false });
        break;
      default:
        query = query.order('created_at', { ascending: false });
    }

    // ── 5. Apply pagination ───────────────────────────────────────────────
    const offset = (page - 1) * limit;
    query = query.range(offset, offset + limit - 1);

    // ── 6. Execute query ──────────────────────────────────────────────────
    const { data: nfts, error, count } = await query;

    if (error) {
      logger.error('NFT marketplace query failed:', error);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to fetch marketplace NFTs',
      });
    }

    const total = count ?? 0;
    const total_pages = Math.ceil(total / limit);

    logger.debug(
      `✓ NFT marketplace: returned ${nfts?.length ?? 0} of ${total} total (page ${page}/${total_pages})`
    );

    // ── 7. Cache result in Redis (5 minute TTL, Requirement 12.4) ──────────
    const responseData = {
      nfts: nfts ?? [],
      total,
      page,
      total_pages,
      cached: true,
      cache_key: cacheKey,
    };

    await cacheSet(cacheKey, responseData, 300); // 5 minutes

    return res.status(200).json(responseData);
  } catch (error) {
    logger.error('NFT marketplace exception:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to fetch marketplace NFTs',
    });
  }
});

// ============================================
// AUTHENTICATION MIDDLEWARE FOR COLLECTION & PURCHASE
// ============================================

// All collection and purchase endpoints require authentication
router.use(extractJWT());
router.use(authenticateUser());

// ============================================
// GET USER'S NFT COLLECTION
// ============================================

/**
 * GET /api/marketplace/collection
 *
 * Get the authenticated user's NFT collection.
 * Returns all NFTs owned by the member, along with:
 * - total_value_eco_points: sum of all NFT prices
 * - rarity_breakdown: count of NFTs by rarity level
 *
 * Query params (required):
 * - account_id: UUID of account
 * - member_id: UUID of member
 *
 * Returns: paginated collection with summary stats
 *
 * Requirements:
 * - Requirement 8.1: Supports NFT types (achievement_badge, premium_skin, power_up, carbon_credit)
 * - Requirement 8.2: Supports rarity levels (common, rare, epic, legendary)
 * - Requirement 2.7: Filters by ownership (only show NFTs owned by member)
 * - Requirement 2.9: Enforces multi-tenant isolation (filters by account_id)
 * - Requirement 12.4: May cache collection summary in Redis
 *
 * Property 4 (Ownership): Only NFTs where owner_member_id = requested member_id
 * Property 7 (Rarity): Returns exact rarity_breakdown count by level
 */
router.get(
  '/collection',
  validate(GetNFTCollectionSchema, 'query'),
  async (req: Request, res: Response) => {
    try {
      const { account_id, member_id } = req.query as any;
      const userId = (req as any).user?.id;

      logger.debug(
        `NFT collection: user=${userId} account_id=${account_id} member_id=${member_id}`
      );

      // ── 1. Verify member belongs to account ──────────────────────────────
      // This enforces multi-tenant isolation (Requirement 2.2)
      const { data: member, error: memberError } = await supabaseAdmin
        .from('account_members')
        .select('id, account_id, member_role')
        .eq('id', member_id)
        .eq('account_id', account_id)
        .single();

      if (memberError || !member) {
        logger.warn(`NFT collection: member ${member_id} not found in account ${account_id}`);
        return res.status(404).json({
          error: 'Not Found',
          message: 'Member not found in account',
        });
      }

      // ── 2. Fetch all NFTs owned by this member ──────────────────────────
      const { data: nfts, error: nftError } = await supabaseAdmin
        .from('nft_collection')
        .select(
          `
          id,
          account_id,
          owner_member_id,
          nft_type,
          nft_id,
          name,
          title,
          description,
          rarity,
          attributes,
          acquisition_type,
          acquisition_date,
          purchase_price_eco_points,
          is_equipped,
          is_tradeable,
          created_at
          `
        )
        .eq('account_id', account_id)
        .eq('owner_member_id', member_id)
        .order('created_at', { ascending: false });

      if (nftError) {
        logger.error('NFT collection query failed:', nftError);
        return res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to fetch NFT collection',
        });
      }

      const collectionNFTs = (nfts as any[]) || [];

      // ── 3. Calculate total value (sum of purchase prices) ────────────────
      const total_value_eco_points = collectionNFTs.reduce(
        (sum, nft) => sum + (nft.purchase_price_eco_points ?? 0),
        0
      );

      // ── 4. Calculate rarity breakdown (count by rarity level) ────────────
      const rarity_breakdown = {
        common: 0,
        rare: 0,
        epic: 0,
        legendary: 0,
      };

      collectionNFTs.forEach((nft) => {
        const rarity = nft.rarity as keyof typeof rarity_breakdown;
        if (rarity in rarity_breakdown) {
          rarity_breakdown[rarity]++;
        }
      });

      logger.debug(
        `✓ NFT collection: member=${member_id} has ${collectionNFTs.length} NFTs (total_value=${total_value_eco_points}, rarity=${JSON.stringify(rarity_breakdown)})`
      );

      // ── 5. Return collection with stats ────────────────────────────────
      return res.status(200).json({
        success: true,
        nfts: collectionNFTs,
        total_value_eco_points,
        rarity_breakdown,
        collection_count: collectionNFTs.length,
      });
    } catch (error) {
      logger.error('NFT collection exception:', error);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to fetch NFT collection',
      });
    }
  }
);

// ============================================
// EQUIP / UNEQUIP NFT
// ============================================

/**
 * POST /api/marketplace/equip
 *
 * Equip an NFT owned by the member, or unequip everything when `nft_id` is null.
 *
 * Persistence: `nft_collection.is_equipped` (boolean column, already selected
 * by GET /collection and GET /nfts).
 *
 * Rules enforced here:
 *   1. The NFT must exist and belong to `member_id` (owner_member_id) → 404 / 403
 *   2. Only one NFT per `nft_type` can be equipped at a time — equipping a new
 *      one unequips the previous one of the same type for that member.
 *
 * Body: { member_id: UUID, nft_id: UUID | null }
 *   - nft_id may be either the row PK (`id`) or the token id (`nft_id`).
 *
 * Returns: { success: true, equipped_nft?, previous_nft? }
 */
router.post('/equip', validate(EquipNFTSchema), async (req: Request, res: Response) => {
  const { member_id, nft_id } = req.body as {
    member_id: string;
    nft_id: string | null;
  };

  const userId = (req as any).user?.id;
  logger.debug(`NFT equip: user=${userId} member=${member_id} nft_id=${nft_id}`);

  try {
    // ── Unequip path: nft_id === null clears every equipped NFT of the member ──
    if (nft_id === null) {
      const { error } = await supabaseAdmin
        .from('nft_collection')
        .update({ is_equipped: false, updated_at: new Date().toISOString() })
        .eq('owner_member_id', member_id)
        .eq('is_equipped', true);

      if (error) {
        logger.error('NFT unequip failed:', error);
        return res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to unequip NFT',
        });
      }

      return res.status(200).json({ success: true });
    }

    // ── Find the NFT (accept row PK `id` or token `nft_id`) ─────────────────
    const { data: nft, error: nftError } = await supabaseAdmin
      .from('nft_collection')
      .select('id, nft_id, owner_member_id, nft_type, name, rarity, is_equipped')
      .or(`id.eq.${nft_id},nft_id.eq.${nft_id}`)
      .maybeSingle();

    if (nftError) {
      logger.error('NFT equip lookup failed:', nftError);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to fetch NFT details',
      });
    }

    if (!nft) {
      return res.status(404).json({ error: 'Not Found', message: 'NFT not found' });
    }

    const nftRow = nft as {
      id: string;
      nft_id: string | null;
      owner_member_id: string | null;
      nft_type: string | null;
      name: string | null;
      rarity: string | null;
      is_equipped: boolean | null;
    };

    // ── Ownership check ──────────────────────────────────────────────────────
    if (nftRow.owner_member_id !== member_id) {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'You can only equip NFTs you own',
      });
    }

    // ── One equipped per nft_type: find currently equipped sibling ──────────
    const { data: previous } = await supabaseAdmin
      .from('nft_collection')
      .select('id, nft_id, nft_type, name, rarity')
      .eq('owner_member_id', member_id)
      .eq('nft_type', nftRow.nft_type ?? '')
      .eq('is_equipped', true)
      .neq('id', nftRow.id)
      .maybeSingle();

    if (previous) {
      const { error: unequipError } = await supabaseAdmin
        .from('nft_collection')
        .update({ is_equipped: false, updated_at: new Date().toISOString() })
        .eq('id', (previous as { id: string }).id);

      if (unequipError) {
        logger.error('NFT auto-unequip failed:', unequipError);
        return res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to unequip previous NFT',
        });
      }
    }

    // ── Mark target as equipped ─────────────────────────────────────────────
    const { error: equipError } = await supabaseAdmin
      .from('nft_collection')
      .update({ is_equipped: true, updated_at: new Date().toISOString() })
      .eq('id', nftRow.id);

    if (equipError) {
      logger.error('NFT equip update failed:', equipError);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to equip NFT',
      });
    }

    logger.info(`✓ NFT equipped: nft_id=${nftRow.id} member=${member_id}`);

    return res.status(200).json({
      success: true,
      equipped_nft: { ...nftRow, is_equipped: true },
      ...(previous ? { previous_nft: { ...(previous as object), is_equipped: false } } : {}),
    });
  } catch (error) {
    logger.error('NFT equip exception:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to equip NFT',
    });
  }
});

// ============================================
// PURCHASE NFT
// ============================================

/**
 * POST /api/marketplace/purchase
 *
 * Purchase an NFT from the marketplace.
 *
 * Pre-conditions verified by this endpoint:
 *   1. NFT exists and is_tradeable = true            → 404 / 403
 *   2. Buyer is not the current owner                → 400
 *   3. Buyer has sufficient eco_points balance       → 400
 *
 * The atomic debit/credit/transfer is delegated to NFTService.purchaseNFT().
 * After a successful purchase a nft_purchased event is broadcast to the
 * Rust WebSocket sidecar (fire-and-forget — purchase succeeds even if WS is down).
 *
 * Body: { nft_id: UUID, buyer_member_id: UUID, account_id: UUID }
 *
 * Property 8:  ownership and balance change atomically
 * Property 12: buyer balance decreases by purchase price
 * Property 13: purchase fails when buyer balance < price
 */
router.post('/purchase', validate(PurchaseNFTSchema), async (req, res) => {
  const { nft_id, buyer_member_id, account_id } = req.body as {
    nft_id: string;
    buyer_member_id: string;
    account_id: string;
  };

  // authenticateUser middleware has already validated the JWT and set req.user
  const userId = (req as any).user?.id;
  logger.debug(
    `NFT purchase: user=${userId} nft_id=${nft_id} buyer_member_id=${buyer_member_id} account_id=${account_id}`
  );

  try {
    // ── 1. Fetch NFT to validate is_tradeable and existence ────────────────
    const { data: nft, error: nftError } = await supabaseAdmin
      .from('nft_collection')
      .select('id, owner_member_id, is_tradeable, price_eco_points, nft_type, name, attributes')
      .eq('id', nft_id)
      .maybeSingle();

    if (nftError) {
      logger.error('NFT purchase: failed to fetch NFT', nftError);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to fetch NFT details',
      });
    }

    if (!nft) {
      return res.status(404).json({
        error: 'Not Found',
        message: 'NFT not found',
      });
    }

    const nftRow = nft as {
      id: string;
      owner_member_id: string;
      is_tradeable: boolean;
      price_eco_points: number;
      nft_type: string;
      name: string;
    };

    // ── 2. Must be tradeable ────────────────────────────────────────────────
    if (!nftRow.is_tradeable) {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'This NFT is not tradeable',
      });
    }

    // ── 3. Buyer cannot purchase their own NFT ──────────────────────────────
    if (nftRow.owner_member_id === buyer_member_id) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'You cannot purchase your own NFT',
      });
    }

    // ── 4. Check buyer eco_points balance ───────────────────────────────────
    const { data: balanceRow } = await supabaseAdmin
      .from('eco_points_transactions')
      .select('balance_after')
      .eq('member_id', buyer_member_id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const currentBalance = (balanceRow as { balance_after: number } | null)?.balance_after ?? 0;
    const price = nftRow.price_eco_points ?? 0;

    if (currentBalance < price) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Insufficient eco points balance',
        details: {
          required: price,
          available: currentBalance,
          shortfall: price - currentBalance,
        },
      });
    }

    // ── 5. Atomic purchase via NFTService ───────────────────────────────────
    await purchaseNFT({
      nft_id,
      buyer_member_id,
      buyer_account_id: account_id,
    });

    // ── 5b. Marcar como vendido (misma semántica que /listings/:id/buy) ────
    const soldAt = new Date().toISOString();
    const nftAttrs = (nftRow as { attributes?: Record<string, unknown> | null }).attributes;
    const soldAttributes = { ...(nftAttrs ?? {}) };
    soldAttributes['marketplace_listing'] = {
      status: 'sold',
      price_eco_points: price,
      sold_at: soldAt,
      buyer_member_id,
    };
    const { error: soldError } = await supabaseAdmin
      .from('nft_collection')
      .update({ is_tradeable: false, attributes: soldAttributes, updated_at: soldAt })
      .eq('id', nft_id);
    if (soldError) {
      logger.warn('NFT purchase: sold-marking failed (non-fatal)', {
        error: soldError.message,
      });
    }

    logger.info(
      `✓ NFT purchased: nft_id=${nft_id} buyer=${buyer_member_id} price=${price} eco_points`
    );

    // ── 6. Fire-and-forget broadcast to Rust WS sidecar (:8085 Axum ws-server) ─
    const broadcastUrl = `${RUST_WS_SIDECAR_URL}/broadcast`;

    fetch(broadcastUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // El ws-server (:8085) exige shared secret en /broadcast.
        ...(process.env.SIDECAR_API_KEY ? { 'x-sidecar-key': process.env.SIDECAR_API_KEY } : {}),
      },
      body: JSON.stringify({
        account_id,
        // Contrato Rust adjacently tagged: {"type":"<Variante>","payload":{...}}
        // NFTPurchased requiere: account_id, member_id, nft_id, nft_name
        event: {
          type: 'NFTPurchased',
          payload: {
            account_id,
            member_id: buyer_member_id,
            nft_id,
            nft_name: nftRow.name,
          },
        },
      }),
    }).catch((wsErr: unknown) => {
      // WS sidecar may be down — purchase still succeeded
      logger.warn(`NFT purchase broadcast failed (non-fatal): ${String(wsErr)}`);
    });

    // ── 7. Return success ───────────────────────────────────────────────────
    return res.status(200).json({
      success: true,
      nft_id,
      eco_points_spent: price,
      new_balance: currentBalance - price,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error('NFT purchase exception:', err);

    // Surface known business errors as 400
    if (message === 'Insufficient eco points balance' || message === 'Cannot buy your own NFT') {
      return res.status(400).json({ error: 'Bad Request', message });
    }

    if (message === 'NFT not found') {
      return res.status(404).json({ error: 'Not Found', message });
    }

    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to complete NFT purchase',
    });
  }
});

// ============================================
// P2P NFT TRADING  (Task 3.15, Req 23.1-23.11)
// ============================================

/**
 * POST /api/marketplace/trade/offer
 *
 * Create a trade offer: the authenticated user proposes to transfer one of
 * their NFTs to a specific member, optionally requesting eco_points in return.
 *
 * The offer is stored as `trade_offer` inside nft_collection.attributes JSONB
 * so no extra table migration is required.
 *
 * Body: { nft_id, offered_by_member_id, target_member_id, offer_eco_points? }
 *
 * Requirements: 23.1, 23.2, 23.3
 * Returns: { success: true, offer_id: nft_id, expires_at }
 */
router.post(
  '/trade/offer',
  validate(CreateTradeOfferSchema),
  async (req: Request, res: Response) => {
    const { nft_id, offered_by_member_id, target_member_id, offer_eco_points } = req.body as {
      nft_id: string;
      offered_by_member_id: string;
      target_member_id: string;
      offer_eco_points: number;
    };

    const userId = (req as any).user?.id;
    logger.debug(
      `NFT trade offer: user=${userId} nft_id=${nft_id} offerer=${offered_by_member_id} target=${target_member_id} eco_points=${offer_eco_points}`
    );

    try {
      const result = await createTradeOffer({
        nft_id,
        offered_by_member_id,
        target_member_id,
        offer_eco_points: offer_eco_points ?? 0,
      });

      return res.status(201).json({
        success: true,
        offer_id: result.offer_id,
        expires_at: result.expires_at,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error('NFT trade offer error:', err);

      if (message === 'NFT not found') {
        return res.status(404).json({ error: 'Not Found', message });
      }
      if (
        message === 'NFT not owned by offerer' ||
        message === 'NFT is not tradeable' ||
        message === 'NFT already has a pending trade offer'
      ) {
        return res.status(400).json({ error: 'Bad Request', message });
      }
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to create trade offer',
      });
    }
  }
);

/**
 * POST /api/marketplace/trade/accept
 *
 * Accept a pending trade offer.
 * Only the member named as target_member_id in the offer may accept it.
 * If offer_eco_points > 0, eco_points are transferred atomically before
 * the NFT ownership moves.
 *
 * Body: { nft_id, accepting_member_id }
 *
 * Requirements: 23.5, 23.6, 23.7
 * Property 23: atomic (points + ownership in same logical operation)
 * Property 24: only offer target can accept
 * Returns: { success: true, nft: <updated NFT row> }
 */
router.post(
  '/trade/accept',
  validate(AcceptTradeOfferSchema),
  async (req: Request, res: Response) => {
    const { nft_id, accepting_member_id } = req.body as {
      nft_id: string;
      accepting_member_id: string;
    };

    const userId = (req as any).user?.id;
    logger.debug(
      `NFT trade accept: user=${userId} nft_id=${nft_id} acceptor=${accepting_member_id}`
    );

    try {
      const { nft } = await acceptTradeOffer({ nft_id, accepting_member_id });

      return res.status(200).json({
        success: true,
        nft,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error('NFT trade accept error:', err);

      if (message === 'NFT not found') {
        return res.status(404).json({ error: 'Not Found', message });
      }
      if (
        message === 'No pending trade offer on this NFT' ||
        message === 'Trade offer has expired' ||
        message === 'Only the offer target can accept this trade' ||
        message === 'Insufficient eco points to accept this trade'
      ) {
        return res.status(400).json({ error: 'Bad Request', message });
      }
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to accept trade offer',
      });
    }
  }
);

/**
 * PUT /api/marketplace/trade/cancel
 *
 * Cancel a pending trade offer.
 * The caller must be the NFT owner or the original offerer.
 *
 * Body: { nft_id, member_id }
 *
 * Requirements: 23.9
 * Returns: { success: true }
 */
router.put(
  '/trade/cancel',
  validate(CancelTradeOfferSchema),
  async (req: Request, res: Response) => {
    const { nft_id, member_id } = req.body as {
      nft_id: string;
      member_id: string;
    };

    const userId = (req as any).user?.id;
    logger.debug(`NFT trade cancel: user=${userId} nft_id=${nft_id} member=${member_id}`);

    try {
      await cancelTradeOffer({ nft_id, member_id });

      return res.status(200).json({ success: true });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error('NFT trade cancel error:', err);

      if (message === 'NFT not found') {
        return res.status(404).json({ error: 'Not Found', message });
      }
      if (
        message === 'No pending trade offer on this NFT' ||
        message === 'Only the NFT owner or the offerer can cancel this trade'
      ) {
        return res.status(400).json({ error: 'Bad Request', message });
      }
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to cancel trade offer',
      });
    }
  }
);

// ============================================
// MARKETPLACE LISTINGS (eco_points)
// ============================================

/**
 * POST /api/marketplace/listings
 *
 * Crea (o actualiza) un listing propio en el marketplace de eco_points.
 * En el modelo real NO hay tabla de listings separada: un listing es un
 * nft_collection propio con is_tradeable=true y price_eco_points>0 —
 * GET /nfts ya los expone en el browse.
 *
 * Body: { nft_id, member_id, account_id, price_eco_points, active? }
 *   - active=false → des-lista (is_tradeable=false), el NFT vuelve a ser
 *     privado del dueño.
 *
 * Solo el dueño del NFT puede listar/des-listar → 403/404.
 */
router.post(
  '/listings',
  validate(CreateMarketplaceListingSchema),
  async (req: Request, res: Response) => {
    const {
      nft_id,
      member_id,
      account_id,
      price_eco_points,
      active = true,
    } = req.body as {
      nft_id: string;
      member_id: string;
      account_id: string;
      price_eco_points: number;
      active?: boolean;
    };

    const userId = (req as any).user?.id;
    logger.debug(
      `NFT create listing: user=${userId} nft_id=${nft_id} member=${member_id} price=${price_eco_points} active=${active}`
    );

    try {
      // ── 1. Verificar member ↔ account (multi-tenant) ─────────────────────
      const { data: member, error: memberError } = await supabaseAdmin
        .from('account_members')
        .select('id, account_id')
        .eq('id', member_id)
        .eq('account_id', account_id)
        .maybeSingle();

      if (memberError) {
        logger.error('NFT listing: member lookup failed', memberError);
        return res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to verify member',
        });
      }
      if (!member) {
        return res.status(404).json({
          error: 'Not Found',
          message: 'Member not found in account',
        });
      }

      // ── 2. Fetch NFT (acepta PK id o token nft_id, como /equip) ──────────
      const { data: nft, error: nftError } = await supabaseAdmin
        .from('nft_collection')
        .select('id, nft_id, owner_member_id, account_id, attributes, is_tradeable')
        .or(`id.eq.${nft_id},nft_id.eq.${nft_id}`)
        .maybeSingle();

      if (nftError) {
        logger.error('NFT listing: NFT lookup failed', nftError);
        return res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to fetch NFT',
        });
      }
      if (!nft) {
        return res.status(404).json({ error: 'Not Found', message: 'NFT not found' });
      }

      const nftRow = nft as {
        id: string;
        owner_member_id: string | null;
        account_id: string | null;
        attributes: Record<string, unknown> | null;
      };

      // ── 3. Solo el dueño lista, y dentro de la misma cuenta ──────────────
      if (nftRow.owner_member_id !== member_id) {
        return res.status(403).json({
          error: 'Forbidden',
          message: 'You can only list NFTs you own',
        });
      }
      if (nftRow.account_id && nftRow.account_id !== account_id) {
        return res.status(403).json({
          error: 'Forbidden',
          message: 'NFT does not belong to this account',
        });
      }

      // ── 4. Escribir listing state ────────────────────────────────────────
      const now = new Date().toISOString();
      const attributes = { ...(nftRow.attributes ?? {}) };
      if (active) {
        attributes['marketplace_listing'] = {
          status: 'active',
          price_eco_points,
          listed_by_member_id: member_id,
          listed_at: now,
        };
      } else {
        // Des-listar: limpiar el bloque pero conservar historial.
        const prev = attributes['marketplace_listing'] as Record<string, unknown> | undefined;
        attributes['marketplace_listing'] = {
          ...(prev ?? {}),
          status: 'delisted',
          delisted_at: now,
        };
      }

      // price_eco_points lo cobra purchaseNFT; purchase_price_eco_points
      // es el que ordena el browse — mantener ambos sincronizados al listar.
      // Al des-listar NO se tocan los precios (quedan para un re-listing).
      const updatePayload: Record<string, unknown> = {
        is_tradeable: active,
        attributes,
        updated_at: now,
      };
      if (active) {
        updatePayload['price_eco_points'] = price_eco_points;
        updatePayload['purchase_price_eco_points'] = price_eco_points;
      }

      const { error: updateError } = await supabaseAdmin
        .from('nft_collection')
        .update(updatePayload)
        .eq('id', nftRow.id);
      if (updateError) {
        logger.error('NFT listing: update failed', updateError);
        return res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to save listing',
        });
      }

      logger.info(
        `✓ NFT listing ${active ? 'created' : 'removed'}: nft_id=${nftRow.id} member=${member_id} price=${price_eco_points}`
      );

      return res.status(active ? 201 : 200).json({
        success: true,
        listing: {
          nft_id: nftRow.id,
          member_id,
          price_eco_points: active ? price_eco_points : null,
          is_tradeable: active,
          listed_at: active ? now : null,
        },
      });
    } catch (error) {
      logger.error('NFT create listing exception:', error);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to create listing',
      });
    }
  }
);

/**
 * POST /api/marketplace/listings/:id/buy
 *
 * Compra un listing con eco_points. Equivale a POST /purchase pero con
 * semántica de listing: tras la compra el NFT se des-lista
 * (is_tradeable=false + attributes.marketplace_listing.status='sold')
 * para que no quede exhibido en el browse bajo el nuevo dueño.
 *
 * :id = PK `id` de nft_collection (el mismo que expone GET /nfts).
 * Body: { buyer_member_id, account_id }
 *
 * Transferencia: nftService.purchaseNFT() debita eco_points del buyer
 * (eco_points_transactions), acredita al seller y mueve owner_member_id —
 * misma secuencia compensable que /purchase.
 */
router.post(
  '/listings/:id/buy',
  validate(BuyMarketplaceListingSchema, 'body'),
  async (req: Request, res: Response) => {
    const listingId = String(req.params.id);
    const { buyer_member_id, account_id } = req.body as {
      buyer_member_id: string;
      account_id: string;
    };

    const userId = (req as any).user?.id;
    logger.debug(`NFT buy listing: user=${userId} listing=${listingId} buyer=${buyer_member_id}`);

    try {
      // ── 1. Fetch NFT (el listing ES la fila nft_collection) ───────────────
      const { data: nft, error: nftError } = await supabaseAdmin
        .from('nft_collection')
        .select('id, owner_member_id, is_tradeable, price_eco_points, nft_type, name, attributes')
        .eq('id', listingId)
        .maybeSingle();

      if (nftError) {
        logger.error('NFT buy listing: fetch failed', nftError);
        return res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to fetch listing',
        });
      }
      if (!nft) {
        return res.status(404).json({ error: 'Not Found', message: 'Listing not found' });
      }

      const nftRow = nft as {
        id: string;
        owner_member_id: string;
        is_tradeable: boolean;
        price_eco_points: number;
        nft_type: string;
        name: string;
        attributes: Record<string, unknown> | null;
      };

      // ── 2. Debe ser un listing activo ────────────────────────────────────
      if (!nftRow.is_tradeable) {
        return res.status(404).json({
          error: 'Not Found',
          message: 'Listing not found or no longer active',
        });
      }
      if (nftRow.owner_member_id === buyer_member_id) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'You cannot purchase your own listing',
        });
      }

      // ── 3. Balance del buyer (mismo chequeo que /purchase) ───────────────
      const { data: balanceRow } = await supabaseAdmin
        .from('eco_points_transactions')
        .select('balance_after')
        .eq('member_id', buyer_member_id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      const currentBalance = (balanceRow as { balance_after: number } | null)?.balance_after ?? 0;
      const price = Number(nftRow.price_eco_points ?? 0);

      if (currentBalance < price) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Insufficient eco points balance',
          details: {
            required: price,
            available: currentBalance,
            shortfall: price - currentBalance,
          },
        });
      }

      // ── 4. Transferencia atómica-ish (debit/credit/ownership) ────────────
      await purchaseNFT({
        nft_id: nftRow.id,
        buyer_member_id,
        buyer_account_id: account_id,
      });

      // ── 5. Marcar el listing como vendido (post-compra, best-effort) ─────
      const soldAt = new Date().toISOString();
      const soldAttributes = { ...(nftRow.attributes ?? {}) };
      soldAttributes['marketplace_listing'] = {
        status: 'sold',
        price_eco_points: price,
        sold_at: soldAt,
        buyer_member_id,
      };
      const { error: soldError } = await supabaseAdmin
        .from('nft_collection')
        .update({
          is_tradeable: false,
          attributes: soldAttributes,
          updated_at: soldAt,
        })
        .eq('id', nftRow.id);
      if (soldError) {
        // La compra ya se concretó — loguear y seguir (el NFT cambió de
        // dueño; lo único que queda es que siga visible en el browse).
        logger.warn('NFT buy listing: sold-marking failed (non-fatal)', {
          error: soldError.message,
        });
      }

      logger.info(
        `✓ NFT listing bought: nft_id=${nftRow.id} buyer=${buyer_member_id} price=${price}`
      );

      return res.status(200).json({
        success: true,
        listing_id: nftRow.id,
        nft_id: nftRow.id,
        eco_points_spent: price,
        new_balance: currentBalance - price,
        sold_at: soldAt,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error('NFT buy listing exception:', err);

      if (message === 'Insufficient eco points balance' || message === 'Cannot buy your own NFT') {
        return res.status(400).json({ error: 'Bad Request', message });
      }
      if (message === 'NFT not found') {
        return res.status(404).json({ error: 'Not Found', message });
      }
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to complete listing purchase',
      });
    }
  }
);

export default router;
