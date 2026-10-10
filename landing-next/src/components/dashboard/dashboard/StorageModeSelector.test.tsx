import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import StorageModeSelector from './StorageModeSelector';

// Mock fetch API
global.fetch = vi.fn();

describe('StorageModeSelector', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should render mode selector after loading', async () => {
    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ mode: 'cloud', configured: true, requiresExplicitChoice: false }),
    });

    render(<StorageModeSelector userId="test-user" />);

    // Wait for async load
    await waitFor(() => {
      expect(screen.getByText(/Modo de Almacenamiento/i)).toBeInTheDocument();
    });

    // Get all instances and check they exist
    const localFirstTexts = screen.getAllByText(/Local-First/i);
    const cloudTexts = screen.getAllByText(/Cloud/i);
    const hybridTexts = screen.getAllByText(/Híbrido/i);

    expect(localFirstTexts.length).toBeGreaterThan(0);
    expect(cloudTexts.length).toBeGreaterThan(0);
    expect(hybridTexts.length).toBeGreaterThan(0);
  });

  it('should display error when fetch fails', async () => {
    (global.fetch as any).mockRejectedValueOnce(new Error('Network error'));

    render(<StorageModeSelector userId="test-user" />);

    // Wait for async load
    await waitFor(() => {
      expect(screen.getByText(/Error al cargar modo/i)).toBeInTheDocument();
    });
  });

  it('should show active state for current mode', async () => {
    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ mode: 'cloud', configured: true, requiresExplicitChoice: false }),
    });

    render(<StorageModeSelector userId="test-user" />);

    await waitFor(() => {
      expect(screen.getByText(/Activo/i)).toBeInTheDocument();
    });
  });
});
