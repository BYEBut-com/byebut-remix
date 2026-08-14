/**
 * Advanced Monitoring Service - OpenTelemetry & AI Anomaly Detection
 * 
 * Purpose:
 * - Distributed tracing with OpenTelemetry
 * - Advanced metrics collection and aggregation
 * - AI-powered anomaly detection
 * - Custom dashboards and alerting
 * 
 * Requirements: FASE 4.2 - Advanced monitoring
 */

import { trace, context, Context, Span, SpanStatusCode } from '@opentelemetry/api';
import { NodeTracerProvider } from '@opentelemetry/sdk-trace-node';
import { SimpleSpanProcessor } from '@opentelemetry/sdk-trace-base';
import { Resource } from '@opentelemetry/resources';
import { SemanticResourceAttributes } from '@opentelemetry/semantic-conventions';
import { ConsoleSpanExporter } from '@opentelemetry/sdk-trace-node';
import { metrics, MeterProvider, Meter } from '@opentelemetry/api';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { diag, DiagConsoleLogger } from '@opentelemetry/api';

// ─── Types ──────────────────────────────────────────────────────────────────

export interface MetricData {
  name: string;
  value: number;
  timestamp: string;
  labels: Record<string, string>;
  metricType: 'counter' | 'gauge' | 'histogram';
}

export interface TraceData {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  operationName: string;
  startTime: string;
  endTime: string;
  duration: number;
  status: string;
  tags: Record<string, string>;
  logs: Array<{ timestamp: string; level: string; message: string }>;
}

export interface AnomalyDetectionResult {
  isAnomaly: boolean;
  confidence: number;
  anomalyType: 'spike' | 'drop' | 'pattern' | 'drift';
  severity: 'low' | 'medium' | 'high' | 'critical';
  timestamp: string;
  metricName: string;
  expectedValue: number;
  actualValue: number;
  explanation: string;
  suggestedAction: string;
}

export interface DashboardConfig {
  id: string;
  name: string;
  description: string;
  refreshInterval: number; // seconds
  panels: DashboardPanel[];
  layout: {
    rows: number;
    columns: number;
  };
}

export interface DashboardPanel {
  id: string;
  title: string;
  type: 'line' | 'bar' | 'gauge' | 'table' | 'stat' | 'heatmap';
  query: string;
  metrics: string[];
  timeframe: string;
  visualization: {
    color?: string;
    yAxis?: {
      min?: number;
      max?: number;
      label?: string;
    };
    showLegend?: boolean;
  };
}

export interface AlertRule {
  id: string;
  name: string;
  metric: string;
  condition: 'greater_than' | 'less_than' | 'equals' | 'not_equals' | 'percentage_change';
  threshold: number;
  severity: 'info' | 'warning' | 'critical';
  duration: number; // seconds
  enabled: boolean;
  notificationChannels: string[];
}

// ─── OpenTelemetry Setup ─────────────────────────────────────────────────────

class OpenTelemetryService {
  private tracerProvider: NodeTracerProvider;
  private meterProvider: MeterProvider;
  private meter: Meter;
  private metrics: Map<string, any> = new Map();

  constructor(serviceName: string = 'byebut-backend') {
    // Set up diagnostics logger
    diag.setLogger(new DiagConsoleLogger());

    // Create resource
    const resource = new Resource({
      [SemanticResourceAttributes.SERVICE_NAME]: serviceName,
      [SemanticResourceAttributes.SERVICE_VERSION]: '1.0.0',
      [SemanticResourceAttributes.DEPLOYMENT_ENVIRONMENT]: process.env.NODE_ENV || 'development',
    });

    // Initialize tracer provider
    this.tracerProvider = new NodeTracerProvider({ resource });
    
    // Add console exporter (in production, use OTLP exporter)
    const consoleExporter = new ConsoleSpanExporter();
    this.tracerProvider.addSpanProcessor(new SimpleSpanProcessor(consoleExporter));
    
    this.tracerProvider.register();

    // Initialize meter provider
    this.meterProvider = new MeterProvider({ resource });
    
    // Add metric reader (in production, use OTLP exporter)
    const metricReader = new PeriodicExportingMetricReader({
      exporter: {
        export: async (metrics) => {
          // In production, this would send to OTLP endpoint
          console.log('[Metrics Export]', metrics);
        },
      },
      exportIntervalMillis: 60000, // Export every 60 seconds
    });
    
    this.meterProvider.addMetricReader(metricReader);
    metrics.setGlobalMeterProvider(this.meterProvider);

    // Get meter
    this.meter = this.meterProvider.getMeter(serviceName);

    // Initialize standard metrics
    this.initializeStandardMetrics();
  }

