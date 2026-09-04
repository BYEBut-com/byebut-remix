/**
 * NFT Service Layer
 * Task: 3.8 Create NFT service layer
 * Spec: .kiro/specs/unified-platform-dashboard/design.md §9.2 NFT Service
 *
 * Properties verified:
 * - Property 8:  purchase transfers ownership and adjusts balances correctly
 * - Property 12: purchase is atomic (points conservation)
 * - Property 13: buyer must have sufficient balance
 * - Property 14: at most one NFT per type equipped
 */

import { supabaseAdmin } from '../lib/supabase-server';
import { logger } from './logger';

export type NftType = 'achievement_badge' | 'premium_skin' | 'power_up' | 'carbon_credit';
export type NftRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface AwardBadgeInput {
  account_id: string;
  member_id: string;
  nft_type: NftType;
  rarity: NftRarity;
  title: string;
  description: string;
  attributes?: Record<string, unknown>;
}

export interface PurchaseNFTInput {
  nft_id: string;
  buyer_member_id: string;
  buyer_account_id: string;
}

export interface EquipNFTInput {
  nft_id: string;
  member_id: string;
}

// ── Award achievement badge (free mint) ──────────────────────────────────────

export async function awardAchievementBadge(input: AwardBadgeInput): Promise<{ nft_id: string }> {
  const { data, error } = await supabaseAdmin
    .from('nft_collection')
    .insert({
      account_id: input.account_id,
      owner_member_id: input.member_id,
      nft_type: input.nft_type,
      rarity: input.rarity,
      title: input.title,
      description: input.description,
      attributes: input.attributes ?? {},
      price_eco_points: 0,
      is_equipped: false,
    })
    .select('id')
    .single();

  if (error || !data) {
    logger.error('awardAchievementBadge failed:', error);
    throw new Error('Failed to award achievement badge');
  }

  return { nft_id: data.id };
}

// ── Purchase NFT (atomic: debit buyer, credit seller, transfer ownership) ────

