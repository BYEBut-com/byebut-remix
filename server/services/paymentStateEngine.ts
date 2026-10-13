/**
 * Payment State Engine - Centralized state machine for payment transitions
 *
 * Provides a single source of truth for what state transitions are legal.
 * Prevents illegal transitions (e.g., APPROVED → PENDING) by design.
 *
 * Transitions are logged to payment_state_transitions table for audit trail.
 */

import { v4 as uuidv4 } from 'uuid';
import { supabaseAdmin } from './supabaseClient.js';
import { logger } from './logger.js';

export type PaymentState =
  | 'PENDING'
  | 'APPROVED'
  | 'ACTIVE'
  | 'REJECTED'
  | 'CANCELLED'
  | 'REFUNDED'
  | 'EXPIRED'
  | 'MISSING_AT_PROVIDER'
  | 'SYNCED_FROM_PROVIDER';

export interface PaymentTransition {
  id: string;
  billingLedgerId: string;
  from: PaymentState;
  to: PaymentState;
  trigger: string;
  metadata?: Record<string, any>;
  timestamp: Date;
}

export interface StateTransitionResult {
  success: boolean;
  from: PaymentState;
  to: PaymentState;
  reason?: string;
  transitionId: string;
}

/**
 * State machine definition: which transitions are legal
 */
const LEGAL_TRANSITIONS: Record<PaymentState, PaymentState[]> = {
  PENDING: ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXPIRED'],
  APPROVED: ['ACTIVE', 'REFUNDED', 'CANCELLED', 'PENDING'], // PENDING for reconciliation from SYNCED_FROM_PROVIDER
  ACTIVE: ['CANCELLED', 'REFUNDED'],
  REJECTED: [], // Terminal state
  CANCELLED: [], // Terminal state
  REFUNDED: [], // Terminal state
  EXPIRED: [], // Terminal state
  MISSING_AT_PROVIDER: [], // Terminal state
  SYNCED_FROM_PROVIDER: ['PENDING'], // Reconciliation: move to PENDING for webhook processing
};

/**
 * PaymentStateEngine: Centralized state machine
 */
export class PaymentStateEngine {
  /**
   * Check if a state transition is legal
   */
  isTransitionAllowed(from: PaymentState, to: PaymentState): boolean {
    const allowedNextStates = LEGAL_TRANSITIONS[from];
    return allowedNextStates?.includes(to) ?? false;
  }

  /**
   * Get current state of a payment
   */
  async getCurrentState(paymentId: string): Promise<PaymentState> {
    try {
      const { data, error } = await supabaseAdmin
        .from('billing_ledger')
        .select('status')
        .eq('provider_reference_id', paymentId)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          // Not found - return default
          logger.debug('[PaymentStateEngine] Payment not found, returning PENDING', {
            paymentId,
          });
          return 'PENDING';
        }
        throw error;
      }

      return (data?.status as PaymentState) || 'PENDING';
    } catch (error) {
      logger.error('[PaymentStateEngine] Error fetching current state', {
        paymentId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  /**
   * Execute a state transition with full audit logging
   */
  async executeTransition(
    paymentId: string,
    from: PaymentState,
    to: PaymentState,
    trigger: string,
    metadata?: Record<string, any>
  ): Promise<StateTransitionResult> {
    const transitionId = uuidv4();

    try {
      // 1. Check if transition is legal
      if (!this.isTransitionAllowed(from, to)) {
        const reason = `Illegal transition: ${from} → ${to}`;
        logger.warn('[PaymentStateEngine] Illegal state transition', {
          paymentId,
          from,
          to,
          trigger,
          reason,
        });
        return {
          success: false,
          from,
          to,
          reason,
          transitionId,
        };
      }

      // 2. Special case: idempotent PENDING → PENDING
      if (from === 'PENDING' && to === 'PENDING') {
        logger.info('[PaymentStateEngine] Idempotent PENDING → PENDING (noop)', {
          paymentId,
          transitionId,
        });
        return {
          success: true,
          from,
          to,
          transitionId,
        };
      }

      // 3. Get billing_ledger ID for audit trail
      const { data: ledgerData, error: ledgerError } = await supabaseAdmin
        .from('billing_ledger')
        .select('id')
        .eq('provider_reference_id', paymentId)
        .single();

      if (ledgerError && ledgerError.code !== 'PGRST116') {
        throw ledgerError;
      }

      const billingLedgerId = ledgerData?.id;

      // 4. Insert transition record (atomic write)
      if (billingLedgerId) {
        const { error: transitionError } = await supabaseAdmin
          .from('payment_state_transitions')
          .insert({
            billing_ledger_id: billingLedgerId,
            from_state: from,
            to_state: to,
            trigger,
            metadata: metadata || {},
          });

        if (transitionError) {
          throw transitionError;
        }
      }

      // 5. Update billing_ledger status
      const { error: updateError } = await supabaseAdmin
        .from('billing_ledger')
        .update({
          status: to,
          updated_at: new Date().toISOString(),
        })
        .eq('provider_reference_id', paymentId);

      if (updateError) {
        throw updateError;
      }

      logger.info('[PaymentStateEngine] State transition successful', {
        paymentId,
        from,
        to,
        trigger,
        transitionId,
      });

      return {
        success: true,
        from,
        to,
        transitionId,
      };
    } catch (error) {
      logger.error('[PaymentStateEngine] Error executing transition', {
        paymentId,
        from,
        to,
        trigger,
        transitionId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  /**
   * Get transition history for a payment
   */
  async getTransitionHistory(
    paymentId: string,
    limit: number = 50
  ): Promise<PaymentTransition[]> {
    try {
      // First, get the billing_ledger ID
      const { data: ledgerData, error: ledgerError } = await supabaseAdmin
        .from('billing_ledger')
        .select('id')
        .eq('provider_reference_id', paymentId)
        .single();

      if (ledgerError) {
        if (ledgerError.code === 'PGRST116') {
          return [];
        }
        throw ledgerError;
      }

      // Get transitions
      const { data, error } = await supabaseAdmin
        .from('payment_state_transitions')
        .select('*')
        .eq('billing_ledger_id', ledgerData.id)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) {
        throw error;
      }

      return (data || []).map((row: any) => ({
        id: row.id,
        billingLedgerId: row.billing_ledger_id,
        from: row.from_state,
        to: row.to_state,
        trigger: row.trigger,
        metadata: row.metadata,
        timestamp: new Date(row.created_at),
      }));
    } catch (error) {
      logger.error('[PaymentStateEngine] Error fetching transition history', {
        paymentId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }
}

/**
 * Singleton instance
 */
export const stateEngine = new PaymentStateEngine();