  private initializeStandardMetrics() {
    // HTTP request counter
    this.metrics.set('http_requests_total', this.meter.createCounter('http_requests_total', {
      description: 'Total number of HTTP requests',
    }));

    // HTTP request duration
    this.metrics.set('http_request_duration_ms', this.meter.createHistogram('http_request_duration_ms', {
      description: 'HTTP request duration in milliseconds',
    }));

    // Active users gauge
    this.metrics.set('active_users', this.meter.createGauge('active_users', {
      description: 'Number of currently active users',
    }));

    // Database query duration
    this.metrics.set('db_query_duration_ms', this.meter.createHistogram('db_query_duration_ms', {
      description: 'Database query duration in milliseconds',
    }));

    // Error counter
    this.metrics.set('errors_total', this.meter.createCounter('errors_total', {
      description: 'Total number of errors',
    }));

    // Rust sidecar requests
    this.metrics.set('rust_sidecar_requests_total', this.meter.createCounter('rust_sidecar_requests_total', {
      description: 'Total number of Rust sidecar requests',
    }));

    // Rust sidecar duration
    this.metrics.set('rust_sidecar_duration_ms', this.meter.createHistogram('rust_sidecar_duration_ms', {
      description: 'Rust sidecar request duration in milliseconds',
    }));
  }

  getTracer(name: string) {
    return trace.getTracer(name);
  }

  getMeter() {
    return this.meter;
  }

  getMetric(name: string) {
    return this.metrics.get(name);
  }

  recordCounter(name: string, value: number, labels: Record<string, string> = {}) {
    const counter = this.metrics.get(name);
    if (counter) {
      counter.add(value, labels);
    }
  }

  recordGauge(name: string, value: number, labels: Record<string, string> = {}) {
    const gauge = this.metrics.get(name);
    if (gauge) {
      gauge.record(value, labels);
    }
  }

  recordHistogram(name: string, value: number, labels: Record<string, string> = {}) {
    const histogram = this.metrics.get(name);
    if (histogram) {
      histogram.record(value, labels);
    }
  }

  async withSpan<T>(
    name: string,
    fn: (span: Span) => Promise<T>,
    attributes: Record<string, string> = {}
  ): Promise<T> {
    const tracer = this.getTracer('byebut-backend');
    const span = tracer.startSpan(name, { attributes });

    try {
      const result = await context.with(trace.setSpan(context.active(), span), async () => {
        return await fn(span);
      });

      span.setStatus({ code: SpanStatusCode.OK });
      span.end();

      return result;
    } catch (error) {
      span.setStatus({
        code: SpanStatusCode.ERROR,
        message: error instanceof Error ? error.message : 'Unknown error',
      });
      span.end();
      throw error;
    }
  }
}

// ─── AI Anomaly Detection ────────────────────────────────────────────────────

class AIAnomalyDetector {
  private metricHistory: Map<string, number[]> = new Map();
  private maxHistorySize = 100;
  private baselineWindow = 30; // Number of data points for baseline

  /**
   * Add metric value to history
   */
  addMetricValue(metricName: string, value: number) {
    if (!this.metricHistory.has(metricName)) {
      this.metricHistory.set(metricName, []);
    }

    const history = this.metricHistory.get(metricName)!;
    history.push(value);

    // Keep history size manageable
    if (history.length > this.maxHistorySize) {
      history.shift();
    }
  }

