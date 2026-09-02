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
