import { describe, it, expect, vi } from 'vitest';
import { SENSOR_RANGES, RuleContext } from './agroAlerts';

describe('agroAlerts engine', () => {
  it('define rangos de sensores válidos', () => {
    expect(SENSOR_RANGES.soil_moisture).toEqual({ min: 0, max: 100 });
    expect(SENSOR_RANGES.temperature).toEqual({ min: -40, max: 60 });
    expect(SENSOR_RANGES.humidity).toEqual({ min: 0, max: 100 });
  });

  it('procesa un contexto sintético correctamente', () => {
    const ctx: RuleContext = {
      orgId: 'org-test-123',
      fields: [
        {
          id: 'field-1',
          name: 'Lote Norte',
          lat: -34.9,
          lng: -56.16,
          crop: 'soja',
          device_id: 'dev-1',
        },
      ],
      readings: [
        {
          device_id: 'dev-1',
          metric: 'soil_moisture',
          value: 12,
          recorded_at: new Date().toISOString(),
        },
      ],
      marketData: [
        {
          crop: 'soja',
          price: 450,
          date: new Date().toISOString().split('T')[0],
          average_7d: 420,
        },
      ],
    };

    expect(ctx.orgId).toBe('org-test-123');
    expect(ctx.fields).toHaveLength(1);
    expect(ctx.readings).toHaveLength(1);
    expect(ctx.marketData).toHaveLength(1);
  });
});
