/**
 * Analytics Reports Routes
 *
 * Endpoints for managing analytics reports (FASE 5 - Advanced Family Management)
 *
 * Endpoints:
 *   GET    /api/reports              - List all reports for an organization
 *   POST   /api/reports              - Create new report
 *   GET    /api/reports/:id          - Get report details
 *   PUT    /api/reports/:id          - Update report
 *   DELETE /api/reports/:id          - Delete report
 *   POST   /api/reports/:id/generate - Generate report immediately
 *   POST   /api/reports/:id/schedule - Schedule report generation
 */

import express, { Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateBody, validateParams, rules } from '../middleware/validation.js';
import { auditLog, extractIp } from '../services/auditLogger.js';
import {
  getReleasedMoneyReport,
  getAccountMoneyReport,
  getAllTransactionsReport,
  getSplitPaymentsReport,
  reconcilePaymentsWithAccountMoney,
  getFinancialMetrics,
  getPaymentPerformanceMetrics,
  exportAccountMoneyReportToCSV,
  exportReleasedMoneyReportToCSV,
  generateDailyReports,
  getHistoricalReports,
  getCachedReport,
  cacheReport,
  cleanExpiredReportCache,
} from '../services/reports.js';

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

/**
 * GET /api/reports
 * List all reports for an organization
 */
router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { organization_id, report_type, is_active } = req.query;

    try {
      // Build query
      let query = supabaseAdmin.from('analytics_reports').select('*').eq('created_by', userId);

      if (organization_id) {
        query = query.eq('organization_id', organization_id);
      }

      if (report_type) {
        query = query.eq('report_type', report_type);
      }

      if (is_active !== undefined) {
        query = query.eq('is_active', is_active === 'true');
      }

      const { data: reports, error } = await query.order('created_at', { ascending: false });

      if (error) {
        return res.status(400).json({ error: 'FETCH_FAILED', message: error.message });
      }

      res.status(200).json({
        reports: reports || [],
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch reports' });
    }

    return;
  })
);

/**
 * POST /api/reports
 * Create a new report
 */
router.post(
  '/',
  validateBody([
    rules.string('name', true, 1, 255),
    rules.string('description', false, 0, 1000),
    rules.enum(
      'report_type',
      [
        'usage_summary',
        'screen_time_analysis',
        'compliance_report',
        'performance_report',
        'custom_report',
      ],
      true
    ),
    rules.object('report_config', false),
    rules.boolean('schedule_enabled', false),
    rules.object('schedule_config', false),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const {
      name,
      description,
      report_type,
      report_config,
      schedule_enabled,
      schedule_config,
      organization_id,
    } = req.body;

    try {
      const { data: report, error } = await supabaseAdmin
        .from('analytics_reports')
        .insert({
          name,
          description: description || '',
          report_type,
          report_config: report_config || {},
          schedule_enabled: schedule_enabled || false,
          schedule_config: schedule_config || null,
          organization_id: organization_id || null,
          created_by: userId,
          is_active: true,
          last_generated_at: null,
        })
        .select()
        .single();

      if (error) {
        return res.status(400).json({ error: 'CREATE_FAILED', message: error.message });
      }

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'report_created',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { report_type, name },
      });

      res.status(201).json({
        message: 'Report created successfully',
        report,
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to create report' });
    }

    return;
  })
);

/**
 * GET /api/reports/:id
 * Get report details
 */
router.get(
  '/:id',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params as Record<string, string>;

    try {
      const { data: report, error } = await supabaseAdmin
        .from('analytics_reports')
        .select('*')
        .eq('id', id)
        .eq('created_by', userId)
        .single();

      if (error || !report) {
        return res.status(404).json({ error: 'REPORT_NOT_FOUND', message: 'Report not found' });
      }

      res.status(200).json({
        report,
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch report' });
    }

    return;
  })
);

/**
 * PUT /api/reports/:id
 * Update report
 */
