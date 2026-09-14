/**
 * Mercado Pago Payments Module
 * 
 * Handles all payment query and search functions.
 * This module focuses on retrieving and analyzing payment data.
 */

import { Payment } from 'mercadopago';

// ─── Client Instances (will be initialized from main module) ─────────────────────

let paymentClient: Payment;
let FORCE_SIMULATION: boolean;

/**
 * Initialize payments module with required dependencies
 */
export function initializePaymentsModule(deps: {
  paymentClient: Payment;
  FORCE_SIMULATION: boolean;
}): void {
  paymentClient = deps.paymentClient;
  FORCE_SIMULATION = deps.FORCE_SIMULATION;
  console.log('[MercadoPago] Payments module initialized');
}

// ─── Payment Query Functions ───────────────────────────────────────────────────

/**
 * Obtiene un pago por su ID
 */
export async function getPaymentById(paymentId: string) {
  if (FORCE_SIMULATION) {
    return {
      id: paymentId,
      status: 'approved',
      transaction_amount: 100,
      currency_id: 'ARS',
      date_created: new Date().toISOString(),
      external_reference: 'SIM-REF',
    };
  }

  try {
    const payment = await paymentClient.get({ id: paymentId });
    return payment;
  } catch (error) {
    console.error('[MercadoPago] Error fetching payment:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Failed to fetch payment'
    );
  }
}

/**
 * Busca pagos con filtros avanzados
 */
export async function searchPayments(params: {
  externalReference?: string;
  status?: string;
  payerId?: string;
  paymentMethodId?: string;
  beginDate?: string;
  endDate?: string;
  range?: string;
  sort?: string;
  criteria?: string;
  limit?: number;
  offset?: number;
}) {
  if (FORCE_SIMULATION) {
    return {
      results: [
        {
          id: `sim-${Date.now()}`,
          status: params.status || 'approved',
          transaction_amount: 100,
          currency_id: 'ARS',
          date_created: new Date().toISOString(),
          external_reference: params.externalReference || 'SIM-REF',
          payment_method_id: params.paymentMethodId || 'visa',
        },
      ],
      paging: { total: 1, limit: params.limit || 50, offset: params.offset || 0 },
    };
  }

  try {
    const searchParams: any = {
      limit: params.limit || 50,
      offset: params.offset || 0,
    };

    if (params.externalReference) {
      searchParams.external_reference = params.externalReference;
    }

    if (params.status) {
      searchParams.status = params.status;
    }

    if (params.payerId) {
      searchParams['payer.id'] = params.payerId;
    }

    if (params.paymentMethodId) {
      searchParams.payment_method_id = params.paymentMethodId;
    }

    if (params.beginDate) {
      searchParams.begin_date = params.beginDate;
    }

    if (params.endDate) {
      searchParams.end_date = params.endDate;
    }

    if (params.range) {
      searchParams.range = params.range;
    }

    if (params.sort) {
      searchParams.sort = params.sort;
    }

    if (params.criteria) {
      searchParams.criteria = params.criteria;
    }

    const payments = await paymentClient.search(searchParams);

    return payments;
  } catch (error) {
    console.error('[MercadoPago] Error searching payments:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Failed to search payments'
    );
  }
}

/**
 * Busca pagos con paginación
 */
export async function searchPaymentsPaginated(params: {
  externalReference?: string;
  status?: string;
  payerId?: string;
  paymentMethodId?: string;
  beginDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}) {
  const pageSize = params.pageSize || 50;
  const offset = (params.page || 0) * pageSize;

  const payments = await searchPayments({
    externalReference: params.externalReference,
    status: params.status,
    payerId: params.payerId,
    paymentMethodId: params.paymentMethodId,
    beginDate: params.beginDate,
    endDate: params.endDate,
    limit: pageSize,
    offset,
  });

  return {
    results: payments.results,
    pagination: {
      currentPage: params.page || 0,
      pageSize,
      total: payments.paging?.total || 0,
      totalPages: Math.ceil((payments.paging?.total || 0) / pageSize),
    },
  };
}

