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
import { createCheckoutPreference } from '../services/mercadoPago.js';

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
 * Compra de listing de Verdes NFT — flujo real con Mercado Pago Checkout Pro:
 *   1. Valida listing activo + no es propio.
 *   2. Crea nft_orders (status 'pending') — tabla de la migración
 *      20261208000002; índice único parcial garantiza 1 orden pending/listing.
 *   3. Crea preference MP con external_reference `cnft_<orderId>`.
 *   4. El webhook de MP (mercadoPago.ts, prefijo cnft_) marca la orden
 *      completed/failed y ejecuta buyListing() → transfiere el NFT.
 * Devuelve { checkout_url } — el cliente redirige al checkout de MP.
 */
router.post(
  '/listings/:id/buy',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const buyerEmail = (req.user as any)?.email as string | undefined;
    const listingId = String(req.params.id);

    const { data: listing, error: listingError } = await supabaseAdmin
      .from('carbon_nft_listings')
      .select('id, token_id, seller_id, price_usd, is_active, listing_type')
      .eq('id', listingId)
      .maybeSingle();

    if (listingError || !listing) {
      return res.status(404).json({ error: 'LISTING_NOT_FOUND' });
    }
    if (!listing.is_active) {
      return res.status(400).json({ error: 'LISTING_NOT_ACTIVE' });
    }
    if (listing.seller_id === userId) {
      return res.status(400).json({ error: 'CANNOT_BUY_OWN_LISTING' });
    }
    if (listing.listing_type === 'auction') {
      return res
        .status(400)
        .json({
          error: 'AUCTION_NOT_SUPPORTED',
          message: 'Las subastas aún no tienen compra directa.',
        });
    }

    const priceUsd = Number(listing.price_usd);
    if (!Number.isFinite(priceUsd) || priceUsd <= 0) {
      return res.status(400).json({ error: 'INVALID_PRICE' });
    }

    // Orden pending — el índice único parcial nft_orders_pending_listing_idx
    // rechaza una segunda orden pending sobre el mismo listing (23505).
    const { data: order, error: orderError } = await supabaseAdmin
      .from('nft_orders')
      .insert({
        listing_id: listing.id,
        token_id: listing.token_id,
        buyer_id: userId,
        seller_id: listing.seller_id,
        price_usd: priceUsd,
        mp_external_reference: null, // se setea tras crear la preference
      })
      .select('id')
      .single();

    if (orderError || !order) {
      if (orderError?.code === '23505') {
        return res.status(409).json({
          error: 'ORDER_ALREADY_PENDING',
          message: 'Ya existe una orden de compra pendiente para este NFT.',
        });
      }
      logger.error('[NFTMarketplace] nft_orders insert failed', orderError);
      return res.status(500).json({ error: 'Failed to create purchase order' });
    }

    const externalReference = `cnft_${order.id}`;
    const publicUrl = process.env.BYEBUT_PUBLIC_URL || 'https://byebut.com';

    try {
      const mpOrder = await createCheckoutPreference({
        items: [
          {
            title: `Verdes NFT #${listing.token_id} — ByeBut`,
            quantity: 1,
            unitPrice: priceUsd,
            currencyId: 'USD',
          },
        ],
        payerEmail: buyerEmail || 'buyer@byebut.local',
        externalReference,
        backUrls: {
          success: `${publicUrl}/dashboard/nft?payment_status=approved`,
          failure: `${publicUrl}/dashboard/nft?payment_status=rejected`,
          pending: `${publicUrl}/dashboard/nft?payment_status=pending`,
        },
        autoReturn: 'all',
      });

      await supabaseAdmin
        .from('nft_orders')
        .update({ mp_external_reference: externalReference })
        .eq('id', order.id);

      return res.status(201).json({
        success: true,
        order_id: order.id,
        external_reference: externalReference,
        token_id: listing.token_id,
        price_usd: priceUsd,
        checkout_url: mpOrder.initPoint,
        status: 'pending_payment',
      });
    } catch (mpError) {
      // MP falló → la orden pending queda huérfana; la marcamos failed para
      // no bloquear el listing con el índice único de órdenes pending.
      await supabaseAdmin
        .from('nft_orders')
        .update({ status: 'failed' })
        .eq('id', order.id)
        .eq('status', 'pending');
      logger.error('[NFTMarketplace] MP checkout failed', mpError);
      return res.status(502).json({
        error: 'CHECKOUT_FAILED',
        message: 'No se pudo crear el checkout de pago. Reintentá.',
      });
    }
  })
);

export default router;