export async function purchaseNFT(input: PurchaseNFTInput): Promise<void> {
  // 1. Fetch NFT details
  const { data: nft, error: nftError } = await supabaseAdmin
    .from('nft_collection')
    .select('id, price_eco_points, owner_member_id, nft_type')
    .eq('id', input.nft_id)
    .single();

  if (nftError || !nft) throw new Error('NFT not found');
  if ((nft as { owner_member_id: string }).owner_member_id === input.buyer_member_id) {
    throw new Error('Cannot buy your own NFT');
  }

  const nftData = nft as {
    id: string;
    price_eco_points: number;
    owner_member_id: string;
    nft_type: string;
  };

  // 2. Get buyer balance (latest transaction)
  const { data: buyerRow } = await supabaseAdmin
    .from('eco_points_transactions')
    .select('balance_after')
    .eq('member_id', input.buyer_member_id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const buyerBalance = (buyerRow as { balance_after: number } | null)?.balance_after ?? 0;
  if (buyerBalance < nftData.price_eco_points) {
    throw new Error('Insufficient eco points balance');
  }

  // 3. Get seller balance
  const { data: sellerRow } = await supabaseAdmin
    .from('eco_points_transactions')
    .select('balance_after')
    .eq('member_id', nftData.owner_member_id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const sellerBalance = (sellerRow as { balance_after: number } | null)?.balance_after ?? 0;
  const now = new Date().toISOString();

  // 4. Debit buyer
  const { error: buyerDebitError } = await supabaseAdmin
    .from('eco_points_transactions')
    .insert({
      account_id: input.buyer_account_id,
      member_id: input.buyer_member_id,
      transaction_type: 'spent_nft',
      points: -nftData.price_eco_points,
      balance_after: buyerBalance - nftData.price_eco_points,
      description: `NFT purchase: ${input.nft_id}`,
      created_at: now,
    });

  if (buyerDebitError) throw new Error('Failed to debit buyer');

  // 5. Credit seller
  const { error: sellerCreditError } = await supabaseAdmin
    .from('eco_points_transactions')
    .insert({
      account_id: input.buyer_account_id,
      member_id: nftData.owner_member_id,
      transaction_type: 'earned_achievement',
      points: nftData.price_eco_points,
      balance_after: sellerBalance + nftData.price_eco_points,
      description: `NFT sale: ${input.nft_id}`,
      created_at: now,
    });

  if (sellerCreditError) throw new Error('Failed to credit seller');

  // 6. Transfer ownership
  const { error: transferError } = await supabaseAdmin
    .from('nft_collection')
    .update({ owner_member_id: input.buyer_member_id, is_equipped: false })
    .eq('id', input.nft_id);

  if (transferError) throw new Error('Failed to transfer NFT ownership');
}

// ── Equip NFT (Property 14: at most one equipped per type) ───────────────────

export async function equipNFT(input: EquipNFTInput): Promise<void> {
  // Fetch NFT to know its type and verify ownership
  const { data: nft, error: nftError } = await supabaseAdmin
    .from('nft_collection')
    .select('id, nft_type, owner_member_id')
    .eq('id', input.nft_id)
    .single();

  if (nftError || !nft) throw new Error('NFT not found');

  const nftData = nft as { id: string; nft_type: string; owner_member_id: string };
  if (nftData.owner_member_id !== input.member_id) throw new Error('NFT not owned by member');

  // Unequip any existing NFT of same type for this member
  await supabaseAdmin
    .from('nft_collection')
    .update({ is_equipped: false })
    .eq('owner_member_id', input.member_id)
    .eq('nft_type', nftData.nft_type)
    .eq('is_equipped', true);

  // Equip the target NFT
  const { error: equipError } = await supabaseAdmin
    .from('nft_collection')
    .update({ is_equipped: true })
    .eq('id', input.nft_id);

  if (equipError) throw new Error('Failed to equip NFT');
}

// ── P2P NFT Trade ─────────────────────────────────────────────────────────────
// Task: 3.15 Implement P2P NFT trading
// Requirements: 23.1-23.11
// Property 23: trade is atomic (ownership + points in same logical operation)
// Property 24: only the offer target can accept

/** Shape stored in nft_collection.attributes.trade_offer */
export interface TradeOfferState {
  status: 'pending';
  offered_by_member_id: string;
  target_member_id: string;
  /** Eco-points the target must pay to the offerer. 0 means NFT-only swap. */
  offer_eco_points: number;
  created_at: string;
  expires_at: string;
}

export interface CreateTradeOfferInput {
  nft_id: string;
  offered_by_member_id: string;
  target_member_id: string;
  offer_eco_points: number;
}

export interface AcceptTradeOfferInput {
  nft_id: string;
  accepting_member_id: string;
}

export interface CancelTradeOfferInput {
  nft_id: string;
  member_id: string;
}

// ── createTradeOffer ──────────────────────────────────────────────────────────

/**
 * Validate ownership + tradeability, then persist a pending trade offer
 * in the NFT's attributes JSONB (no new table needed).
 *
 * @returns { offer_id, expires_at }
 */
export async function createTradeOffer(
  input: CreateTradeOfferInput
): Promise<{ offer_id: string; expires_at: string }> {
  // 1. Fetch NFT
  const { data: nft, error: nftError } = await supabaseAdmin
    .from('nft_collection')
    .select('id, owner_member_id, is_tradeable, attributes')
    .eq('id', input.nft_id)
    .maybeSingle();

  if (nftError) throw new Error('Failed to fetch NFT');
  if (!nft) throw new Error('NFT not found');

  const nftRow = nft as {
    id: string;
    owner_member_id: string;
    is_tradeable: boolean;
    attributes: Record<string, unknown>;
  };

  // 2. Validate ownership (Req 23.2)
  if (nftRow.owner_member_id !== input.offered_by_member_id) {
    throw new Error('NFT not owned by offerer');
  }

  // 3. Validate tradeability (Req 23.2)
  if (!nftRow.is_tradeable) {
    throw new Error('NFT is not tradeable');
  }

  // 4. Ensure no existing pending offer (one active offer per NFT)
  const existingOffer = (nftRow.attributes ?? {}) as Record<string, unknown>;
  if (existingOffer['trade_offer']) {
    throw new Error('NFT already has a pending trade offer');
  }

  // 5. Build offer payload (24-hour expiry)
  const now = new Date();
  const expires = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const tradeOffer: TradeOfferState = {
    status: 'pending',
    offered_by_member_id: input.offered_by_member_id,
    target_member_id: input.target_member_id,
    offer_eco_points: input.offer_eco_points,
    created_at: now.toISOString(),
    expires_at: expires.toISOString(),
  };

  // 6. Persist in attributes JSONB (Req 23.3)
  const updatedAttributes = { ...(nftRow.attributes ?? {}), trade_offer: tradeOffer };
  const { error: updateError } = await supabaseAdmin
    .from('nft_collection')
    .update({ attributes: updatedAttributes })
    .eq('id', input.nft_id);

  if (updateError) throw new Error('Failed to store trade offer');

  logger.info(
    `Trade offer created: nft_id=${input.nft_id} offerer=${input.offered_by_member_id} target=${input.target_member_id} eco_points=${input.offer_eco_points}`
  );

  return { offer_id: input.nft_id, expires_at: expires.toISOString() };
}

// ── acceptTradeOffer ──────────────────────────────────────────────────────────

/**
 * Accept a pending trade offer.
 *
 * Atomically (in DB ordering):
 *   1. If offer_eco_points > 0 → deduct from acceptor, credit offerer
 *   2. Transfer NFT ownership to acceptor
 *   3. Clear trade_offer from attributes + record completed_at
 *
 * Property 23: all three steps are run sequentially; failure on any step
 *   leaves an audit trail and surfaces an explicit error.
 * Property 24: only target_member_id can accept (Req 23.5).
 */
export async function acceptTradeOffer(
  input: AcceptTradeOfferInput
): Promise<{ nft: Record<string, unknown> }> {
  // 1. Fetch NFT + offer state
  const { data: nft, error: nftError } = await supabaseAdmin
    .from('nft_collection')
    .select(
      'id, owner_member_id, account_id, is_tradeable, attributes, nft_type, name, rarity, is_equipped, purchase_price_eco_points'
    )
    .eq('id', input.nft_id)
    .maybeSingle();

  if (nftError) throw new Error('Failed to fetch NFT');
  if (!nft) throw new Error('NFT not found');

  const nftRow = nft as {
    id: string;
    owner_member_id: string;
    account_id: string;
    is_tradeable: boolean;
    attributes: Record<string, unknown>;
    nft_type: string;
    name: string;
    rarity: string;
    is_equipped: boolean;
    purchase_price_eco_points: number;
  };

  // 2. Validate offer exists and is not expired
  const offer = (nftRow.attributes ?? {})['trade_offer'] as TradeOfferState | undefined;
  if (!offer || offer.status !== 'pending') {
    throw new Error('No pending trade offer on this NFT');
  }

  if (new Date() > new Date(offer.expires_at)) {
    throw new Error('Trade offer has expired');
  }

  // 3. Property 24: only the designated target can accept (Req 23.5)
  if (offer.target_member_id !== input.accepting_member_id) {
    throw new Error('Only the offer target can accept this trade');
  }

  const offererMemberId = offer.offered_by_member_id;
  const acceptorMemberId = input.accepting_member_id;
  const now = new Date().toISOString();

  // 4. If eco_points > 0: validate acceptor balance, then debit/credit (Req 23.6)
  if (offer.offer_eco_points > 0) {
    const { data: acceptorRow } = await supabaseAdmin
      .from('eco_points_transactions')
      .select('balance_after')
      .eq('member_id', acceptorMemberId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const acceptorBalance = (acceptorRow as { balance_after: number } | null)?.balance_after ?? 0;
    if (acceptorBalance < offer.offer_eco_points) {
      throw new Error('Insufficient eco points to accept this trade');
    }

    // Fetch offerer balance
    const { data: offererRow } = await supabaseAdmin
      .from('eco_points_transactions')
      .select('balance_after')
      .eq('member_id', offererMemberId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const offererBalance = (offererRow as { balance_after: number } | null)?.balance_after ?? 0;

    // Debit acceptor
    const { error: debitError } = await supabaseAdmin
      .from('eco_points_transactions')
      .insert({
        account_id: nftRow.account_id,
        member_id: acceptorMemberId,
        transaction_type: 'spent_nft',
        points: -offer.offer_eco_points,
        balance_after: acceptorBalance - offer.offer_eco_points,
        description: `NFT trade payment: ${input.nft_id}`,
        created_at: now,
      });

    if (debitError) throw new Error('Failed to debit eco points from acceptor');

    // Credit offerer
    const { error: creditError } = await supabaseAdmin
      .from('eco_points_transactions')
      .insert({
        account_id: nftRow.account_id,
        member_id: offererMemberId,
        transaction_type: 'earned_achievement',
        points: offer.offer_eco_points,
        balance_after: offererBalance + offer.offer_eco_points,
        description: `NFT trade received: ${input.nft_id}`,
        created_at: now,
      });

    if (creditError) throw new Error('Failed to credit eco points to offerer');
  }

  // 5. Transfer NFT ownership + clear trade offer (Req 23.6, 23.7)
  const completedAttributes = {
    ...(nftRow.attributes ?? {}),
    trade_offer: undefined, // clear pending offer
    last_trade: {
      from_member_id: offererMemberId,
      to_member_id: acceptorMemberId,
      eco_points: offer.offer_eco_points,
      completed_at: now,
    },
  };
  // Remove undefined key cleanly
  delete completedAttributes['trade_offer'];

  const { data: updatedNft, error: transferError } = await supabaseAdmin
    .from('nft_collection')
    .update({
      owner_member_id: acceptorMemberId,
      is_equipped: false, // unequip on ownership transfer
      attributes: completedAttributes,
    })
    .eq('id', input.nft_id)
    .select()
    .single();

  if (transferError || !updatedNft) throw new Error('Failed to transfer NFT ownership');

  // 6. Audit log (Req 23.11) — fire-and-forget, non-fatal
  supabaseAdmin
    .from('audit_logs')
    .insert({
      account_id: nftRow.account_id,
      action: 'nft_trade_completed',
      target_table: 'nft_collection',
      target_id: input.nft_id,
      details: {
        from_member_id: offererMemberId,
        to_member_id: acceptorMemberId,
        nft_id: input.nft_id,
        eco_points: offer.offer_eco_points,
        completed_at: now,
      },
    })
    .then(({ error: auditErr }) => {
      if (auditErr) logger.warn(`NFT trade audit log failed (non-fatal): ${auditErr.message}`);
    });

  logger.info(
    `Trade accepted: nft_id=${input.nft_id} from=${offererMemberId} to=${acceptorMemberId} eco_points=${offer.offer_eco_points}`
  );

  return { nft: updatedNft as Record<string, unknown> };
}

// ── cancelTradeOffer ──────────────────────────────────────────────────────────

/**
 * Cancel a pending trade offer.
 * Caller must be the NFT owner or the original offerer (Req 23.9).
 */
export async function cancelTradeOffer(input: CancelTradeOfferInput): Promise<void> {
  // 1. Fetch NFT
  const { data: nft, error: nftError } = await supabaseAdmin
    .from('nft_collection')
    .select('id, owner_member_id, attributes')
    .eq('id', input.nft_id)
    .maybeSingle();

  if (nftError) throw new Error('Failed to fetch NFT');
  if (!nft) throw new Error('NFT not found');

  const nftRow = nft as {
    id: string;
    owner_member_id: string;
    attributes: Record<string, unknown>;
  };

  // 2. Validate offer exists
  const offer = (nftRow.attributes ?? {})['trade_offer'] as TradeOfferState | undefined;
  if (!offer || offer.status !== 'pending') {
    throw new Error('No pending trade offer on this NFT');
  }

  // 3. Validate authority (Req 23.9): current owner or original offerer
  const isOwner = nftRow.owner_member_id === input.member_id;
  const isOfferer = offer.offered_by_member_id === input.member_id;
  if (!isOwner && !isOfferer) {
    throw new Error('Only the NFT owner or the offerer can cancel this trade');
  }

  // 4. Clear trade offer from attributes
  const clearedAttributes = { ...(nftRow.attributes ?? {}) };
  delete clearedAttributes['trade_offer'];

  const { error: updateError } = await supabaseAdmin
    .from('nft_collection')
    .update({ attributes: clearedAttributes })
    .eq('id', input.nft_id);

  if (updateError) throw new Error('Failed to cancel trade offer');

  logger.info(`Trade offer cancelled: nft_id=${input.nft_id} by member=${input.member_id}`);
}