router.put(
  '/:id',
  validateParams([rules.uuid('id')]),
  validateBody([
    rules.string('name', false, 1, 255),
    rules.string('description', false, 0, 1000),
    rules.object('report_config', false),
    rules.boolean('schedule_enabled', false),
    rules.object('schedule_config', false),
    rules.boolean('is_active', false),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params as Record<string, string>;
    const { name, description, report_config, schedule_enabled, schedule_config, is_active } =
      req.body;

    try {
      // Verify ownership
      const { data: existing, error: fetchError } = await supabaseAdmin
        .from('analytics_reports')
        .select('*')
        .eq('id', id)
        .eq('created_by', userId)
        .single();

      if (fetchError || !existing) {
        return res.status(404).json({ error: 'REPORT_NOT_FOUND', message: 'Report not found' });
      }

      // Update report
      const updateData: Record<string, any> = {
        updated_at: new Date().toISOString(),
      };

      if (name !== undefined) updateData.name = name;
      if (description !== undefined) updateData.description = description;
      if (report_config !== undefined) updateData.report_config = report_config;
      if (schedule_enabled !== undefined) updateData.schedule_enabled = schedule_enabled;
      if (schedule_config !== undefined) updateData.schedule_config = schedule_config;
      if (is_active !== undefined) updateData.is_active = is_active;

      const { data: report, error } = await supabaseAdmin
        .from('analytics_reports')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (error) {
        return res.status(400).json({ error: 'UPDATE_FAILED', message: error.message });
      }

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'report_updated',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { reportId: id },
      });

      res.status(200).json({
        message: 'Report updated successfully',
        report,
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to update report' });
    }

    return;
  })
);

/**
 * DELETE /api/reports/:id
 * Delete report
 */
router.delete(
  '/:id',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params as Record<string, string>;

    try {
      // Verify ownership
      const { data: existing, error: fetchError } = await supabaseAdmin
        .from('analytics_reports')
        .select('*')
        .eq('id', id)
        .eq('created_by', userId)
        .single();

      if (fetchError || !existing) {
        return res.status(404).json({ error: 'REPORT_NOT_FOUND', message: 'Report not found' });
      }

      const { error } = await supabaseAdmin.from('analytics_reports').delete().eq('id', id);

      if (error) {
        return res.status(400).json({ error: 'DELETE_FAILED', message: error.message });
      }

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'report_deleted',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { reportId: id },
      });

      res.status(200).json({
        message: 'Report deleted successfully',
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to delete report' });
    }

    return;
  })
);

/**
 * POST /api/reports/:id/generate
 * Generate report immediately
 */
router.post(
  '/:id/generate',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params as Record<string, string>;

    try {
      // Verify ownership
      const { data: existing, error: fetchError } = await supabaseAdmin
        .from('analytics_reports')
        .select('*')
        .eq('id', id)
        .eq('created_by', userId)
        .single();

      if (fetchError || !existing) {
        return res.status(404).json({ error: 'REPORT_NOT_FOUND', message: 'Report not found' });
      }

      // Generate report data based on type
      const reportData = await generateReportData(
        existing.report_type,
        existing.report_config,
        userId
      );

      // Update last generated timestamp
      const { data: report, error } = await supabaseAdmin
        .from('analytics_reports')
        .update({
          last_generated_at: new Date().toISOString(),
          report_data: reportData,
        })
        .eq('id', id)
        .select()
        .single();

      if (error) {
        return res.status(400).json({ error: 'GENERATE_FAILED', message: error.message });
      }

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'report_generated',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { reportId: id, report_type: existing.report_type },
      });

      res.status(200).json({
        message: 'Report generated successfully',
        report,
        data: reportData,
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to generate report' });
    }

    return;
  })
);

/**
 * POST /api/reports/:id/schedule
 * Schedule report generation
 */
