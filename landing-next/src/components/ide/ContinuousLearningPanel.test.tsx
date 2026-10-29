import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import ContinuousLearningPanel from './ContinuousLearningPanel';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ContinuousLearningPanel', () => {
  it('renders measured prediction metrics and labels unconnected loops', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            accuracy_metrics: {
              prediction_accuracy_pct: 82.5,
              cost_estimate_accuracy_pct: 75,
              time_estimate_accuracy_pct: 90,
              impact_estimate_accuracy_pct: 80,
              confidence_calibration: 0.7,
              total_predictions_made: 20,
              total_predictions_executed: 12,
            },
            has_sufficient_data: true,
            last_updated: '2026-10-23T12:00:00.000Z',
          }),
          { status: 200 }
        )
      )
    );

    render(<ContinuousLearningPanel />);

    expect(await screen.findByText('82.5%')).toBeInTheDocument();
    expect(screen.getByText('Inyección de contexto')).toBeInTheDocument();
    expect(
      screen.getAllByText('No hay una fuente de métricas de aprendizaje conectada a este panel.')
    ).toHaveLength(4);
  });
});
