import { Router, Request, Response } from 'express';
import axios from 'axios';
import { AuthenticatedRequest, authenticateUser, extractJWT } from '../middleware/auth.js';
import { logger } from '../services/logger.js';
import { userRateLimiter } from '../middleware/rateLimiter.js';
import { supabaseAdmin } from '../lib/supabase-server.js';
import { createCheckoutPreference } from '../services/mercadoPago.js';
import { getOrderDeliveryStatus } from '../services/carbonOrderDelivery.js';

const router = Router();
const PREDICTION_SIDECAR_URL = process.env.RUST_PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087';
// :8087 exige x-sidecar-key en todas las rutas no-health (mismo patrón que predictions-rust.ts)
const SIDECAR_HEADERS = {
  'x-sidecar-key': process.env.SIDECAR_API_KEY || '',
};

// POST /api/v1/marketplace/list
router.post(
  '/list',
  userRateLimiter,
  extractJWT(),
  authenticateUser(),
  async (req: Request, res: Response) => {
    try {
      const sellerId = (req as AuthenticatedRequest).user?.id;
      if (!sellerId) {
        return res
          .status(401)
          .json({ error: 'UNAUTHORIZED', message: 'Authenticated seller is required' });
      }

      const { credits_amount, price_usd_per_credit, co2_offset_tonnes } = req.body;
      const response = await axios.post(
        `${PREDICTION_SIDECAR_URL}/api/v1/marketplace/list`,
        {
          seller_id: sellerId,
          credits_amount,
          price_usd_per_credit,
          co2_offset_tonnes,
        },
        { headers: SIDECAR_HEADERS }
      );
      return res.status(201).json(response.data);
    } catch (error) {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      logger.error('CARBON_MARKETPLACE_LIST_FAILED', {
        error: error instanceof Error ? error.message : String(error),
      });
      return res.status(status || 502).json({
        error: 'Failed to create carbon listing',
      });
    }
  }
);

// GET /api/v1/carbon-marketplace/balance — créditos comprados (completed) del buyer.
// carbon_orders es el ledger: balance = SUM(credits_purchased) de órdenes completed.
router.get('/balance', extractJWT(), authenticateUser(), async (req: Request, res: Response) => {
  try {
    const buyerId = (req as AuthenticatedRequest).user?.id;
    if (!buyerId) {
      return res.status(401).json({ error: 'UNAUTHORIZED' });
    }
    const { data: orders, error } = await supabaseAdmin
      .from('carbon_orders')
      .select('id, listing_id, credits_purchased, total_usd, status, created_at')
      .eq('buyer_id', buyerId)
      .order('created_at', { ascending: false });
    if (error) {
      return res.status(500).json({ error: 'Failed to fetch carbon orders' });
    }
    const balance = (orders ?? [])
      .filter((o) => o.status === 'completed')
      .reduce((sum, o) => sum + Number(o.credits_purchased || 0), 0);
    return res.json({ buyer_id: buyerId, balance_credits: balance, orders: orders ?? [] });
  } catch (error) {
    logger.error('CARBON_BALANCE_FAILED', {
      error: error instanceof Error ? error.message : String(error),
    });
    return res.status(500).json({ error: 'Failed to compute carbon balance' });
  }
});

