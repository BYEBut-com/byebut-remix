/**
 * @fileoverview Barrel exports for MercadoPago module
 * 
 * IMPORTANT: This file is manually maintained (not auto-generated).
 * Each export comes from its primary/unique source to prevent duplicates
 * and conflicts. If you add new functions, add them here explicitly.
 * 
 * Principles:
 * - One function = One source file (no duplicates)
 * - auth.ts is the single source for token/mode functions
 * - client.ts only re-exports auth functions + SDK config
 * - oauth.ts is being eliminated (merged into auth.ts)
 */

// ============================================================================
// Auth & Token Management (SINGLE SOURCE: auth.ts)
// ============================================================================
export {
  getCurrentAccessToken,
  isSimulationMode,
  isProductionMode,
  initializeAuthModule,
  getClientCredentialsToken,
  ensureValidAccessToken,
  refreshAccessToken,
  loadAccessTokenFromDatabase,
  getAccessTokenStatus,
} from './auth.js';

// ============================================================================
// Client & SDK Configuration (only re-exports from auth + SDK specific)
// ============================================================================
export { 
  client, 
  getPublicKey,
  isConfigured, // FIXED: isConfigured comes from client.ts, not auth.ts
} from './client.js';

// ============================================================================
// Payments
// ============================================================================
export {
  initializePaymentsModule, // FIXED: Was initializePaymentClient (doesn't exist)
  getPaymentById,
  searchPayments,
  searchPaymentsPaginated,
  getRevenueMetrics,
  getApprovalRateByMethod,
  getRecentPayments,
  getPaymentsBySubscription,
  getRecurringPayments,
  searchPaymentsByEmail,
} from './payments.js';

// ============================================================================
// Subscriptions
// ============================================================================
export {
  initializeSubscriptionsModule, // FIXED: Was initializeSubscriptionClient (doesn't exist)
  createSubscriptionPlan,
  createFamilySubscription,
  createFamilySubscriptionWithCardToken,
  createSubscriptionWithCardToken,
  validateCardToken,
} from './subscriptions.js';

// ============================================================================
// Pricing (SINGLE SOURCE for pricing functions)
// ============================================================================
export {
  getTierPricing, // FIXED: Only import once from pricing.ts
  calculateProrating,
  updateSubscriptionWithProrating,
  changeFamilyPlanWithProrating,
  changeEnterprisePlanWithProrating,
  getCorporateTier,
} from './pricing.js';

// ============================================================================
// Webhooks
// ============================================================================
export {
  verifyWebhookSignature,
  processWebhook,
} from './webhooks.js';

// ============================================================================
// Mappers
// ============================================================================
export {
  determinePlanType,
  calculateMaxDevices,
  mapPaymentStatus,
} from './mappers.js';

// ============================================================================
// Checkout
// ============================================================================
export { initializeCheckoutModule } from './checkout.js';

// ============================================================================
// Orders
// ============================================================================
export { initializeOrdersModule } from './orders.js';

// ============================================================================
// Refunds
// ============================================================================
export { initializeRefundsModule } from './refunds.js';

// ============================================================================
// Types (SINGLE SOURCE: types.ts)
// ============================================================================
export type {
  SubscriptionPlanRequest, // FIXED: Only import once from types.ts
  SubscriptionPlanResponse,
  WebhookEvent,
  WebhookProcessingResult,
  SubscriptionRecord,
  PaymentRecord,
  ProratingCalculation,
} from './types.js';
