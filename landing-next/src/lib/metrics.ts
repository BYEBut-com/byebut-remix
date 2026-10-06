/**
 * Observability & Prometheus-compatible metrics registry
 *
 * Lightweight, zero-dependency in-memory metric collector for Next.js App Router.
 * Formats metrics adhering to Prometheus exposition text format (version 0.0.4).
 */

interface MetricCounter {
  name: string;
  help: string;
  type: 'counter' | 'gauge';
  values: Map<string, number>;
}

class MetricsRegistry {
  private counters: Map<string, MetricCounter> = new Map();

  constructor() {
    this.register(
      'byebut_leads_submissions_total',
      'Total number of lead submission attempts',
      'counter'
    );
    this.register(
      'byebut_checkout_intents_total',
      'Total checkout intent creation requests',
      'counter'
    );
    this.register(
      'byebut_enterprise_inquiries_total',
      'Enterprise and school lead inquiries segmented by plan',
      'counter'
    );
    this.register(
      'lead_submission_success',
      'Total number of successful lead submissions',
      'counter'
    );
    this.register('lead_submission_failure', 'Total number of failed lead submissions', 'counter');
    this.register(
      'checkout_intent_success',
      'Total number of successful checkout intents',
      'counter'
    );
    this.register('checkout_failure', 'Total number of failed checkout attempts', 'counter');
  }

  private register(name: string, help: string, type: 'counter' | 'gauge') {
    this.counters.set(name, {
      name,
      help,
      type,
      values: new Map(),
    });
  }

  private formatLabels(labels: Record<string, string>): string {
    const entries = Object.entries(labels);
    if (entries.length === 0) return '';
    const formatted = entries.map(([k, v]) => `${k}="${String(v).replace(/"/g, '\\"')}"`).join(',');
    return `{${formatted}}`;
  }

  public inc(name: string, labels: Record<string, string> = {}, value: number = 1): void {
    let metric = this.counters.get(name);
    if (!metric) {
      this.register(name, `Auto-registered metric ${name}`, 'counter');
      metric = this.counters.get(name)!;
    }
    const labelKey = this.formatLabels(labels);
    const current = metric.values.get(labelKey) || 0;
    metric.values.set(labelKey, current + value);
  }

  public toPrometheusFormat(): string {
    const lines: string[] = [];

    for (const [name, metric] of this.counters.entries()) {
      lines.push(`# HELP ${name} ${metric.help}`);
      lines.push(`# TYPE ${name} ${metric.type}`);

      if (metric.values.size === 0) {
        lines.push(`${name} 0`);
      } else {
        for (const [labelStr, val] of metric.values.entries()) {
          lines.push(`${name}${labelStr} ${val}`);
        }
      }
    }

    lines.push(`# EOF`);
    return lines.join('\n') + '\n';
  }
}

// Global singleton to persist counters in serverless runtime warm instances
const globalForMetrics = globalThis as unknown as { __byebut_metrics_registry?: MetricsRegistry };
export const metrics = globalForMetrics.__byebut_metrics_registry || new MetricsRegistry();
if (process.env.NODE_ENV !== 'production') {
  globalForMetrics.__byebut_metrics_registry = metrics;
}

/**
 * Record lead submission outcome
 */
export function recordLeadSubmission(success: boolean): void {
  metrics.inc('byebut_leads_submissions_total', {
    status: success ? 'success' : 'failure',
  });
  if (success) {
    incLeadSuccess();
  } else {
    incLeadFailure();
  }
}

export function incLeadSuccess(): void {
  metrics.inc('lead_submission_success');
}

export function incLeadFailure(): void {
  metrics.inc('lead_submission_failure');
}

/**
 * Record checkout intent request outcome
 */
export function recordCheckoutIntent(
  status: 'success' | 'failure',
  method: string = 'mercadopago'
): void {
  metrics.inc('byebut_checkout_intents_total', {
    status,
    method,
  });
  if (status === 'success') {
    incCheckoutSuccess();
  } else {
    incCheckoutFailure();
  }
}

export function incCheckoutSuccess(): void {
  metrics.inc('checkout_intent_success');
}

export function incCheckoutFailure(): void {
  metrics.inc('checkout_failure');
}

/**
 * Record enterprise inquiry segmentation
 */
export function recordEnterpriseInquiry(segment: string, plan: string): void {
  metrics.inc('byebut_enterprise_inquiries_total', {
    segment: segment || 'corporate',
    plan: plan || 'unspecified',
  });
}

/**
 * Export metrics in Prometheus standard text format
 */
export function getPrometheusMetrics(): string {
  return metrics.toPrometheusFormat();
}
