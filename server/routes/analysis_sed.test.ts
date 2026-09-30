import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import analysisSedRouter from './analysis_sed.js';

describe('SED Analysis Endpoint (P0.3.1 & P0.3.2)', () => {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/analysis', analysisSedRouter);

  it('GET /api/v1/analysis/sed returns HTTP 200 with complete SedAnalysisReport schema', async () => {
    const res = await request(app).get('/api/v1/analysis/sed');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('timestamp');
    expect(res.body).toHaveProperty('rust_sidecar');
    expect(res.body).toHaveProperty('express_bridge');
    expect(res.body).toHaveProperty('overall_status');
    expect(res.body).toHaveProperty('recommendations');

    // Validate 5 Superpowers
    const superpowers = res.body.rust_sidecar.five_superpowers;
    expect(superpowers).toHaveLength(5);
    const names = superpowers.map((s: any) => s.name);
    expect(names).toContain('local_ai');
    expect(names).toContain('crypto_envelope');
    expect(names).toContain('rule_engine');
    expect(names).toContain('co2_tracker');
    expect(names).toContain('security_sentry');

    // Validate all 5 are marked 'live'
    for (const sp of superpowers) {
      expect(sp.status).toBe('live');
      expect(sp.confidence).toBeGreaterThan(0.5);
      expect(sp.evidence.length).toBeGreaterThan(0);
    }

    // Validate Consolidation Status
    const consolidations = res.body.rust_sidecar.modules_consolidation;
    expect(consolidations).toHaveLength(2);
    const consolidatedNames = consolidations.map((c: any) => c.consolidated_module);
    expect(consolidatedNames).toContain('wellness_engine');
    expect(consolidatedNames).toContain('intelligence_engine');

    // Validate Express Bridge Analysis
    expect(res.body.express_bridge).toHaveProperty('rust_bridge_status');
    expect(res.body.express_bridge).toHaveProperty('circuit_breaker_status');
    expect(res.body.express_bridge).toHaveProperty('fallback_status');
  });

  it('Responds in less than 1000ms even when sidecar is offline', async () => {
    const start = Date.now();
    const res = await request(app).get('/api/v1/analysis/sed');
    const elapsed = Date.now() - start;
    expect(res.status).toBe(200);
    expect(elapsed).toBeLessThan(1000);
  });
});