router.post(
  '/:id/schedule',
  validateParams([rules.uuid('id')]),
  validateBody([rules.boolean('enabled', true), rules.object('schedule_config', true)]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params as Record<string, string>;
    const { enabled, schedule_config } = req.body;

    try {
      // Verify ownership
      const { data: existing, error: fetchError } = await supabaseAdmin
        .from('analytics_reports')
        .select('*')
        .eq('id', id)
        .eq('created_by', userId)
        .single();

      if (fetchError || !existing) {
        return res.status(404).json({ error: 'REPORT_NOT_FOUND', message: 'Report not found' });
      }

      const { data: report, error } = await supabaseAdmin
        .from('analytics_reports')
        .update({
          schedule_enabled: enabled,
          schedule_config: schedule_config,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();

      if (error) {
        return res.status(400).json({ error: 'SCHEDULE_FAILED', message: error.message });
      }

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'report_scheduled',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { reportId: id, enabled },
      });

      res.status(200).json({
        message: 'Report schedule updated successfully',
        report,
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to schedule report' });
    }

    return;
  })
);

/**
 * Helper function to generate report data based on type
 */
async function generateReportData(reportType: string, config: any, userId: string): Promise<any> {
  switch (reportType) {
    case 'usage_summary':
      return generateUsageSummary(config, userId);
    case 'screen_time_analysis':
      return generateScreenTimeAnalysis(config, userId);
    case 'compliance_report':
      return generateComplianceReport(config, userId);
    case 'performance_report':
      return generatePerformanceReport(config, userId);
    case 'custom_report':
      return generateCustomReport(config, userId);
    default:
      return {};
  }
}

async function generateUsageSummary(config: any, userId: string): Promise<any> {
  // Generate usage summary data from database
  const { data: devices } = await supabaseAdmin
    .from('child_devices')
    .select('id, device_name, device_type')
    .eq('parent_user_id', userId);

  return {
    total_devices: devices?.length || 0,
    devices: devices || [],
    generated_at: new Date().toISOString(),
  };
}

async function generateScreenTimeAnalysis(config: any, userId: string): Promise<any> {
  // Generate screen time analysis data
  return {
    total_screen_time: 0,
    by_device: [],
    by_app: [],
    generated_at: new Date().toISOString(),
  };
}

async function generateComplianceReport(config: any, userId: string): Promise<any> {
  // Generate compliance report data
  return {
    compliance_score: 0,
    violations: [],
    generated_at: new Date().toISOString(),
  };
}

async function generatePerformanceReport(config: any, userId: string): Promise<any> {
  // Generate performance report data
  return {
    performance_metrics: {},
    generated_at: new Date().toISOString(),
  };
}

async function generateCustomReport(config: any, userId: string): Promise<any> {
  // Generate custom report data based on config
  return {
    custom_data: {},
    generated_at: new Date().toISOString(),
  };
}

// ─── Mercado Pago Financial Reports Endpoints ───────────────────────────────

/**
 * GET /api/reports/financial/released-money
 * Get released money report (composición del saldo disponible)
 */
router.get(
  '/financial/released-money',
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const { beginDate, endDate } = req.query;

      if (!beginDate || !endDate) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'beginDate and endDate are required (ISO 8601 format)',
        });
      }

      // Check cache first
      const cached = await getCachedReport('released_money', {
        beginDate: beginDate as string,
        endDate: endDate as string,
      });

      if (cached) {
        return res.status(200).json({
          success: true,
          cached: true,
          report: cached,
        });
      }

      const report = await getReleasedMoneyReport({
        beginDate: beginDate as string,
        endDate: endDate as string,
      });

      // Cache the result
      await cacheReport(
        'released_money',
        {
          beginDate: beginDate as string,
          endDate: endDate as string,
        },
        report
      );

      res.status(200).json({
        success: true,
        cached: false,
        report,
      });
    } catch (error) {
      console.error('[Reports] Error fetching released money report:', error);
      res.status(500).json({
        error: 'REPORT_FETCH_FAILED',
        message: error instanceof Error ? error.message : 'Failed to fetch released money report',
      });
    }

    return;
  })
);

/**
 * GET /api/reports/financial/account-money
 * Get account money report (transacciones que afectaron el saldo)
 */
router.get(
  '/financial/account-money',
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const { beginDate, endDate } = req.query;

      if (!beginDate || !endDate) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'beginDate and endDate are required (ISO 8601 format)',
        });
      }

      // Check cache first
      const cached = await getCachedReport('account_money', {
        beginDate: beginDate as string,
        endDate: endDate as string,
      });

      if (cached) {
        return res.status(200).json({
          success: true,
          cached: true,
          report: cached,
        });
      }

      const report = await getAccountMoneyReport({
        beginDate: beginDate as string,
        endDate: endDate as string,
      });

      // Cache the result
      await cacheReport(
        'account_money',
        {
          beginDate: beginDate as string,
          endDate: endDate as string,
        },
        report
      );

      res.status(200).json({
        success: true,
        cached: false,
        report,
      });
    } catch (error) {
      console.error('[Reports] Error fetching account money report:', error);
      res.status(500).json({
        error: 'REPORT_FETCH_FAILED',
        message: error instanceof Error ? error.message : 'Failed to fetch account money report',
      });
    }

    return;
  })
);

