/**
 * Carbon Offset Marketplace Routes
 *
 * Handles the purchase of carbon credits via eco_points or nft_trade.
 * Generates a carbon_credit NFT record and returns a certificate URL.
 *
 * Task:    3.7 Implement carbon offset marketplace
 * Spec:    .kiro/specs/unified-platform-dashboard/design.md §6.1 Carbon Tracking API
 *          §9.2 NFT Service
 * Req:     22.1–22.10
 *
 * Endpoint:
 *   POST /api/carbon/offset/purchase
 *     - Validates request body (account_id, member_id, co2_kg, payment_method)
 *     - Checks eco_points balance (only for payment_method = 'eco_points')
 *     - Deducts eco_points and inserts deduction record
 *     - Inserts carbon_credit NFT into nft_collection
 *     - Returns { success, transaction_id, eco_points_spent, certificate_url }
 */

import { Router, Response } from 'express';
import axios from 'axios';
import { logger } from '../../services/logger';
import { supabaseAdmin } from '../../lib/supabase-server';
import { extractJWT, authenticateUser, AuthenticatedRequest } from '../../middleware/auth';
import { validate, CarbonOffsetPurchaseSchema } from '../../schemas/dashboard';
import { anchorOnChain } from '../../services/chainAnchor.js';
import { randomInt, randomUUID } from 'crypto';

const router = Router();

// Auth required for all offset routes
router.use(extractJWT());
router.use(authenticateUser());

// ============================================
// HELPERS
// ============================================

/**
 * Calculate eco_points cost for purchasing a carbon offset.
 * 100 points per kg CO₂.
 */
function calculateEcoPointsCost(co2Kg: number): number {
  return Math.ceil(co2Kg * 100);
}

/**
 * Determine NFT rarity based on CO₂ offset amount.
 * - legendary : >= 100 kg
 * - epic      : >= 50 kg
 * - rare      : >= 10 kg
 * - common    : < 10 kg
 */
function determineRarity(co2Kg: number): 'legendary' | 'epic' | 'rare' | 'common' {
  if (co2Kg >= 100) return 'legendary';
  if (co2Kg >= 50) return 'epic';
  if (co2Kg >= 10) return 'rare';
  return 'common';
}

const SIDECAR_URL = (process.env.RUST_SIDECAR_URL || 'http://127.0.0.1:8080').replace(/\/+$/, '');

/**
 * Mint a carbon credit on ByeBut Chain L1 via /api/v1/esg-onchain/carbon/mint.
 * Best-effort: returns the credit_id or null — never throws.
 */
