/**
 * ByeBut Backend - Carbon NFT Marketplace Routes
 *
 * Endpoints for managing Carbon Miners (NFTs), Marketplace listings,
 * Minting from CO2 credits, Claiming Yield, and Retiring/Offsetting.
 */

import express, { Request, Response } from 'express';
import axios from 'axios';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { logger } from '../services/logger.js';
import { nftMarketplaceService } from '../services/nftMarketplaceService.js';

const SIDECAR_URL = (process.env.RUST_SIDECAR_URL || 'http://127.0.0.1:8080').replace(/\/+$/, '');

const router = express.Router();

// DEPRECATED: Marketplace ahora usa Supabase como fuente de verdad
// Ver: server/services/nftMarketplaceService.ts
// La variable globalMarketplaceListings fue removida para evitar pérdida de datos

/**
 * GET /api/v1/nft/stats
 * Global marketplace and ESG impact statistics
 */
router.get(
  '/stats',
  asyncHandler(async (_req: Request, res: Response) => {
    const stats = await nftMarketplaceService.getMarketplaceStats();

    res.status(200).json({
      success: true,
      stats,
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

    const listings = await nftMarketplaceService.getListings({
      rarity: rarity as string,
      minPrice: minPrice ? Number(minPrice) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      certification: certification as string,
      sortBy: sortBy as any,
    });

    res.status(200).json({
      success: true,
      count: listings.length,
      listings,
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
    const result = await nftMarketplaceService.getUserNFTs(userId);

    res.status(200).json({
      success: true,
      ...result,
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
      res
        .status(400)
        .json({ error: 'VALIDATION_ERROR', message: 'co2Grams must be greater than 0' });
      return;
    }

    const { data: org } = await supabaseAdmin
      .from('organizations')
      .select('id')
      .eq('owner_user_id', userId)
      .single();

    const orgId = org?.id || `org-${userId}`;
    const nft = await nftMarketplaceService.mintNFT(
      userId,
      orgId,
      Number(co2Grams),
      Number(hoursDisconnected) || 10,
      customName
    );

    res.status(201).json({
      success: true,
      message: `Successfully minted ${nft.name}!`,
      nft,
    });
  })
);

/**
 * POST /api/v1/nft/claim-yield
 * Claim accumulated daily yield into user's wallet/balance.
 *
 * NOT IMPLEMENTED: no existe ledger de yield acumulado (la tabla
 * carbon_nft_yield_logs no está en el schema remoto) ni un servicio de
 * payout/wallet que acredite USD/CO2. Devolver montos o txHash inventados
 * sería datos fabricados, así que el endpoint responde 501 honesto.
 */
router.post(
  '/claim-yield',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    logger.warn(
      `[NFTMarketplace] claim-yield requested by ${userId} but yield ledger is not implemented`
    );

    res.status(501).json({
      success: false,
      error: 'YIELD_NOT_IMPLEMENTED',
      message:
        'Yield claiming is not implemented yet: there is no persisted yield ledger or payout service. No funds were moved.',
    });
  })
);

/**
 * POST /api/v1/nft/:tokenId/retire
 * Retire / Burn a Carbon NFT: retires the on-chain carbon credit (L1
 * /esg-onchain/carbon/retire) when the NFT was minted with one, and marks
 * the NFT as retired in Supabase.
 */
router.post(
  '/:tokenId/retire',
  asyncHandler(async (req: Request, res: Response) => {
    const tokenId = String(req.params.tokenId);
    const userId = req.user!.id;

    // Resolve the user's accounts to locate the NFT (nft_collection is
    // account-scoped; tokenId matches nft_id).
    const { data: memberships, error: memberError } = await supabaseAdmin
      .from('account_members')
      .select('account_id, id')
      .eq('user_id', userId)
      .eq('status', 'active');

    if (memberError) {
      return res.status(500).json({ error: 'Failed to resolve user accounts' });
    }
    const accountIds = (memberships ?? []).map((m: any) => m.account_id);
    if (accountIds.length === 0) {
      return res.status(404).json({ error: 'NFT_NOT_FOUND', message: 'No account found for user' });
    }

    // tokenId may be the NFT uuid (nft_id) or the carbon certificate id
    // (certificate_id, e.g. carbon-cert-*) — try certificate_id first since
    // that's what public verify URLs expose.
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    let nft: any = null;
    let nftError: any = null;

    const byCert = await supabaseAdmin
      .from('nft_collection')
      .select('id, nft_id, account_id, owner_member_id, attributes, name, certificate_id')
      .eq('certificate_id', tokenId)
      .in('account_id', accountIds)
      .maybeSingle();
    nft = byCert.data;
    nftError = byCert.error;

    if (!nft && !nftError && UUID_RE.test(tokenId)) {
      const byNftId = await supabaseAdmin
        .from('nft_collection')
        .select('id, nft_id, account_id, owner_member_id, attributes, name, certificate_id')
        .eq('nft_id', tokenId)
        .in('account_id', accountIds)
        .maybeSingle();
      nft = byNftId.data;
      nftError = byNftId.error;
    }

    if (nftError) {
      logger.error('[NFTMarketplace] retire lookup failed', nftError);
      return res.status(500).json({ error: 'Failed to lookup NFT' });
    }
    if (!nft) {
      return res
        .status(404)
        .json({ error: 'NFT_NOT_FOUND', message: `Carbon NFT #${tokenId} not found` });
    }

    const attrs = (nft.attributes as Record<string, unknown>) ?? {};
    if (attrs.retired === true) {
      return res.status(409).json({
        error: 'ALREADY_RETIRED',
        message: `Carbon NFT #${tokenId} was already retired.`,
      });
    }

    // Retire the on-chain carbon credit when the NFT was minted with one.
    const creditId = attrs.carbon_credit_id as string | undefined;
    // Use the owner address recorded at mint time — it may differ from the
    // current user's ref (e.g. minted under member_id).
    const ownerRef = (attrs.chain_owner_address as string | undefined) ?? `byebut:${userId}`;
    let chainRetired = false;
    let chainError: string | null = null;

    if (creditId) {
      try {
        await axios.post(
          `${SIDECAR_URL}/api/v1/esg-onchain/carbon/retire`,
          {
            credit_id: creditId,
            owner_address: ownerRef,
            reason: `Carbon NFT ${tokenId} retired via marketplace`,
          },
          {
            timeout: 8000,
            headers: process.env.SIDECAR_API_KEY
              ? { 'x-sidecar-key': process.env.SIDECAR_API_KEY }
              : {},
          }
        );
        chainRetired = true;
      } catch (error: any) {
        chainError = error?.response?.data?.message || error?.message || 'retire_failed';
        logger.warn('[NFTMarketplace] on-chain retire failed (non-fatal)', {
          creditId,
          error: chainError,
        });
      }
    }

    const retiredAt = new Date().toISOString();
    const { error: updateError } = await supabaseAdmin
      .from('nft_collection')
      .update({
        attributes: {
          ...attrs,
          retired: true,
          retired_at: retiredAt,
          retired_by: userId,
          chain_retired: chainRetired,
          chain_retire_error: chainError,
        },
      })
      .eq('id', nft.id);

    if (updateError) {
      logger.error('[NFTMarketplace] retire update failed', updateError);
      return res.status(500).json({ error: 'Failed to mark NFT as retired' });
    }

    logger.info(
      `[NFTMarketplace] User ${userId} retired Carbon NFT #${tokenId} (chain=${chainRetired})`
    );

    return res.status(200).json({
      success: true,
      message: `Carbon NFT #${tokenId} has been permanently retired.`,
      retired_on_chain: chainRetired,
      carbon_credit_id: creditId ?? null,
      certificate: {
        certificateId: `ESG-BYEBUT-${tokenId}`,
        retiredBy: userId,
        co2OffsetKg: Number(attrs.co2_offset_kg ?? 0),
        retiredAt,
        verificationUrl: `/verify/carbon_nft/${tokenId}`,
      },
    });
  })
);

/**
 * POST /api/v1/nft/listings
 * Crear listing de un Carbon NFT propio en el marketplace (Supabase).
 * Body: { tokenId, priceUSD, listingType: 'direct'|'auction', auctionEndTime? }
 * sellerId se toma del JWT — nunca del body.
 */
router.post(
  '/listings',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { tokenId, priceUSD, listingType, auctionEndTime } = req.body ?? {};

    if (!tokenId || typeof tokenId !== 'string') {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'tokenId es requerido' });
    }
    const price = Number(priceUSD);
    if (!Number.isFinite(price) || price <= 0) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'priceUSD debe ser > 0' });
    }
    if (listingType !== 'direct' && listingType !== 'auction') {
      return res
        .status(400)
        .json({ error: 'VALIDATION_ERROR', message: "listingType debe ser 'direct' o 'auction'" });
    }

    try {
      const nft = await nftMarketplaceService.createListing({
        tokenId,
        sellerId: userId,
        priceUSD: price,
        listingType,
        auctionEndTime: auctionEndTime ? new Date(auctionEndTime) : undefined,
      });
      return res.status(201).json({ success: true, listing: nft });
    } catch (error: any) {
      const msg = String(error?.message || error);
      if (msg.includes('not found') || msg.includes('not owned')) {
        return res
          .status(404)
          .json({ error: 'NFT_NOT_FOUND', message: 'NFT no encontrado o no te pertenece' });
      }
      throw error;
    }
  })
);

/**
 * POST /api/v1/nft/listings/:id/buy
 * Compra de listing — NO IMPLEMENTADO: no hay checkout de pago para NFTs
 * (carbon_nft_listings tiene precio pero no existe orden/escrow/payout).
 * Transferir el NFT sin cobrar sería regalarlo — 501 honesto.
 */
router.post(
  '/listings/:id/buy',
  asyncHandler(async (req: Request, res: Response) => {
    logger.warn(
      `[NFTMarketplace] buy attempt on listing ${req.params.id} — payment not implemented`
    );
    return res.status(501).json({
      success: false,
      error: 'PAYMENT_NOT_IMPLEMENTED',
      message:
        'La compra de Carbon NFTs aún no tiene checkout de pago integrado. No se movió ningún NFT ni fondo.',
    });
  })
);

export default router;
