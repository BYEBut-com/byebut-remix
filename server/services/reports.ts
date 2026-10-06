/**
 * ByeBut Backend - Financial Reports Service
 *
 * Reportes financieros de Mercado Pago para ByeBut:
 * - Reporte de Dinero en Cuenta (Account Money) - Alta prioridad
 * - Reporte de Liberaciones (Released Money) - Alta prioridad
 * - Reconciliación automática de pagos
 * - Exportación a CSV
 * - Métricas financieras
 */

import { supabaseAdmin } from './supabaseClient.js';
import { searchPayments } from './mercadoPago.js';

// ─── Config ─────────────────────────────────────────────────────────────────

const mpAccessToken = process.env.MERCADOPAGO_ACCESS_TOKEN || '';
const FORCE_SIMULATION = process.env.FORCE_SIMULATION_MODE === 'true';

// ─── Types ──────────────────────────────────────────────────────────────────

export interface ReportParams {
  beginDate: string;
  endDate: string;
}

export interface ReconciliationResult {
  totalMovements: number;
  totalPayments: number;
  reconciled: number;
  unreconciled: number;
  reconciliationRate: number;
}

export interface FinancialMetrics {
  totalIncome: number;
  totalFees: number;
  netIncome: number;
  feeRate: number;
  totalTransactions: number;
  currency: string;
}

// ─── Mercado Pago Reports API Functions ───────────────────────────────────────

/**
 * Obtiene reporte de liberaciones de dinero (Released Money)
 * Proporciona la composición del saldo disponible
 */