/**
 * Obtiene métricas de ingresos para un período
 */
export async function getRevenueMetrics(startDate: Date, endDate: Date) {
  const payments = await searchPayments({
    status: 'approved',
    beginDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
    limit: 10000,
  });
  const results = payments.results ?? [];

  const totalRevenue = results.reduce((sum: number, payment: any) => {
    return sum + (payment.transaction_amount || 0);
  }, 0);

  const byMethod = results.reduce((acc: Record<string, number>, payment: any) => {
    const method = payment.payment_method_id || 'unknown';
    acc[method] = (acc[method] || 0) + (payment.transaction_amount || 0);
    return acc;
  }, {} as Record<string, number>);

  const totalPayments = payments.paging?.total || results.length;
  const averageTicket = totalPayments > 0 ? totalRevenue / totalPayments : 0;

  return {
    totalRevenue,
    totalPayments,
    averageTicket,
    byMethod,
    currency: results[0]?.currency_id || 'ARS',
  };
}

/**
 * Obtiene tasa de aprobación por método de pago
 */
export async function getApprovalRateByMethod(startDate: Date, endDate: Date) {
  const [approvedPayments, rejectedPayments] = await Promise.all([
    searchPayments({
      status: 'approved',
      beginDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      limit: 10000,
    }),
    searchPayments({
      status: 'rejected',
      beginDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      limit: 10000,
    }),
  ]);

  const byMethod: Record<string, { approved: number; rejected: number }> = {};
  const approvedResults = approvedPayments.results ?? [];
  const rejectedResults = rejectedPayments.results ?? [];

  approvedResults.forEach((payment: any) => {
    const method = payment.payment_method_id || 'unknown';
    if (!byMethod[method]) {
      byMethod[method] = { approved: 0, rejected: 0 };
    }
    byMethod[method].approved++;
  });

  rejectedResults.forEach((payment: any) => {
    const method = payment.payment_method_id || 'unknown';
    if (!byMethod[method]) {
      byMethod[method] = { approved: 0, rejected: 0 };
    }
    byMethod[method].rejected++;
  });

  const approvalRates = Object.entries(byMethod).map(([method, counts]) => {
    const total = counts.approved + counts.rejected;
    const approvalRate = total > 0 ? counts.approved / total : 0;
    
    return {
      method,
      approvalRate,
      total,
      approved: counts.approved,
      rejected: counts.rejected,
    };
  });

  return approvalRates;
}

/**
 * Obtiene pagos recientes (últimas 24 horas)
 */
export async function getRecentPayments(limit: number = 50) {
  return await searchPayments({
    beginDate: 'NOW-24HOURS',
    endDate: 'NOW',
    range: 'date_created',
    sort: 'date_created',
    criteria: 'desc',
    limit,
  });
}

/**
 * Obtiene pagos de una suscripción específica
 */
export async function getPaymentsBySubscription(externalReference: string) {
  const payments = await searchPayments({
    externalReference,
    status: 'approved',
    limit: 100,
  });
  const results = payments.results ?? [];

  // Ordenar por fecha de creación
  const sorted = results.sort((a: any, b: any) =>
    new Date(b.date_created).getTime() - new Date(a.date_created).getTime()
  );

  return sorted;
}

/**
 * Obtiene pagos recurrentes
 */
export async function getRecurringPayments(days: number = 30) {
  return await searchPayments({
    status: 'approved',
    beginDate: `NOW-${days}DAYS`,
    endDate: 'NOW',
    limit: 1000,
  });
}

/**
 * Busca pagos por email de pagador
 */
export async function searchPaymentsByEmail(payerEmail: string) {
  const payments = await searchPayments({
    limit: 100,
  });
  const results = payments.results ?? [];

  // Filtrar por email en resultados
  const filtered = results.filter((payment: any) =>
    payment.payer?.email === payerEmail
  );

  return filtered;
}