  /**
   * Detect anomalies using statistical analysis
   */
  detectAnomaly(metricName: string, currentValue: number): AnomalyDetectionResult {
    const history = this.metricHistory.get(metricName) || [];

    if (history.length < this.baselineWindow) {
      // Not enough data for anomaly detection
      return {
        isAnomaly: false,
        confidence: 0,
        anomalyType: 'pattern',
        severity: 'low',
        timestamp: new Date().toISOString(),
        metricName,
        expectedValue: currentValue,
        actualValue: currentValue,
        explanation: 'Insufficient data for anomaly detection',
        suggestedAction: 'Continue monitoring',
      };
    }

    // Calculate baseline statistics
    const baseline = history.slice(-this.baselineWindow);
    const mean = this.calculateMean(baseline);
    const stdDev = this.calculateStdDev(baseline, mean);
    const zScore = Math.abs((currentValue - mean) / stdDev);

    // Determine if this is an anomaly
    const isAnomaly = zScore > 2.5; // 2.5 standard deviations
    const confidence = Math.min(zScore / 4, 1); // Cap at 1.0

    if (!isAnomaly) {
      return {
        isAnomaly: false,
        confidence,
        anomalyType: 'pattern',
        severity: 'low',
        timestamp: new Date().toISOString(),
        metricName,
        expectedValue: mean,
        actualValue: currentValue,
        explanation: 'Value within normal range',
        suggestedAction: 'Continue monitoring',
      };
    }

    // Determine anomaly type
    let anomalyType: 'spike' | 'drop' | 'pattern' | 'drift';
    if (currentValue > mean + 2 * stdDev) {
      anomalyType = 'spike';
    } else if (currentValue < mean - 2 * stdDev) {
      anomalyType = 'drop';
    } else {
      anomalyType = 'pattern';
    }

    // Determine severity
    let severity: 'low' | 'medium' | 'high' | 'critical';
    if (zScore > 4) {
      severity = 'critical';
    } else if (zScore > 3) {
      severity = 'high';
    } else if (zScore > 2.5) {
      severity = 'medium';
    } else {
      severity = 'low';
    }

    // Generate explanation and suggested action
    const explanation = this.generateExplanation(anomalyType, currentValue, mean, stdDev);
    const suggestedAction = this.generateSuggestedAction(anomalyType, severity);

    return {
      isAnomaly: true,
      confidence,
      anomalyType,
      severity,
      timestamp: new Date().toISOString(),
      metricName,
      expectedValue: mean,
      actualValue: currentValue,
      explanation,
      suggestedAction,
    };
  }

  private calculateMean(values: number[]): number {
    return values.reduce((sum, val) => sum + val, 0) / values.length;
  }

  private calculateStdDev(values: number[], mean: number): number {
    const squaredDiffs = values.map(val => Math.pow(val - mean, 2));
    return Math.sqrt(this.calculateMean(squaredDiffs));
  }

  private generateExplanation(
    anomalyType: string,
    currentValue: number,
    mean: number,
    stdDev: number
  ): string {
    const deviation = ((currentValue - mean) / mean * 100).toFixed(1);

    switch (anomalyType) {
      case 'spike':
        return `Metric spiked ${deviation}% above baseline (${currentValue} vs ${mean.toFixed(2)} ± ${stdDev.toFixed(2)})`;
      case 'drop':
        return `Metric dropped ${Math.abs(parseFloat(deviation))}% below baseline (${currentValue} vs ${mean.toFixed(2)} ± ${stdDev.toFixed(2)})`;
      case 'pattern':
        return `Unusual pattern detected (${currentValue} vs baseline ${mean.toFixed(2)} ± ${stdDev.toFixed(2)})`;
      case 'drift':
        return `Gradual drift detected from baseline (${currentValue} vs ${mean.toFixed(2)})`;
      default:
        return 'Anomaly detected based on statistical analysis';
    }
  }

  private generateSuggestedAction(
    anomalyType: string,
    severity: string
  ): string {
    if (severity === 'critical') {
      return 'Immediate investigation required. Consider incident response.';
    }

    switch (anomalyType) {
      case 'spike':
        return 'Investigate sudden increase. Check for load spikes, attacks, or configuration changes.';
      case 'drop':
        return 'Investigate sudden decrease. Check for service failures, network issues, or data quality problems.';
      case 'pattern':
        return 'Monitor for patterns. May indicate periodic behavior or dependency issues.';
      case 'drift':
        return 'Monitor trend. May indicate resource exhaustion or gradual degradation.';
      default:
        return 'Continue monitoring and investigate if pattern persists.';
    }
  }

  /**
   * Get metric history for analysis
   */
  getMetricHistory(metricName: string): number[] {
    return this.metricHistory.get(metricName) || [];
  }

  /**
   * Clear metric history (for testing or reset)
   */
  clearMetricHistory(metricName?: string) {
    if (metricName) {
      this.metricHistory.delete(metricName);
    } else {
      this.metricHistory.clear();
    }
  }
}

// ─── Dashboard Management ───────────────────────────────────────────────────

class DashboardManager {
  private dashboards: Map<string, DashboardConfig> = new Map();

  constructor() {
    this.initializeDefaultDashboards();
  }

