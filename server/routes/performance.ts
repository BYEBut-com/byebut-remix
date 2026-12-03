/**
 * Performance Monitoring Routes
 *
 * Endpoints for collecting and analyzing performance metrics
 * from the frontend and backend services.
 */

import { Router, Request, Response } from 'express';
import { requireAdmin } from '../middleware/auth.js';

const router = Router();

/**
 * POST /api/performance/report
 * Receive performance report from frontend
 */
router.post('/report', async (req: Request, res: Response) => {
  try {
    const report = req.body;

    // Validate report structure
    if (!report.metrics || !Array.isArray(report.metrics)) {
      return res.status(400).json({
        error: 'Invalid report format',
        message: 'Report must contain metrics array',
      });
    }

    // Store metrics (in production, this would go to a time-series database)
    // For now, we'll just log them
    console.log('[Performance] Received report:', {
      sessionDuration: report.sessionStart ? Date.now() - report.sessionStart : 0,
      pageLoads: report.pageLoads,
      errors: report.errors,
      metricCount: report.metrics.length,
    });

    // Analyze metrics for performance issues
    const issues = analyzePerformanceIssues(report.metrics);

    if (issues.length > 0) {
      console.warn('[Performance] Issues detected:', issues);
    }

    res.json({
      success: true,
      issues,
      summary: {
        totalMetrics: report.metrics.length,
        slowOperations: issues.length,
        avgPageLoadTime: calculateAverageMetric(report.metrics, 'page_load_time'),
      },
    });
  } catch (error) {
    console.error('[Performance] Error processing report:', error);
    res.status(500).json({
      error: 'Failed to process performance report',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }

  return;
});

/**
 * GET /api/performance/summary
 * Get performance summary for the application
 */
// /summary expone memoryUsage/cpuUsage/uptime del proceso — interno.
router.get('/summary', requireAdmin, async (req: Request, res: Response) => {
  try {
    // In production, this would aggregate metrics from a time-series database
    // For now, we'll return backend metrics
    const backendMetrics = {
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      cpu: process.cpuUsage(),
      timestamp: new Date().toISOString(),
    };

    res.json({
      backend: backendMetrics,
    });
  } catch (error) {
    console.error('[Performance] Error getting summary:', error);
    res.status(500).json({
      error: 'Failed to get performance summary',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/performance/core-web-vitals
 * Get Core Web Vitals thresholds and current values
 */
router.get('/core-web-vitals', async (req: Request, res: Response) => {
  try {
    const thresholds = {
      LCP: { good: 2500, needsImprovement: 4000 }, // Largest Contentful Paint
      FID: { good: 100, needsImprovement: 300 }, // First Input Delay
      CLS: { good: 0.1, needsImprovement: 0.25 }, // Cumulative Layout Shift
      FCP: { good: 1800, needsImprovement: 3000 }, // First Contentful Paint
      TTFB: { good: 800, needsImprovement: 1800 }, // Time to First Byte
    };

    res.json({
      thresholds,
      description: {
        LCP: 'Largest Contentful Paint - measures loading performance',
        FID: 'First Input Delay - measures interactivity',
        CLS: 'Cumulative Layout Shift - measures visual stability',
        FCP: 'First Contentful Paint - measures when content first appears',
        TTFB: 'Time to First Byte - measures server response time',
      },
    });
  } catch (error) {
    console.error('[Performance] Error getting Core Web Vitals:', error);
    res.status(500).json({
      error: 'Failed to get Core Web Vitals',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

// Helper functions

function analyzePerformanceIssues(metrics: any[]): string[] {
  const issues: string[] = [];
  const thresholds = {
    api_call: 1000,
    page_load_time: 3000,
    largest_contentful_paint: 2500,
    first_input_delay: 100,
    cumulative_layout_shift: 0.1,
  };

  for (const metric of metrics) {
    const threshold = thresholds[metric.name as keyof typeof thresholds];
    if (threshold && metric.value > threshold) {
      issues.push(`${metric.name} exceeded threshold: ${metric.value}ms > ${threshold}ms`);
    }
  }

  return issues;
}

function calculateAverageMetric(metrics: any[], name: string): number {
  const nameMetrics = metrics.filter((m) => m.name === name);
  if (nameMetrics.length === 0) return 0;

  const sum = nameMetrics.reduce((acc, m) => acc + m.value, 0);
  return sum / nameMetrics.length;
}

export default router;