// POST /api/v1/carbon-marketplace/buy — sandbox settlement flow:
// listing → carbon_orders(pending) → Mercado Pago order → webhook marca completed.
// Los "credits" comprados quedan registrados en carbon_orders (ledger interno:
// GET /balance = SUM(credits_purchased) de órdenes completed).
//
// NOTA DE ENTREGA (audit P3 2026-11-27): al aprobarse el pago, el webhook de
// Mercado Pago marca la orden `completed` y `deliverCarbonOrder()` ancla la
// compra en ByeBut Chain L1 (kind='carbon_order_fulfillment') persistiendo
// delivery_status en carbon_orders. Eso es una ATTESTATION de la compra —
// NO es retiro de crédito en registry (Verra/GS) ni transferencia de token
// on-chain (no existe contrato deployado). Estado consultable en
// GET /orders/:id/delivery. Ver docs/CARBON_DOMAIN.md §4c.
router.post(
  '/buy',
  userRateLimiter,
  extractJWT(),
  authenticateUser(),
  async (req: Request, res: Response) => {
    try {
      const buyerId = (req as AuthenticatedRequest).user?.id;
      const buyerEmail = (req as AuthenticatedRequest).user?.email as string | undefined;
      if (!buyerId) {
        return res
          .status(401)
          .json({ error: 'UNAUTHORIZED', message: 'Authenticated buyer is required' });
      }

      const listingId = typeof req.body?.listing_id === 'string' ? req.body.listing_id : '';
      if (!listingId) {
        return res.status(400).json({ error: 'listing_id required' });
      }

      const { data: listing, error: listingError } = await supabaseAdmin
        .from('carbon_listings')
        .select('id, seller_id, credits_amount, price_usd_per_credit, co2_offset_tonnes, status')
        .eq('id', listingId)
        .maybeSingle();

      if (listingError || !listing) {
        return res.status(404).json({ error: 'LISTING_NOT_FOUND' });
      }
      if (listing.status !== 'listed' || listing.seller_id === buyerId) {
        return res.status(400).json({ error: 'LISTING_NOT_PURCHASABLE' });
      }

      const requested = Number(req.body?.credits_amount);
      const credits =
        Number.isFinite(requested) && requested > 0
          ? Math.min(requested, Number(listing.credits_amount))
          : Number(listing.credits_amount);
      const unitPrice = Number(listing.price_usd_per_credit);
      const totalUsd = Number((credits * unitPrice).toFixed(4));

      const { data: order, error: orderError } = await supabaseAdmin
        .from('carbon_orders')
        .insert({
          buyer_id: buyerId,
          listing_id: listing.id,
          credits_purchased: credits,
          total_usd: totalUsd,
          status: 'pending',
        })
        .select('id')
        .single();

      if (orderError || !order) {
        logger.error('CARBON_ORDER_CREATE_FAILED', { error: orderError?.message });
        return res.status(500).json({ error: 'Failed to create carbon order' });
      }

      const externalReference = `cbc_${order.id}`;
      // Checkout Pro (preferences API): flujo redirect real de MP.
      // Orders API quedó descartada: exige payment_method.id/token (cargo
      // directo con tarjeta), no sirve para checkout web sin datos de tarjeta.
      const mpOrder = await createCheckoutPreference({
        items: [
          {
            title: `Carbon Credits ${credits} — ByeBut`,
            quantity: 1,
            unitPrice: totalUsd,
            currencyId: 'USD',
          },
        ],
        payerEmail: buyerEmail || 'buyer@byebut.local',
        externalReference,
        backUrls: {
          success: `${process.env.BYEBUT_PUBLIC_URL || 'https://byebut.com'}/carbon?payment_status=approved`,
          failure: `${process.env.BYEBUT_PUBLIC_URL || 'https://byebut.com'}/carbon?payment_status=rejected`,
          pending: `${process.env.BYEBUT_PUBLIC_URL || 'https://byebut.com'}/carbon?payment_status=pending`,
        },
        autoReturn: 'all',
      });

      return res.status(201).json({
        order_id: order.id,
        external_reference: externalReference,
        credits_purchased: credits,
        total_usd: totalUsd,
        checkout_url: mpOrder.initPoint,
        status: 'pending_payment',
      });
    } catch (error) {
      logger.error('CARBON_BUY_FAILED', {
        error: error instanceof Error ? error.message : String(error),
      });
      return res.status(502).json({
        error: 'SETTLEMENT_FAILED',
        message: error instanceof Error ? error.message : 'Failed to create checkout',
      });
    }
  }
);

// GET /api/v1/carbon-marketplace/orders/:id/delivery — estado de entrega de
// una orden del buyer autenticado. Combina carbon_orders.delivery_status con
// la attestation L1 (fuente verificable vía getAnchor).
router.get(
  '/orders/:id/delivery',
  extractJWT(),
  authenticateUser(),
  async (req: Request, res: Response) => {
    try {
      const buyerId = (req as AuthenticatedRequest).user?.id;
      const orderId = typeof req.params.id === 'string' ? req.params.id : '';
      if (!buyerId || !orderId) {
        return res.status(401).json({ error: 'UNAUTHORIZED' });
      }

      const { data: order, error } = await supabaseAdmin
        .from('carbon_orders')
        .select('id, buyer_id, status')
        .eq('id', orderId)
        .maybeSingle();

      if (error || !order) {
        return res.status(404).json({ error: 'ORDER_NOT_FOUND' });
      }
      if (order.buyer_id !== buyerId) {
        return res.status(403).json({ error: 'FORBIDDEN' });
      }

      const delivery = await getOrderDeliveryStatus(orderId);
      if (!delivery) {
        return res.status(404).json({ error: 'ORDER_NOT_FOUND' });
      }
      return res.json(delivery);
    } catch (error) {
      logger.error('CARBON_ORDER_DELIVERY_FAILED', {
        error: error instanceof Error ? error.message : String(error),
      });
      return res.status(500).json({ error: 'Failed to fetch order delivery status' });
    }
  }
);

// GET /api/v1/marketplace/listings
router.get('/listings', async (_req: Request, res: Response) => {
  try {
    const response = await axios.get(`${PREDICTION_SIDECAR_URL}/api/v1/marketplace/listings`, {
      headers: SIDECAR_HEADERS,
    });
    return res.json(response.data);
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    logger.error('CARBON_MARKETPLACE_LISTINGS_FAILED', {
      error: error instanceof Error ? error.message : String(error),
    });
    return res.status(status || 502).json({
      error: 'Failed to fetch carbon listings',
    });
  }
});

// GET /api/v1/marketplace/stats
router.get('/stats', async (_req: Request, res: Response) => {
  try {
    const response = await axios.get(`${PREDICTION_SIDECAR_URL}/api/v1/marketplace/stats`, {
      headers: SIDECAR_HEADERS,
    });
    return res.json(response.data);
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    logger.error('CARBON_MARKETPLACE_STATS_FAILED', {
      error: error instanceof Error ? error.message : String(error),
    });
    return res.status(status || 502).json({
      error: 'Failed to fetch market stats',
    });
  }
});

// GET /api/v1/marketplace/health
router.get('/health', async (_req: Request, res: Response) => {
  try {
    const response = await axios.get(`${PREDICTION_SIDECAR_URL}/api/v1/marketplace/health`, {
      headers: SIDECAR_HEADERS,
    });
    return res.json(response.data);
  } catch (error) {
    logger.error('CARBON_MARKETPLACE_HEALTH_FAILED', {
      error: error instanceof Error ? error.message : String(error),
    });
    return res.status(502).json({
      status: 'degraded',
      error: 'Prediction sidecar marketplace unreachable',
    });
  }
});

export default router;