  private initializeDefaultDashboards() {
    // System Overview Dashboard
    const systemDashboard: DashboardConfig = {
      id: 'system-overview',
      name: 'System Overview',
      description: 'High-level system health and performance metrics',
      refreshInterval: 30,
      layout: { rows: 3, columns: 2 },
      panels: [
        {
          id: 'request-rate',
          title: 'Request Rate',
          type: 'line',
          query: 'rate(http_requests_total[5m])',
          metrics: ['http_requests_total'],
          timeframe: '5m',
          visualization: { color: '#4F46E5' },
        },
        {
          id: 'error-rate',
          title: 'Error Rate',
          type: 'line',
          query: 'rate(errors_total[5m])',
          metrics: ['errors_total'],
          timeframe: '5m',
          visualization: { color: '#EF4444' },
        },
        {
          id: 'latency',
          title: 'Request Latency',
          type: 'line',
          query: 'histogram_quantile(0.95, http_request_duration_ms)',
          metrics: ['http_request_duration_ms'],
          timeframe: '5m',
          visualization: { color: '#10B981' },
        },
        {
          id: 'active-users',
          title: 'Active Users',
          type: 'stat',
          query: 'active_users',
          metrics: ['active_users'],
          timeframe: '1m',
          visualization: {},
        },
        {
          id: 'db-latency',
          title: 'Database Latency',
          type: 'line',
          query: 'histogram_quantile(0.95, db_query_duration_ms)',
          metrics: ['db_query_duration_ms'],
          timeframe: '5m',
          visualization: { color: '#F59E0B' },
        },
        {
          id: 'rust-sidecar-health',
          title: 'Rust Sidecar Health',
          type: 'gauge',
          query: 'rust_sidecar_requests_total',
          metrics: ['rust_sidecar_requests_total'],
          timeframe: '1m',
          visualization: {},
        },
      ],
    };

    // Application Performance Dashboard
    const appDashboard: DashboardConfig = {
      id: 'application-performance',
      name: 'Application Performance',
      description: 'Detailed application performance metrics',
      refreshInterval: 60,
      layout: { rows: 2, columns: 2 },
      panels: [
        {
          id: 'endpoint-latency',
          title: 'Endpoint Latency Heatmap',
          type: 'heatmap',
          query: 'http_request_duration_ms',
          metrics: ['http_request_duration_ms'],
          timeframe: '15m',
          visualization: {},
        },
        {
          id: 'response-codes',
          title: 'Response Code Distribution',
          type: 'bar',
          query: 'sum by (status_code) (http_requests_total)',
          metrics: ['http_requests_total'],
          timeframe: '15m',
          visualization: {},
        },
        {
          id: 'slow-queries',
          title: 'Slow Database Queries',
          type: 'table',
          query: 'topk(10, db_query_duration_ms)',
          metrics: ['db_query_duration_ms'],
          timeframe: '15m',
          visualization: {},
        },
        {
          id: 'rust-sidecar-latency',
          title: 'Rust Sidecar Latency',
          type: 'line',
          query: 'histogram_quantile(0.95, rust_sidecar_duration_ms)',
          metrics: ['rust_sidecar_duration_ms'],
          timeframe: '15m',
          visualization: { color: '#8B5CF6' },
        },
      ],
    };

    this.dashboards.set(systemDashboard.id, systemDashboard);
    this.dashboards.set(appDashboard.id, appDashboard);
  }

  getDashboard(id: string): DashboardConfig | undefined {
    return this.dashboards.get(id);
  }

  getAllDashboards(): DashboardConfig[] {
    return Array.from(this.dashboards.values());
  }

  createDashboard(config: DashboardConfig): DashboardConfig {
    this.dashboards.set(config.id, config);
    return config;
  }

  updateDashboard(id: string, updates: Partial<DashboardConfig>): DashboardConfig | null {
    const existing = this.dashboards.get(id);
    if (!existing) return null;

    const updated = { ...existing, ...updates };
    this.dashboards.set(id, updated);
    return updated;
  }

  deleteDashboard(id: string): boolean {
    return this.dashboards.delete(id);
  }
}

// ─── Alert Management ───────────────────────────────────────────────────────

class AlertManager {
  private alertRules: Map<string, AlertRule> = new Map();
  private activeAlerts: Map<string, any> = new Map();

  constructor() {
    this.initializeDefaultAlerts();
  }

  private initializeDefaultAlerts() {
    const defaultAlerts: AlertRule[] = [
      {
        id: 'high-error-rate',
        name: 'High Error Rate',
        metric: 'errors_total',
        condition: 'percentage_change',
        threshold: 50, // 50% increase
        severity: 'critical',
        duration: 300, // 5 minutes
        enabled: true,
        notificationChannels: ['slack', 'email'],
      },
      {
        id: 'high-latency',
        name: 'High Latency',
        metric: 'http_request_duration_ms',
        condition: 'greater_than',
        threshold: 1000, // 1 second
        severity: 'warning',
        duration: 60, // 1 minute
        enabled: true,
        notificationChannels: ['slack'],
      },
      {
        id: 'low-active-users',
        name: 'Low Active Users',
        metric: 'active_users',
        condition: 'less_than',
        threshold: 10,
        severity: 'info',
        duration: 600, // 10 minutes
        enabled: true,
        notificationChannels: ['email'],
      },
    ];

    defaultAlerts.forEach(alert => {
      this.alertRules.set(alert.id, alert);
    });
  }