/**
 * GET /api/reports/financial/all-transactions
 * Get all transactions report
 */
router.get(
  '/financial/all-transactions',
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const { beginDate, endDate } = req.query;

      if (!beginDate || !endDate) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'beginDate and endDate are required (ISO 8601 format)',
        });
      }

      const report = await getAllTransactionsReport({
        beginDate: beginDate as string,
        endDate: endDate as string,
      });

      res.status(200).json({
        success: true,
        report,
      });
    } catch (error) {
      console.error('[Reports] Error fetching all transactions report:', error);
      res.status(500).json({
        error: 'REPORT_FETCH_FAILED',
        message: error instanceof Error ? error.message : 'Failed to fetch all transactions report',
      });
    }

    return;
  })
);

/**
 * GET /api/reports/financial/split-payments
 * Get split payments report (solo si aplica para partners)
 */
router.get(
  '/financial/split-payments',
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const { beginDate, endDate } = req.query;

      if (!beginDate || !endDate) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'beginDate and endDate are required (ISO 8601 format)',
        });
      }

      const report = await getSplitPaymentsReport({
        beginDate: beginDate as string,
        endDate: endDate as string,
      });

      res.status(200).json({
        success: true,
        report,
      });
    } catch (error) {
      console.error('[Reports] Error fetching split payments report:', error);
      res.status(500).json({
        error: 'REPORT_FETCH_FAILED',
        message: error instanceof Error ? error.message : 'Failed to fetch split payments report',
      });
    }

    return;
  })
);

/**
 * GET /api/reports/financial/dashboard
 * Get consolidated financial dashboard
 */
router.get(
  '/financial/dashboard',
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const { beginDate, endDate } = req.query;

      if (!beginDate || !endDate) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'beginDate and endDate are required (ISO 8601 format)',
        });
      }

      const startDate = new Date(beginDate as string);
      const endDateObj = new Date(endDate as string);

      const [releasedMoney, accountMoney, reconciliation, financialMetrics, paymentPerformance] =
        await Promise.all([
          getReleasedMoneyReport({
            beginDate: beginDate as string,
            endDate: endDate as string,
          }),
          getAccountMoneyReport({
            beginDate: beginDate as string,
            endDate: endDate as string,
          }),
          reconcilePaymentsWithAccountMoney(beginDate as string, endDate as string),
          getFinancialMetrics(startDate, endDateObj),
          getPaymentPerformanceMetrics(startDate, endDateObj),
        ]);

      res.status(200).json({
        success: true,
        dashboard: {
          releasedMoney,
          accountMoney,
          reconciliation,
          financialMetrics,
          paymentPerformance,
        },
      });
    } catch (error) {
      console.error('[Reports] Error fetching financial dashboard:', error);
      res.status(500).json({
        error: 'DASHBOARD_FETCH_FAILED',
        message: error instanceof Error ? error.message : 'Failed to fetch financial dashboard',
      });
    }

    return;
  })
);

/**
 * POST /api/reports/financial/reconcile
 * Reconcile payments with account money
 */
router.post(
  '/financial/reconcile',
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const { beginDate, endDate } = req.body;

      if (!beginDate || !endDate) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'beginDate and endDate are required (ISO 8601 format)',
        });
      }

      const reconciliation = await reconcilePaymentsWithAccountMoney(beginDate, endDate);

      res.status(200).json({
        success: true,
        reconciliation,
      });
    } catch (error) {
      console.error('[Reports] Error reconciling payments:', error);
      res.status(500).json({
        error: 'RECONCILIATION_FAILED',
        message: error instanceof Error ? error.message : 'Failed to reconcile payments',
      });
    }

    return;
  })
);

/**
 * GET /api/reports/financial/metrics
 * Get financial metrics for a period
 */