async function mintCarbonCreditOnChain(params: {
  certificateId: string;
  co2Kg: number;
  ownerRef: string;
}): Promise<string | null> {
  try {
    const response = await axios.post(
      `${SIDECAR_URL}/api/v1/esg-onchain/carbon/mint`,
      {
        standard: 'custom',
        amount_tonnes: params.co2Kg / 1000,
        project_id: params.certificateId,
        verifier_id: 'byebut_platform',
        owner_address: `byebut:${params.ownerRef}`,
      },
      {
        timeout: 8000,
        headers: process.env.SIDECAR_API_KEY
          ? { 'x-sidecar-key': process.env.SIDECAR_API_KEY }
          : {},
      }
    );
    const creditId = response.data?.credit_id ?? response.data?.credit?.credit_id;
    if (creditId) {
      logger.info(`✓ Carbon credit minted on-chain: ${creditId} for ${params.certificateId}`);
      return String(creditId);
    }
    logger.warn('Carbon mint on-chain: no credit_id in response', response.data);
    return null;
  } catch (error) {
    logger.warn('Carbon mint on-chain failed (non-fatal)', {
      certificateId: params.certificateId,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

// ============================================
// POST /offset/purchase
// ============================================

/**
 * POST /api/carbon/offset/purchase
 *
 * Purchase carbon credits using eco_points (or nft_trade).
 *
 * Business logic:
 * 1. Calculate eco_points cost: ceil(co2_kg * 100)
 * 2. Fetch member's current balance from eco_points_transactions
 *    (last balance_after ordered by created_at desc)
 * 3. If insufficient balance → 400
 * 4. Insert eco_points deduction (transaction_type = 'spent', balance_after = old - cost)
 * 5. Insert carbon_credit NFT into nft_collection
 *    - nft_type: 'carbon_credit'
 *    - nft_id: 'carbon-cert-<timestamp>-<random>'
 *    - rarity: 'legendary' | 'epic' | 'rare' | 'common'
 *    - attributes: { co2_offset_kg, certificate_id, issuer }
 * 6. Return { success, transaction_id, eco_points_spent, certificate_url }
 *
 * Note: no hay PDF — certificate_url apunta a la página pública de
 * verificación on-chain /verify/carbon_nft/{certificateId}.
 */
router.post(
  '/purchase',
  validate(CarbonOffsetPurchaseSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const { account_id, member_id, co2_kg, payment_method } = req.body as {
      account_id: string;
      member_id: string;
      co2_kg: number;
      payment_method: 'eco_points' | 'nft_trade';
    };

    const userId = req.user?.id;
    logger.debug(
      `Carbon offset purchase: user=${userId} account=${account_id} member=${member_id} co2_kg=${co2_kg} method=${payment_method}`
    );

    try {
      // ── 1. Verify user has access to account ────────────────────────────
      const { data: membership, error: membershipError } = await supabaseAdmin
        .from('account_members')
        .select('id')
        .eq('account_id', account_id)
        .eq('user_id', userId)
        .eq('status', 'active')
        .maybeSingle();

      if (membershipError) {
        logger.error('Carbon offset: membership check failed', membershipError);
        return res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to verify account access',
        });
      }

      if (!membership) {
        logger.warn(`Carbon offset: user ${userId} does not have access to account ${account_id}`);
        return res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have access to this account',
        });
      }

      // ── 2. Calculate cost ────────────────────────────────────────────────
      const ecoPointsCost = calculateEcoPointsCost(co2_kg);

      // ── 3. For eco_points payment: fetch and validate current balance ─────
      let currentBalance = 0;

      if (payment_method === 'eco_points') {
        const { data: balanceRow, error: balanceError } = await supabaseAdmin
          .from('eco_points_transactions')
          .select('balance_after')
          .eq('member_id', member_id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (balanceError) {
          logger.error('Carbon offset: balance fetch failed', balanceError);
          return res.status(500).json({
            error: 'Internal Server Error',
            message: 'Failed to retrieve eco_points balance',
          });
        }

        currentBalance = (balanceRow as { balance_after: number } | null)?.balance_after ?? 0;

        if (currentBalance < ecoPointsCost) {
          logger.warn(
            `Carbon offset: insufficient balance for member ${member_id} (has ${currentBalance}, needs ${ecoPointsCost})`
          );
          return res.status(400).json({
            error: 'Bad Request',
            message: 'Insufficient eco_points balance',
            details: {
              required: ecoPointsCost,
              available: currentBalance,
              shortfall: ecoPointsCost - currentBalance,
            },
          });
        }

        // ── 4. Insert eco_points deduction ───────────────────────────────────
        const newBalance = currentBalance - ecoPointsCost;

        const { data: deductionRow, error: deductionError } = await supabaseAdmin
          .from('eco_points_transactions')
          .insert({
            account_id,
            member_id,
            transaction_type: 'spent',
            points_delta: -ecoPointsCost,
            balance_after: newBalance,
            description: `Carbon offset purchase: ${co2_kg} kg CO₂`,
            reference_type: 'carbon_offset',
          })
          .select('id')
          .single();

        if (deductionError) {
          logger.error('Carbon offset: eco_points deduction failed', deductionError);
          return res.status(500).json({
            error: 'Internal Server Error',
            message: 'Failed to deduct eco_points',
          });
        }

        // ── 5. Create carbon_credit NFT ──────────────────────────────────────
        // Both nft_id and certificate_id columns are UUID — the certificate
        // id is a uuid used for mint project_id, chain anchor ref and the
        // public /verify/carbon_nft/{certificateId} URL.
        const nftId = randomUUID();
        const certificateId = randomUUID();
        const rarity = determineRarity(co2_kg);

        const { data: nftRow, error: nftError } = await supabaseAdmin
          .from('nft_collection')
          .insert({
            account_id,
            owner_member_id: member_id,
            nft_type: 'carbon_credit',
            nft_id: nftId,
            name: `Carbon Credit — ${co2_kg} kg CO₂`,
            description: `Offsets ${co2_kg} kg of CO₂. Issued by ByeBut Carbon Initiative.`,
            rarity,
            acquisition_type: 'purchased',
            acquisition_date: new Date().toISOString(),
            purchase_price_eco_points: ecoPointsCost,
            is_tradeable: true,
            is_equipped: false,
            co2_offset_kg: co2_kg,
            certificate_id: certificateId,
            attributes: {
              co2_offset_kg: co2_kg,
              certificate_id: certificateId,
              issuer: 'ByeBut Carbon Initiative',
            },
          })
          .select('id')
          .single();

        if (nftError) {
          logger.error('Carbon offset: NFT creation failed', nftError);
          // Note: deduction already occurred — log the inconsistency but return error
          // A retry-safe approach would require a DB transaction; log for manual resolution
          logger.error(
            `Carbon offset INCONSISTENCY: eco_points deducted (tx=${deductionRow.id}) but NFT creation failed. Manual remediation required.`
          );
          return res.status(500).json({
            error: 'Internal Server Error',
            message: 'Failed to create carbon credit NFT',
          });
        }

        // ── 5b. Mint carbon credit on ByeBut Chain L1 (best-effort) ──────────
        const chainOwnerRef = userId ?? member_id;
        const creditId = await mintCarbonCreditOnChain({
          certificateId,
          co2Kg: co2_kg,
          ownerRef: chainOwnerRef,
        });
        if (creditId) {
          const { data: existingNft } = await supabaseAdmin
            .from('nft_collection')
            .select('attributes')
            .eq('id', nftRow.id)
            .single();
          await supabaseAdmin
            .from('nft_collection')
            .update({
              attributes: {
                ...((existingNft?.attributes as Record<string, unknown>) ?? {}),
                carbon_credit_id: creditId,
                chain: 'byebut_l1',
                chain_owner_address: `byebut:${chainOwnerRef}`,
              },
            })
            .eq('id', nftRow.id);
        }

        // Anchor the NFT certificate on the L1 attestation ledger so the
        // public /verify/carbon_nft/{certificateId} page can prove it.
        // Best-effort: null if the sidecar is down.
        const anchor = await anchorOnChain({
          kind: 'carbon_nft',
          ref_id: certificateId,
          payload: {
            certificate_id: certificateId,
            nft_id: nftId,
            account_id,
            member_id,
            co2_offset_kg: co2_kg,
            eco_points_spent: ecoPointsCost,
            rarity,
            carbon_credit_id: creditId,
            issuer: 'ByeBut Carbon Initiative',
            issued_at: new Date().toISOString(),
          },
        });

        const certificateUrl = `/verify/carbon_nft/${certificateId}`;

        logger.info(
          `✓ Carbon offset purchased: member=${member_id} co2_kg=${co2_kg} rarity=${rarity} eco_points_spent=${ecoPointsCost} nft=${nftRow.id}`
        );

        return res.status(200).json({
          success: true,
          transaction_id: deductionRow.id,
          eco_points_spent: ecoPointsCost,
          certificate_url: certificateUrl,
          carbon_credit_id: creditId,
          chain: creditId ? 'byebut_l1' : null,
        });
      }

      // ── nft_trade payment method ─────────────────────────────────────────
      // nft_trade does not deduct eco_points. The NFT is minted directly.
      // (Full nft_trade logic reserved for future implementation; stub returns 501)
      logger.debug(`Carbon offset: nft_trade payment not yet implemented for member ${member_id}`);
      return res.status(501).json({
        error: 'Not Implemented',
        message: 'nft_trade payment method is not yet implemented',
      });
    } catch (error) {
      logger.error('Carbon offset purchase exception:', error);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to process carbon offset purchase',
      });
    }
  }
);

export default router;
