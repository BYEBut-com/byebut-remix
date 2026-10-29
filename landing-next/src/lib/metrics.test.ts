import { describe, expect, it } from 'vitest';
import {
  recordLeadSubmission,
  recordCheckoutIntent,
  recordEnterpriseInquiry,
  getPrometheusMetrics,
} from './metrics';

describe('Metrics & Observability Exporter', () => {
  it('records lead submission and generates valid Prometheus exposition format', () => {
    recordLeadSubmission(true);
    recordLeadSubmission(false);
    recordCheckoutIntent('success', 'mercadopago');
    recordEnterpriseInquiry('corporate', 'enterprise-startup');

    const output = getPrometheusMetrics();

    expect(output).toContain('# HELP byebut_leads_submissions_total');
    expect(output).toContain('# TYPE byebut_leads_submissions_total counter');
    expect(output).toContain('byebut_leads_submissions_total{status="success"}');
    expect(output).toContain('byebut_leads_submissions_total{status="failure"}');
    expect(output).toContain(
      'byebut_checkout_intents_total{status="success",method="mercadopago"}'
    );
    expect(output).toContain(
      'byebut_enterprise_inquiries_total{segment="corporate",plan="enterprise-startup"}'
    );
    expect(output).toContain('# EOF');
  });
});