router.get(
  '/financial/metrics',
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const { beginDate, endDate } = req.query;

      if (!beginDate || !endDate) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'beginDate and endDate are required (ISO 8601 format)',
        });
      }

      const startDate = new Date(beginDate as string);
      const endDateObj = new Date(endDate as string);

      const metrics = await getFinancialMetrics(startDate, endDateObj);

      res.status(200).json({
        success: true,
        metrics,
      });
    } catch (error) {
      console.error('[Reports] Error calculating financial metrics:', error);
      res.status(500).json({
        error: 'METRICS_CALCULATION_FAILED',
        message: error instanceof Error ? error.message : 'Failed to calculate financial metrics',
      });
    }

    return;
  })
);

/**
 * GET /api/reports/financial/export/account-money
 * Export account money report to CSV
 */
router.get(
  '/financial/export/account-money',
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const { beginDate, endDate } = req.query;

      if (!beginDate || !endDate) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'beginDate and endDate are required (ISO 8601 format)',
        });
      }

      const { csv, filename } = await exportAccountMoneyReportToCSV(
        beginDate as string,
        endDate as string
      );

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(csv);
    } catch (error) {
      console.error('[Reports] Error exporting account money report:', error);
      res.status(500).json({
        error: 'EXPORT_FAILED',
        message: error instanceof Error ? error.message : 'Failed to export report',
      });
    }

    return;
  })
);

/**
 * GET /api/reports/financial/export/released-money
 * Export released money report to CSV
 */
router.get(
  '/financial/export/released-money',
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const { beginDate, endDate } = req.query;

      if (!beginDate || !endDate) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'beginDate and endDate are required (ISO 8601 format)',
        });
      }

      const { csv, filename } = await exportReleasedMoneyReportToCSV(
        beginDate as string,
        endDate as string
      );

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(csv);
    } catch (error) {
      console.error('[Reports] Error exporting released money report:', error);
      res.status(500).json({
        error: 'EXPORT_FAILED',
        message: error instanceof Error ? error.message : 'Failed to export report',
      });
    }

    return;
  })
);

/**
 * POST /api/reports/financial/generate-daily
 * Generate daily reports (admin only)
 */
router.post(
  '/financial/generate-daily',
  asyncHandler(async (req: Request, res: Response) => {
    try {
      // Verify admin role
      if (req.user?.role !== 'admin') {
        return res.status(403).json({
          error: 'FORBIDDEN',
          message: 'Only admins can generate daily reports',
        });
      }

      const result = await generateDailyReports();

      res.status(200).json({
        ...result,
        success: true,
      });
    } catch (error) {
      console.error('[Reports] Error generating daily reports:', error);
      res.status(500).json({
        error: 'DAILY_REPORTS_FAILED',
        message: error instanceof Error ? error.message : 'Failed to generate daily reports',
      });
    }

    return;
  })
);

/**
 * GET /api/reports/financial/historical
 * Get historical reports
 */
router.get(
  '/financial/historical',
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const { reportType, beginDate, endDate, limit } = req.query;

      const reports = await getHistoricalReports({
        reportType: reportType as string,
        beginDate: beginDate as string,
        endDate: endDate as string,
        limit: limit ? parseInt(limit as string) : undefined,
      });

      res.status(200).json({
        success: true,
        reports,
        total: reports.length,
      });
    } catch (error) {
      console.error('[Reports] Error fetching historical reports:', error);
      res.status(500).json({
        error: 'HISTORICAL_REPORTS_FAILED',
        message: error instanceof Error ? error.message : 'Failed to fetch historical reports',
      });
    }
  })
);

/**
 * POST /api/reports/financial/clean-cache
 * Clean expired report cache (admin only)
 */
router.post(
  '/financial/clean-cache',
  asyncHandler(async (req: Request, res: Response) => {
    try {
      // Verify admin role
      if (req.user?.role !== 'admin') {
        return res.status(403).json({
          error: 'FORBIDDEN',
          message: 'Only admins can clean cache',
        });
      }

      await cleanExpiredReportCache();

      res.status(200).json({
        success: true,
        message: 'Expired cache cleaned successfully',
      });
    } catch (error) {
      console.error('[Reports] Error cleaning cache:', error);
      res.status(500).json({
        error: 'CACHE_CLEAN_FAILED',
        message: error instanceof Error ? error.message : 'Failed to clean cache',
      });
    }

    return;
  })
);

export default router;
