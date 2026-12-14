import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MarketResearchPage from './page';
import { authenticatedFetch } from '@/lib/api';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

vi.mock('@/lib/api', () => ({
  authenticatedFetch: vi.fn(),
  buildApiUrl: (path: string) => path,
}));

describe('MarketResearchPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ reports: [] }),
      })
    );
  });

  it('creates a source-backed report and opens its detail page', async () => {
    vi.mocked(authenticatedFetch).mockResolvedValue({
      ok: true,
      json: async () => ({ report_id: 'report-123' }),
    } as Response);

    render(<MarketResearchPage />);
    fireEvent.change(screen.getByLabelText('Mercado o pregunta principal'), {
      target: { value: 'Servicios de inteligencia de mercado' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Generar informe' }));

    await waitFor(() => {
      expect(authenticatedFetch).toHaveBeenCalledWith(
        '/api/v1/market-reports',
        expect.objectContaining({ method: 'POST' })
      );
      expect(push).toHaveBeenCalledWith('/reports/report-123');
    });

    const request = vi.mocked(authenticatedFetch).mock.calls[0]?.[1];
    const body = JSON.parse(String(request?.body)) as {
      topic: string;
      depth: string;
      synthesize: boolean;
    };
    expect(body.topic).toContain('Uruguay y América Latina');
    expect(body.topic).toContain('FODA');
    expect(body.topic.length).toBeLessThanOrEqual(300);
    expect(body.depth).toBe('deep');
    expect(body.synthesize).toBe(true);
  });

  it('surfaces authorization and backend errors', async () => {
    vi.mocked(authenticatedFetch).mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ error: 'invalid_admin_session' }),
    } as Response);

    render(<MarketResearchPage />);
    fireEvent.change(screen.getByLabelText('Mercado o pregunta principal'), {
      target: { value: 'Servicios de inteligencia de mercado' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Generar informe' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('invalid_admin_session');
  });
});
