/**
 * Advanced Monitoring Routes - OpenTelemetry & AI Anomaly Detection
 * 
 * Endpoints:
 * - GET /api/monitoring/dashboards - Get all dashboards
 * - GET /api/monitoring/dashboards/:id - Get specific dashboard
 * - POST /api/monitoring/dashboards - Create dashboard
 * - PUT /api/monitoring/dashboards/:id - Update dashboard
 * - DELETE /api/monitoring/dashboards/:id - Delete dashboard
 * - GET /api/monitoring/alerts - Get all alert rules
 * - GET /api/monitoring/alerts/:id - Get specific alert rule
 * - POST /api/monitoring/alerts - Create alert rule
 * - PUT /api/monitoring/alerts/:id - Update alert rule
 * - DELETE /api/monitoring/alerts/:id - Delete alert rule
 * - POST /api/monitoring/anomaly/detect - Detect anomaly in metric
 * - GET /api/monitoring/metrics/:name - Get metric history
 */

import express from 'express';
import { advancedMonitoring } from '../services/advancedMonitoringService.js';

const router = express.Router();

// ─── Dashboard Endpoints ──────────────────────────────────────────────────

/**
 * GET /api/monitoring/dashboards
 * Get all dashboards
 */
router.get('/dashboards', (req, res) => {
  try {
    const dashboards = advancedMonitoring.getAllDashboards();

    res.json({
      success: true,
      data: dashboards,
      count: dashboards.length,
    });
  } catch (error: any) {
    console.error('[AdvancedMonitoring] Error getting dashboards:', error);
    res.status(500).json({
      error: 'Failed to get dashboards',
      message: error.message,
    });
  }
});

/**
 * GET /api/monitoring/dashboards/:id
 * Get specific dashboard
 */
router.get('/dashboards/:id', (req, res) => {
  try {
    const { id } = req.params;
    const dashboard = advancedMonitoring.getDashboard(id);

    if (!dashboard) {
      return res.status(404).json({
        error: 'Dashboard not found',
      });
    }

    res.json({
      success: true,
      data: dashboard,
    });
  } catch (error: any) {
    console.error('[AdvancedMonitoring] Error getting dashboard:', error);
    res.status(500).json({
      error: 'Failed to get dashboard',
      message: error.message,
    });
  }
});

/**
 * POST /api/monitoring/dashboards
 * Create new dashboard
 */
router.post('/dashboards', (req, res) => {
  try {
    const dashboardConfig = req.body;

    if (!dashboardConfig.id || !dashboardConfig.name) {
      return res.status(400).json({
        error: 'Missing required fields: id, name',
      });
    }

    const dashboard = advancedMonitoring.createDashboard(dashboardConfig);

    res.status(201).json({
      success: true,
      data: dashboard,
      message: 'Dashboard created successfully',
    });
  } catch (error: any) {
    console.error('[AdvancedMonitoring] Error creating dashboard:', error);
    res.status(500).json({
      error: 'Failed to create dashboard',
      message: error.message,
    });
  }
});

/**
 * PUT /api/monitoring/dashboards/:id
 * Update dashboard
 */
router.put('/dashboards/:id', (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    const dashboard = advancedMonitoring.getDashboardManager().updateDashboard(id, updates);

    if (!dashboard) {
      return res.status(404).json({
        error: 'Dashboard not found',
      });
    }

    res.json({
      success: true,
      data: dashboard,
      message: 'Dashboard updated successfully',
    });
  } catch (error: any) {
    console.error('[AdvancedMonitoring] Error updating dashboard:', error);
    res.status(500).json({
      error: 'Failed to update dashboard',
      message: error.message,
    });
  }
});

/**
 * DELETE /api/monitoring/dashboards/:id
 * Delete dashboard
 */
router.delete('/dashboards/:id', (req, res) => {
  try {
    const { id } = req.params;
    const deleted = advancedMonitoring.getDashboardManager().deleteDashboard(id);

    if (!deleted) {
      return res.status(404).json({
        error: 'Dashboard not found',
      });
    }

    res.json({
      success: true,
      message: 'Dashboard deleted successfully',
    });
  } catch (error: any) {
    console.error('[AdvancedMonitoring] Error deleting dashboard:', error);
    res.status(500).json({
      error: 'Failed to delete dashboard',
      message: error.message,
    });
  }
});

// ─── Alert Endpoints ───────────────────────────────────────────────────────

