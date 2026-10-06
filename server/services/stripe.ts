/**
 * ByeBut Backend - Stripe Service
 *
 * International payments in USD via Stripe:
 * - Subscription management (Stripe Subscriptions + Products)
 * - One-time payments (PaymentIntent)
 * - Customer portal (self-serve billing management)
 * - Webhook handling with signature verification
 * - Idempotent operations
 */

import Stripe from 'stripe';
import { TRIAL_DAYS_CONST as TRIAL_DAYS } from '../config/pricing.js';
import { emitServiceWarning } from '../utils/optionalServiceLogging.js';
import { supabaseAdmin } from './supabaseClient.js';
import { webhookIdempotency } from './webhookIdempotency.js';

// ─── Config ─────────────────────────────────────────────────────────────────

const stripeSecretKey = process.env.STRIPE_SECRET_KEY || '';
const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET || '';
const STRIPE_SIMULATION_MODE = process.env.FORCE_SIMULATION_MODE === 'true' || !stripeSecretKey;

if (STRIPE_SIMULATION_MODE) {
  emitServiceWarning(
    'Stripe',
    'SIMULATION MODE — no real Stripe payments.' +
      (!stripeSecretKey
        ? ' Reason: STRIPE_SECRET_KEY not set.'
        : ' Reason: FORCE_SIMULATION_MODE=true.'),
    { required: true, force: true }
  );
} else {
  console.info('[Stripe] ✅ PRODUCTION MODE — real Stripe payments enabled.');
}

let stripe: Stripe | null = null;
if (stripeSecretKey) {
  stripe = new Stripe(stripeSecretKey, {
    apiVersion: '2026-08-26.dahlia',
    typescript: true,
    timeout: 15000,
    maxNetworkRetries: 2,
  });
}

export function isStripeConfigured(): boolean {
  return !!stripe && !STRIPE_SIMULATION_MODE;
}

export function isStripeSimulation(): boolean {
  return STRIPE_SIMULATION_MODE;
}

// ─── Types ──────────────────────────────────────────────────────────────────

export interface StripeSubscriptionRequest {
  customerEmail: string;
  customerName: string;
  seats: number;
  billingCycle: 'monthly' | 'annual';
  successUrl: string;
  cancelUrl: string;
  externalReference: string;
  metadata?: Record<string, string>;
}

export interface StripeCheckoutSession {
  id: string;
  url: string;
  externalReference: string;
  customerId?: string;
  status: 'open' | 'complete' | 'expired' | 'simulated';
  createdAt: string;
}

export interface StripeCustomerPortalSession {
  url: string;
}

export interface StripePriceResult {
  monthly: { id: string; amount: number; currency: string };
  annual: { id: string; amount: number; currency: string };
}

export interface StripeWebhookResult {
  handled: boolean;
  action: string;
  idempotent?: boolean;
  error?: string;
}

// ─── Tier Pricing (USD) ──────────────────────────────────────────────────────

export interface StripeTier {
  name: string;
  usdMonthlyPerSeat: number;
  discountPct: number;
}

export function getStripeTierPricing(seats: number): StripeTier {
  if (seats >= 1000)
    return { name: 'Custom Scale (>1000)', usdMonthlyPerSeat: 2.5, discountPct: 58 };
  if (seats >= 251)
    return { name: 'Enterprise (251-1000)', usdMonthlyPerSeat: 3.5, discountPct: 41 };
  if (seats >= 51) return { name: 'Mid-Market (51-250)', usdMonthlyPerSeat: 4.5, discountPct: 25 };
  return { name: 'Starter (1-50)', usdMonthlyPerSeat: 6.0, discountPct: 0 };
}

// Returns amount in cents
function calculateTotalCents(seats: number, billingCycle: 'monthly' | 'annual'): number {
  const tier = getStripeTierPricing(seats);
  const monthly = tier.usdMonthlyPerSeat * seats;
  const annualMult = billingCycle === 'annual' ? 0.8 : 1.0;
  const total = billingCycle === 'annual' ? monthly * 12 * annualMult : monthly * annualMult;
  return Math.round(total * 100); // cents
}

// ─── Customer Management ────────────────────────────────────────────────────

/**
 * Get or create a Stripe customer by email
 */
export async function getOrCreateCustomer(
  email: string,
  name: string,
  metadata?: Record<string, string>
): Promise<string> {
  if (!stripe) throw new Error('Stripe not configured');

  // Check if customer already exists
  const existing = await stripe.customers.list({ email, limit: 1 });
  const existingCustomer = existing.data[0];
  if (existingCustomer) {
    return existingCustomer.id;
  }

  const customer = await stripe.customers.create({
    email,
    name,
    metadata: metadata || {},
  });
  return customer.id;
}

// ─── Checkout Session ────────────────────────────────────────────────────────