  evaluateAlert(metricName: string, value: number): AlertRule | null {
    for (const [id, rule] of this.alertRules.entries()) {
      if (!rule.enabled || rule.metric !== metricName) continue;

      const triggered = this.checkCondition(rule.condition, value, rule.threshold);
      if (triggered) {
        return rule;
      }
    }

    return null;
  }

  private checkCondition(
    condition: string,
    value: number,
    threshold: number
  ): boolean {
    switch (condition) {
      case 'greater_than':
        return value > threshold;
      case 'less_than':
        return value < threshold;
      case 'equals':
        return value === threshold;
      case 'not_equals':
        return value !== threshold;
      case 'percentage_change':
        // This would require historical data
        return false;
      default:
        return false;
    }
  }

  getAlertRule(id: string): AlertRule | undefined {
    return this.alertRules.get(id);
  }

  getAllAlertRules(): AlertRule[] {
    return Array.from(this.alertRules.values());
  }

  createAlertRule(rule: AlertRule): AlertRule {
    this.alertRules.set(rule.id, rule);
    return rule;
  }

  updateAlertRule(id: string, updates: Partial<AlertRule>): AlertRule | null {
    const existing = this.alertRules.get(id);
    if (!existing) return null;

    const updated = { ...existing, ...updates };
    this.alertRules.set(id, updated);
    return updated;
  }

  deleteAlertRule(id: string): boolean {
    return this.alertRules.delete(id);
  }
}

// ─── Advanced Monitoring Service ─────────────────────────────────────────────

export class AdvancedMonitoringService {
  private openTelemetry: OpenTelemetryService;
  private anomalyDetector: AIAnomalyDetector;
  private dashboardManager: DashboardManager;
  private alertManager: AlertManager;

  constructor(serviceName: string = 'byebut-backend') {
    this.openTelemetry = new OpenTelemetryService(serviceName);
    this.anomalyDetector = new AIAnomalyDetector();
    this.dashboardManager = new DashboardManager();
    this.alertManager = new AlertManager();
  }

  // OpenTelemetry methods
  getTracer(name: string) {
    return this.openTelemetry.getTracer(name);
  }

  getMeter() {
    return this.openTelemetry.getMeter();
  }

  recordCounter(name: string, value: number, labels: Record<string, string> = {}) {
    this.openTelemetry.recordCounter(name, value, labels);
    this.anomalyDetector.addMetricValue(name, value);
  }

  recordGauge(name: string, value: number, labels: Record<string, string> = {}) {
    this.openTelemetry.recordGauge(name, value, labels);
    this.anomalyDetector.addMetricValue(name, value);
  }

  recordHistogram(name: string, value: number, labels: Record<string, string> = {}) {
    this.openTelemetry.recordHistogram(name, value, labels);
    this.anomalyDetector.addMetricValue(name, value);
  }

  async withSpan<T>(
    name: string,
    fn: (span: Span) => Promise<T>,
    attributes: Record<string, string> = {}
  ): Promise<T> {
    return this.openTelemetry.withSpan(name, fn, attributes);
  }

  // Anomaly detection methods
  detectAnomaly(metricName: string, currentValue: number): AnomalyDetectionResult {
    const result = this.anomalyDetector.detectAnomaly(metricName, currentValue);
    
    // If anomaly detected, check alert rules
    if (result.isAnomaly) {
      const alertRule = this.alertManager.evaluateAlert(metricName, currentValue);
      if (alertRule) {
        console.warn(`[Alert] ${alertRule.name} triggered for ${metricName}: ${currentValue}`);
        // Here you would send notifications
      }
    }

    return result;
  }

  // Dashboard methods
  getDashboard(id: string) {
    return this.dashboardManager.getDashboard(id);
  }

  getAllDashboards() {
    return this.dashboardManager.getAllDashboards();
  }

  createDashboard(config: DashboardConfig) {
    return this.dashboardManager.createDashboard(config);
  }

  // Alert methods
  getAlertRule(id: string) {
    return this.alertManager.getAlertRule(id);
  }

  getAllAlertRules() {
    return this.alertManager.getAllAlertRules();
  }

  createAlertRule(rule: AlertRule) {
    return this.alertManager.createAlertRule(rule);
  }
}

// ─── Global Instance ───────────────────────────────────────────────────────

export const advancedMonitoring = new AdvancedMonitoringService();

export default {
  AdvancedMonitoringService,
  advancedMonitoring,
};