/**
 * GET /api/monitoring/alerts
 * Get all alert rules
 */
router.get('/alerts', (req, res) => {
  try {
    const alerts = advancedMonitoring.getAllAlertRules();

    res.json({
      success: true,
      data: alerts,
      count: alerts.length,
    });
  } catch (error: any) {
    console.error('[AdvancedMonitoring] Error getting alerts:', error);
    res.status(500).json({
      error: 'Failed to get alerts',
      message: error.message,
    });
  }
});

/**
 * GET /api/monitoring/alerts/:id
 * Get specific alert rule
 */
router.get('/alerts/:id', (req, res) => {
  try {
    const { id } = req.params;
    const alert = advancedMonitoring.getAlertRule(id);

    if (!alert) {
      return res.status(404).json({
        error: 'Alert rule not found',
      });
    }

    res.json({
      success: true,
      data: alert,
    });
  } catch (error: any) {
    console.error('[AdvancedMonitoring] Error getting alert:', error);
    res.status(500).json({
      error: 'Failed to get alert',
      message: error.message,
    });
  }
});

/**
 * POST /api/monitoring/alerts
 * Create new alert rule
 */
router.post('/alerts', (req, res) => {
  try {
    const alertRule = req.body;

    if (!alertRule.id || !alertRule.name || !alertRule.metric) {
      return res.status(400).json({
        error: 'Missing required fields: id, name, metric',
      });
    }

    const alert = advancedMonitoring.createAlertRule(alertRule);

    res.status(201).json({
      success: true,
      data: alert,
      message: 'Alert rule created successfully',
    });
  } catch (error: any) {
    console.error('[AdvancedMonitoring] Error creating alert:', error);
    res.status(500).json({
      error: 'Failed to create alert',
      message: error.message,
    });
  }
});

/**
 * PUT /api/monitoring/alerts/:id
 * Update alert rule
 */
router.put('/alerts/:id', (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    const alert = advancedMonitoring.getAlertManager().updateAlertRule(id, updates);

    if (!alert) {
      return res.status(404).json({
        error: 'Alert rule not found',
      });
    }

    res.json({
      success: true,
      data: alert,
      message: 'Alert rule updated successfully',
    });
  } catch (error: any) {
    console.error('[AdvancedMonitoring] Error updating alert:', error);
    res.status(500).json({
      error: 'Failed to update alert',
      message: error.message,
    });
  }
});

/**
 * DELETE /api/monitoring/alerts/:id
 * Delete alert rule
 */
router.delete('/alerts/:id', (req, res) => {
  try {
    const { id } = req.params;
    const deleted = advancedMonitoring.getAlertManager().deleteAlertRule(id);

    if (!deleted) {
      return res.status(404).json({
        error: 'Alert rule not found',
      });
    }

    res.json({
      success: true,
      message: 'Alert rule deleted successfully',
    });
  } catch (error: any) {
    console.error('[AdvancedMonitoring] Error deleting alert:', error);
    res.status(500).json({
      error: 'Failed to delete alert',
      message: error.message,
    });
  }
});

// ─── Anomaly Detection Endpoints ────────────────────────────────────────────

/**
 * POST /api/monitoring/anomaly/detect
 * Detect anomaly in metric
 */
router.post('/anomaly/detect', (req, res) => {
  try {
    const { metricName, value } = req.body;

    if (!metricName || value === undefined) {
      return res.status(400).json({
        error: 'Missing required fields: metricName, value',
      });
    }

    const result = advancedMonitoring.detectAnomaly(metricName, value);

    res.json({
      success: true,
      data: result,
    });
  } catch (error: any) {
    console.error('[AdvancedMonitoring] Error detecting anomaly:', error);
    res.status(500).json({
      error: 'Failed to detect anomaly',
      message: error.message,
    });
  }
});

/**
 * GET /api/monitoring/metrics/:name/history
 * Get metric history
 */
router.get('/metrics/:name/history', (req, res) => {
  try {
    const { name } = req.params;
    
    // This would need to be exposed from the anomaly detector
    // For now, return a placeholder
    res.json({
      success: true,
      data: {
        metricName: name,
        history: [],
        message: 'Metric history not yet exposed via API',
      },
    });
  } catch (error: any) {
    console.error('[AdvancedMonitoring] Error getting metric history:', error);
    res.status(500).json({
      error: 'Failed to get metric history',
      message: error.message,
    });
  }
});

export default router;