/**
 * Create a Stripe Checkout Session for subscription
 */
export async function createStripeCheckoutSession(
  req: StripeSubscriptionRequest
): Promise<StripeCheckoutSession> {
  // Simulation fallback
  if (STRIPE_SIMULATION_MODE || !stripe) {
    console.log('[Stripe] Simulation — creating fake checkout session');
    return {
      id: `cs_sim_${Date.now()}`,
      url: `https://checkout.stripe.com/pay/cs_sim_${Date.now()}#fidkdWxOYHwnPyd1blpxYHZxWmxAaERgSHQ3SURsaXRhN2RDbzFMcHIwNVVOUHV3c1dVZUZCYDZjYWtRTURxd2pMajFxNnczdXBgamRiNkZQNXFXdjBHUHxxc0NxcHRqSlxXQ2xhajY2ZFFBYVAxSH01NTU3Nw==`,
      externalReference: req.externalReference,
      status: 'simulated',
      createdAt: new Date().toISOString(),
    };
  }

  try {
    const customerId = await getOrCreateCustomer(req.customerEmail, req.customerName, {
      byebut_reference: req.externalReference,
    });

    const tier = getStripeTierPricing(req.seats);
    const unitAmountCents = Math.round(tier.usdMonthlyPerSeat * 100);
    const annualMult = req.billingCycle === 'annual' ? 0.8 : 1.0;
    const finalUnitCents = Math.round(unitAmountCents * annualMult);

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: `ByeBut Enterprise — ${tier.name}`,
              description: `${req.seats} seats · ${req.billingCycle === 'annual' ? 'Annual (-20%)' : 'Monthly'} plan`,
              metadata: { seats: String(req.seats), tier: tier.name },
            },
            recurring: {
              interval: req.billingCycle === 'annual' ? 'year' : 'month',
            },
            unit_amount: finalUnitCents,
          },
          quantity: req.seats,
        },
      ],
      subscription_data: {
        trial_period_days: TRIAL_DAYS,
        metadata: {
          byebut_reference: req.externalReference,
          seats: String(req.seats),
          billing_cycle: req.billingCycle,
          ...req.metadata,
        },
      },
      metadata: {
        byebut_reference: req.externalReference,
        seats: String(req.seats),
      },
      success_url: req.successUrl,
      cancel_url: req.cancelUrl,
      allow_promotion_codes: true,
      billing_address_collection: 'required',
      tax_id_collection: { enabled: true },
    });

    return {
      id: session.id,
      url: session.url || '',
      externalReference: req.externalReference,
      customerId,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error('[Stripe] Error creating checkout session:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Failed to create Stripe checkout session'
    );
  }
}

// ─── Customer Portal ─────────────────────────────────────────────────────────

/**
 * Create a Stripe Customer Portal session (self-serve billing management)
 */
export async function createCustomerPortalSession(
  customerEmail: string,
  returnUrl: string
): Promise<StripeCustomerPortalSession> {
  if (STRIPE_SIMULATION_MODE || !stripe) {
    return { url: `${returnUrl}?portal=simulated` };
  }

  try {
    const existing = await stripe.customers.list({ email: customerEmail, limit: 1 });
    const existingCustomer = existing.data[0];
    if (!existingCustomer) {
      throw new Error(`No Stripe customer found for email: ${customerEmail}`);
    }

    const session = await stripe.billingPortal.sessions.create({
      customer: existingCustomer.id,
      return_url: returnUrl,
    });

    return { url: session.url };
  } catch (error) {
    console.error('[Stripe] Error creating portal session:', error);
    throw new Error(error instanceof Error ? error.message : 'Failed to create portal session');
  }
}

// ─── Webhook Processing ──────────────────────────────────────────────────────

/**
 * Verify Stripe webhook signature
 */
export function verifyStripeWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string
): Stripe.Event | null {
  if (!stripe || !stripeWebhookSecret) {
    console.warn('[Stripe] Webhook secret not configured — skipping signature verification');
    return null;
  }

  try {
    return stripe.webhooks.constructEvent(rawBody, signatureHeader, stripeWebhookSecret);
  } catch (error) {
    console.error('[Stripe] Webhook signature verification failed:', error);
    return null;
  }
}

/**
 * Process a verified Stripe webhook event
 */
