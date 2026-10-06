/**
 * Mercado Pago Types Module
 *
 * Contains all TypeScript interfaces and types used across the Mercado Pago integration.
 * This is a low-risk module with pure type definitions.
 */

export interface SubscriptionPlanRequest {
  reason: string;
  externalReference: string;
  payerEmail: string;
  seats: number;
  amountPerSeat: number;
  totalAmount: number;
  currency: string;
  billingCycle: 'monthly' | 'annual';
  backUrl: string;
  clientName: string;
  segment: 'enterprise' | 'family' | 'individual';
  taxId: string;
}

export interface SubscriptionPlanResponse {
  id: string;
  preapprovalPlanId: string;
  initPoint: string;
  status: string;
  reason: string;
  externalReference: string;
  createdAt: string;
}

export interface WebhookEvent {
  id: string;
  topic:
    | 'payment'
    | 'preapproval'
    | 'preapproval_plan'
    | 'merchant_order'
    | 'point_integration'
    | 'automatic-payments';
  resource: string;
  action: string;
  receivedAt: string;
  // Card Updater specific fields
  data?: {
    customer_id?: string;
    new_card_id?: number;
    old_card_id?: number;
  };
}

export interface WebhookProcessingResult {
  handled: boolean;
  action: string;
  payment?: PaymentRecord;
  subscription?: SubscriptionRecord;
  order?: any; // For Orders API merchant order events
  idempotent?: boolean;
  error?: string;
}

export interface SubscriptionRecord {
  id: string;
  userId: string;
  status: 'trial' | 'active' | 'cancelled' | 'expired' | 'pending';
  planType: 'free' | 'family' | 'enterprise';
  externalReference: string;
  mpPaymentId?: string;
  mpPreapprovalId?: string;
  amount?: number;
  currency?: string;
  activatedAt?: string;
  currentPeriodEndsAt?: string;
  maxDevices?: number;
  oldCardId?: number; // For Card Updater
  newCardId?: number; // For Card Updater
}

export interface PaymentRecord {
  id: string;
  status: 'approved' | 'pending' | 'rejected' | 'cancelled' | 'refunded';
  externalReference: string;
  transactionAmount: number;
  currency: string;
  payerEmail: string;
  paymentMethod: string;
  processedAt: string;
}

/**
 * Interfaz para cálculo de prorrateo
 */
export interface ProratingCalculation {
  oldPlan: {
    id: string;
    amount: number;
    periodEnd: string;
  };
  newPlan: {
    id: string;
    amount: number;
  };
  calculation: {
    daysRemaining: number;
    daysInPeriod: number;
    oldPlanDailyRate: number;
    newPlanDailyRate: number;
    dailyDifference: number;
    proratedAmount: number;
    creditIfDowngrade: number;
    isUpgrade: boolean;
  };
}
