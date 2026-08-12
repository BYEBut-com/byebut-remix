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
      let query = supabaseAdmin
        .from('analytics_reports')
        .select('*')
        .eq('created_by', userId);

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
    rules.enum('report_type', ['usage_summary', 'screen_time_analysis', 'compliance_report', 'performance_report', 'custom_report'], true),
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
      organization_id 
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
    const { name, description, report_config, schedule_enabled, schedule_config, is_active } = req.body;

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

      const { error } = await supabaseAdmin
        .from('analytics_reports')
        .delete()
        .eq('id', id);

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
      const reportData = await generateReportData(existing.report_type, existing.report_config, userId);

      // Update last generated timestamp
      const { data: report, error } = await supabaseAdmin
        .from('analytics_reports')
        .update({ 
          last_generated_at: new Date().toISOString(),
          report_data: reportData 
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
  })
);

/**
 * POST /api/reports/:id/schedule
 * Schedule report generation
 */
router.post(
  '/:id/schedule',
  validateParams([rules.uuid('id')]),
  validateBody([
    rules.boolean('enabled', true),
    rules.object('schedule_config', true),
  ]),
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
          updated_at: new Date().toISOString()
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

export default router;