export async function processStripeWebhook(event: Stripe.Event): Promise<StripeWebhookResult> {
  // Idempotency check — use checkProcessed + markProcessed pattern
  const cached = await webhookIdempotency.checkProcessed(event.id, event.type, 'stripe');
  if (cached) {
    return { handled: true, action: 'duplicate_ignored', idempotent: true };
  }

  try {
    let result: StripeWebhookResult;
    switch (event.type) {
      case 'checkout.session.completed':
        result = await handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session);
        break;
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
        result = await handleSubscriptionUpdated(event.data.object as Stripe.Subscription);
        break;
      case 'customer.subscription.deleted':
        result = await handleSubscriptionDeleted(event.data.object as Stripe.Subscription);
        break;
      case 'invoice.payment_succeeded':
        result = await handlePaymentSucceeded(event.data.object as Stripe.Invoice);
        break;
      case 'invoice.payment_failed':
        result = await handlePaymentFailed(event.data.object as Stripe.Invoice);
        break;
      default:
        result = { handled: false, action: `unhandled_event_type:${event.type}` };
    }
    // Cache the result for idempotency
    await webhookIdempotency.markProcessed(event.id, event.type, 'stripe', result);
    return result;
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    console.error(`[Stripe] Error processing event ${event.type}:`, msg);
    return { handled: false, action: 'error', error: msg };
  }
}

// ─── Webhook Handlers ────────────────────────────────────────────────────────

async function handleCheckoutCompleted(
  session: Stripe.Checkout.Session
): Promise<StripeWebhookResult> {
  const externalReference = session.metadata?.['byebut_reference'];
  if (!externalReference) {
    return { handled: false, action: 'no_external_reference' };
  }

  console.log(`[Stripe] ✅ Checkout completed — ref: ${externalReference}, session: ${session.id}`);

  // Mark subscription as active in our DB
  const { error } = await supabaseAdmin.from('subscriptions').upsert(
    {
      external_reference: externalReference,
      stripe_session_id: session.id,
      stripe_customer_id: String(session.customer || ''),
      status: 'active',
      plan_type: 'enterprise',
      payment_provider: 'stripe',
      currency: 'USD',
      payer_email: session.customer_details?.email || '',
      activated_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'external_reference' }
  );

  if (error) {
    console.error('[Stripe] Error upserting subscription on checkout:', error.message);
  }

  return { handled: true, action: 'checkout_activated' };
}

async function handleSubscriptionUpdated(sub: Stripe.Subscription): Promise<StripeWebhookResult> {
  const externalReference = sub.metadata?.['byebut_reference'];
  if (!externalReference) return { handled: false, action: 'no_external_reference' };

  const status = mapStripeStatus(sub.status);
  const currentPeriodEnd = (sub as { current_period_end?: number }).current_period_end;
  if (!currentPeriodEnd) {
    return { handled: false, action: 'missing_current_period_end' };
  }
  const periodEnd = new Date(currentPeriodEnd * 1000).toISOString();

  const { error } = await supabaseAdmin
    .from('subscriptions')
    .update({
      status,
      stripe_subscription_id: sub.id,
      current_period_ends_at: periodEnd,
      updated_at: new Date().toISOString(),
    })
    .eq('external_reference', externalReference);

  if (error) console.error('[Stripe] Error updating subscription:', error.message);

  return { handled: true, action: `subscription_${status}` };
}

async function handleSubscriptionDeleted(sub: Stripe.Subscription): Promise<StripeWebhookResult> {
  const externalReference = sub.metadata?.['byebut_reference'];
  if (!externalReference) return { handled: false, action: 'no_external_reference' };

  const { error } = await supabaseAdmin
    .from('subscriptions')
    .update({ status: 'cancelled', updated_at: new Date().toISOString() })
    .eq('external_reference', externalReference);

  if (error) console.error('[Stripe] Error cancelling subscription:', error.message);

  console.log(`[Stripe] Subscription cancelled — ref: ${externalReference}`);
  return { handled: true, action: 'subscription_cancelled' };
}

async function handlePaymentSucceeded(invoice: Stripe.Invoice): Promise<StripeWebhookResult> {
  console.log(
    `[Stripe] Payment succeeded — invoice: ${invoice.id}, amount: ${invoice.amount_paid / 100} ${invoice.currency}`
  );
  return { handled: true, action: 'payment_succeeded' };
}

async function handlePaymentFailed(invoice: Stripe.Invoice): Promise<StripeWebhookResult> {
  console.warn(`[Stripe] Payment failed — invoice: ${invoice.id}, customer: ${invoice.customer}`);
  // Could send an email or deactivate access after grace period — left as extension point
  return { handled: true, action: 'payment_failed' };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function mapStripeStatus(
  status: Stripe.Subscription.Status
): 'active' | 'cancelled' | 'pending' | 'expired' {
  switch (status) {
    case 'active':
    case 'trialing':
      return 'active';
    case 'canceled':
      return 'cancelled';
    case 'past_due':
    case 'unpaid':
      return 'pending';
    case 'incomplete':
    case 'incomplete_expired':
      return 'expired';
    default:
      return 'pending';
  }
}

export default {
  createStripeCheckoutSession,
  createCustomerPortalSession,
  verifyStripeWebhookSignature,
  processStripeWebhook,
  getOrCreateCustomer,
  getStripeTierPricing,
  isStripeConfigured,
  isStripeSimulation,
};