export async function getReleasedMoneyReport(params: ReportParams) {
  if (FORCE_SIMULATION) {
    console.log('[Reports] Simulation mode - generating released money report');
    return {
      results: [
        {
          date: params.beginDate,
          available_balance: 1000,
          released_amount: 500,
          currency: 'ARS',
        },
      ],
      total: 1,
    };
  }

  try {
    const response = await fetch(
      `https://api.mercadopago.com/v1/account/balance_report?begin_date=${params.beginDate}&end_date=${params.endDate}`,
      {
        headers: {
          Authorization: `Bearer ${mpAccessToken}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error('Failed to fetch released money report');
    }

    const data: any = await response.json();
    return data;
  } catch (error) {
    console.error('[Reports] Error fetching released money report:', error);
    throw error;
  }
}

/**
 * Obtiene reporte de dinero en cuenta (Account Money)
 * Informa sobre transacciones que afectaron el saldo - más relevante para reconciliación
 */
export async function getAccountMoneyReport(params: ReportParams) {
  if (FORCE_SIMULATION) {
    console.log('[Reports] Simulation mode - generating account money report');
    return {
      results: [
        {
          date: params.beginDate,
          gross_amount: 100,
          net_amount: 95,
          mercado_pago_fee: 5,
          currency: 'ARS',
          type: 'payment',
        },
      ],
      total: 1,
    };
  }

  try {
    const response = await fetch(
      `https://api.mercadopago.com/v1/account/money_report?begin_date=${params.beginDate}&end_date=${params.endDate}`,
      {
        headers: {
          Authorization: `Bearer ${mpAccessToken}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error('Failed to fetch account money report');
    }

    const data: any = await response.json();
    return data;
  } catch (error) {
    console.error('[Reports] Error fetching account money report:', error);
    throw error;
  }
}

/**
 * Obtiene reporte de todas las transacciones
 * Contiene pagos, ingresos, contracargos, devoluciones
 */
export async function getAllTransactionsReport(params: ReportParams) {
  if (FORCE_SIMULATION) {
    console.log('[Reports] Simulation mode - generating all transactions report');
    return {
      results: [
        {
          date: params.beginDate,
          type: 'payment',
          amount: 100,
          currency: 'ARS',
          status: 'approved',
        },
      ],
      total: 1,
    };
  }

  try {
    const response = await fetch(
      `https://api.mercadopago.com/v1/account/all_transactions_report?begin_date=${params.beginDate}&end_date=${params.endDate}`,
      {
        headers: {
          Authorization: `Bearer ${mpAccessToken}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error('Failed to fetch all transactions report');
    }

    const data: any = await response.json();
    return data;
  } catch (error) {
    console.error('[Reports] Error fetching all transactions report:', error);
    throw error;
  }
}

/**
 * Obtiene reporte de split payments (si aplica para partners)
 * Solo relevante si ByeBut tiene modelo de revenue sharing
 */
export async function getSplitPaymentsReport(params: ReportParams) {
  if (FORCE_SIMULATION) {
    console.log('[Reports] Simulation mode - split payments not applicable');
    return {
      results: [],
      total: 0,
      message: 'Split payments not applicable for current business model',
    };
  }

  try {
    const response = await fetch(
      `https://api.mercadopago.com/v1/split_payments/search?begin_date=${params.beginDate}&end_date=${params.endDate}`,
      {
        headers: {
          Authorization: `Bearer ${mpAccessToken}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error('Failed to fetch split payments report');
    }

    const data: any = await response.json();
    return data;
  } catch (error) {
    console.error('[Reports] Error fetching split payments report:', error);
    throw error;
  }
}

// ─── Reconciliation Functions ─────────────────────────────────────────────────

/**
 * Reconcilia pagos de ByeBut con movimientos de cuenta de Mercado Pago
 */
export async function reconcilePaymentsWithAccountMoney(
  beginDate: string,
  endDate: string
): Promise<ReconciliationResult> {
  try {
    // Obtener reporte de dinero en cuenta
    const accountReport = await getAccountMoneyReport({ beginDate, endDate });

    // Obtener pagos de ByeBut en el mismo período
    const payments = await searchPayments({
      beginDate,
      endDate,
      status: 'approved',
      limit: 10000,
    });

    const accountMovements = accountReport.results || [];
    const byeButPayments = payments.results || [];

    // Conciliar pagos con movimientos de cuenta
    // Usamos monto y fecha como criterios de conciliación
    const reconciled = accountMovements.filter((movement: any) => {
      return byeButPayments.some((payment: any) => {
        const movementDate = new Date(movement.date).getTime();
        const paymentDate = new Date(payment.date_created).getTime();
        const amountMatch =
          Math.abs(payment.transaction_amount - (movement.gross_amount || 0)) < 0.01;
        const dateMatch = Math.abs(movementDate - paymentDate) < 24 * 60 * 60 * 1000; // 24 horas de tolerancia

        return amountMatch && dateMatch;
      });
    });

    const totalMovements = accountMovements.length;
    const totalPayments = payments.paging?.total || byeButPayments.length;
    const reconciledCount = reconciled.length;
    const unreconciled = totalMovements - reconciledCount;
    const reconciliationRate = totalMovements > 0 ? reconciledCount / totalMovements : 0;

    return {
      totalMovements,
      totalPayments,
      reconciled: reconciledCount,
      unreconciled,
      reconciliationRate,
    };
  } catch (error) {
    console.error('[Reports] Error reconciling payments:', error);
    throw error;
  }
}

// ─── Financial Metrics Functions ─────────────────────────────────────────────

/**
 * Calcula métricas financieras de un período
 */
export async function getFinancialMetrics(
  startDate: Date,
  endDate: Date
): Promise<FinancialMetrics> {
  try {
    const accountReport = await getAccountMoneyReport({
      beginDate: startDate.toISOString().split('T')[0] ?? '',
      endDate: endDate.toISOString().split('T')[0] ?? '',
    });

    const movements = accountReport.results || [];

    const totalIncome = movements.reduce((sum: number, movement: any) => {
      return sum + (movement.gross_amount || 0);
    }, 0);

    const totalFees = movements.reduce((sum: number, movement: any) => {
      return sum + (movement.mercado_pago_fee || 0);
    }, 0);

    const netIncome = totalIncome - totalFees;
    const feeRate = totalIncome > 0 ? totalFees / totalIncome : 0;
    const currency = movements[0]?.currency || 'ARS';

    return {
      totalIncome,
      totalFees,
      netIncome,
      feeRate,
      totalTransactions: movements.length,
      currency,
    };
  } catch (error) {
    console.error('[Reports] Error calculating financial metrics:', error);
    throw error;
  }
}

/**
 * Obtiene métricas de rendimiento de pagos
 */
export async function getPaymentPerformanceMetrics(startDate: Date, endDate: Date) {
  try {
    const [approvedPayments, rejectedPayments, pendingPayments] = await Promise.all([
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
      searchPayments({
        status: 'pending',
        beginDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        limit: 10000,
      }),
    ]);

    const approvedTotal = approvedPayments.paging?.total ?? 0;
    const rejectedTotal = rejectedPayments.paging?.total ?? 0;
    const pendingTotal = pendingPayments.paging?.total ?? 0;
    const total = approvedTotal + rejectedTotal + pendingTotal;
    const approvalRate = total > 0 ? (approvedPayments.paging?.total || 0) / total : 0;
    const rejectionRate = total > 0 ? (rejectedPayments.paging?.total || 0) / total : 0;

    return {
      total,
      approved: approvedPayments.paging?.total || 0,
      rejected: rejectedPayments.paging?.total || 0,
      pending: pendingPayments.paging?.total || 0,
      approvalRate,
      rejectionRate,
    };
  } catch (error) {
    console.error('[Reports] Error calculating payment performance metrics:', error);
    throw error;
  }
}

// ─── Export Functions ────────────────────────────────────────────────────────

/**
 * Exporta datos de reporte a CSV
 */
export async function exportReportToCSV(
  reportData: any[],
  filename: string
): Promise<{ filename: string; csv: string }> {
  try {
    // Si no hay datos, retornar CSV vacío con headers
    if (!reportData || reportData.length === 0) {
      return {
        filename,
        csv: 'No data available for export',
      };
    }

    // Obtener headers del primer objeto
    const headers = Object.keys(reportData[0]);

    // Crear línea de headers
    const headerLine = headers.join(',');

    // Crear líneas de datos
    const dataLines = reportData.map((row) => {
      return headers
        .map((header) => {
          const value = row[header];
          // Escapar comas y comillas
          const stringValue = String(value ?? '');
          if (stringValue.includes(',') || stringValue.includes('"')) {
            return `"${stringValue.replace(/"/g, '""')}"`;
          }
          return stringValue;
        })
        .join(',');
    });

    // Combinar headers y datos
    const csv = [headerLine, ...dataLines].join('\n');

    return {
      filename,
      csv,
    };
  } catch (error) {
    console.error('[Reports] Error exporting to CSV:', error);
    throw error;
  }
}

/**
 * Exporta reporte de dinero en cuenta a CSV
 */
export async function exportAccountMoneyReportToCSV(beginDate: string, endDate: string) {
  const report = await getAccountMoneyReport({ beginDate, endDate });
  const filename = `account_money_report_${beginDate}_to_${endDate}.csv`;
  return await exportReportToCSV(report.results || [], filename);
}

/**
 * Exporta reporte de liberaciones a CSV
 */
export async function exportReleasedMoneyReportToCSV(beginDate: string, endDate: string) {
  const report = await getReleasedMoneyReport({ beginDate, endDate });
  const filename = `released_money_report_${beginDate}_to_${endDate}.csv`;
  return await exportReportToCSV(report.results || [], filename);
}

// ─── Caching Functions ───────────────────────────────────────────────────────

/**
 * Guarda reporte en caché
 */
export async function cacheReport(
  reportType: string,
  params: ReportParams,
  reportData: any,
  ttlHours: number = 24
) {
  try {
    const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000).toISOString();
    const cacheKey = `${reportType}_${params.beginDate}_${params.endDate}`;

    await supabaseAdmin.from('report_cache').upsert(
      {
        cache_key: cacheKey,
        report_type: reportType,
        params: JSON.stringify(params),
        data: JSON.stringify(reportData),
        expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: 'cache_key',
      }
    );

    console.log(`[Reports] Cached report: ${cacheKey}`);
  } catch (error) {
    console.error('[Reports] Error caching report:', error);
  }
}

/**
 * Obtiene reporte desde caché
 */
export async function getCachedReport(reportType: string, params: ReportParams) {
  try {
    const cacheKey = `${reportType}_${params.beginDate}_${params.endDate}`;

    const { data, error } = await supabaseAdmin
      .from('report_cache')
      .select('*')
      .eq('cache_key', cacheKey)
      .gt('expires_at', new Date().toISOString())
      .single();

    if (error || !data) {
      return null;
    }

    return JSON.parse(data.data);
  } catch (error) {
    console.error('[Reports] Error fetching cached report:', error);
    return null;
  }
}

/**
 * Limpia caché de reportes expirados
 */
export async function cleanExpiredReportCache() {
  try {
    const { error } = await supabaseAdmin
      .from('report_cache')
      .delete()
      .lt('expires_at', new Date().toISOString());

    if (error) {
      console.error('[Reports] Error cleaning expired cache:', error);
    } else {
      console.log('[Reports] Cleaned expired report cache');
    }
  } catch (error) {
    console.error('[Reports] Error cleaning expired cache:', error);
  }
}

// ─── Automated Report Generation ────────────────────────────────────────────

/**
 * Genera reportes diarios automáticamente
 */
export async function generateDailyReports() {
  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const beginDate = yesterday.toISOString().split('T')[0];
  const endDate = now.toISOString().split('T')[0];

  try {
    console.log(`[Reports] Generating daily reports for ${beginDate} to ${endDate}`);

    // Generar reporte de dinero en cuenta
    const accountReport = await getAccountMoneyReport({
      beginDate: beginDate ?? '',
      endDate: endDate ?? '',
    });

    // Guardar en base de datos
    await supabaseAdmin.from('daily_reports').insert({
      report_type: 'account_money',
      begin_date: beginDate,
      end_date: endDate,
      data: accountReport,
      generated_at: now.toISOString(),
    });

    // Generar reporte de liberaciones
    const releasedMoneyReport = await getReleasedMoneyReport({
      beginDate: beginDate ?? '',
      endDate: endDate ?? '',
    });

    await supabaseAdmin.from('daily_reports').insert({
      report_type: 'released_money',
      begin_date: beginDate,
      end_date: endDate,
      data: releasedMoneyReport,
      generated_at: now.toISOString(),
    });

    // Generar métricas financieras
    const metrics = await getFinancialMetrics(yesterday, now);

    await supabaseAdmin.from('daily_reports').insert({
      report_type: 'financial_metrics',
      begin_date: beginDate,
      end_date: endDate,
      data: metrics,
      generated_at: now.toISOString(),
    });

    console.log('[Reports] Daily reports generated successfully');

    return {
      success: true,
      reports: ['account_money', 'released_money', 'financial_metrics'],
      date: beginDate,
    };
  } catch (error) {
    console.error('[Reports] Error generating daily reports:', error);
    throw error;
  }
}

/**
 * Obtiene reportes históricos
 */
export async function getHistoricalReports(params: {
  reportType?: string;
  beginDate?: string;
  endDate?: string;
  limit?: number;
}) {
  try {
    let query = supabaseAdmin
      .from('daily_reports')
      .select('*')
      .order('generated_at', { ascending: false });

    if (params.reportType) {
      query = query.eq('report_type', params.reportType);
    }

    if (params.beginDate) {
      query = query.gte('begin_date', params.beginDate);
    }

    if (params.endDate) {
      query = query.lte('end_date', params.endDate);
    }

    if (params.limit) {
      query = query.limit(params.limit);
    }

    const { data, error } = await query;

    if (error) {
      throw error;
    }

    return data || [];
  } catch (error) {
    console.error('[Reports] Error fetching historical reports:', error);
    throw error;
  }
}
