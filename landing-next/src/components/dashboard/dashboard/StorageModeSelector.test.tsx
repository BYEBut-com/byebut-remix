import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import StorageModeSelector from './StorageModeSelector';

// Mock fetch API
global.fetch = vi.fn();

describe('StorageModeSelector', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should render loading state initially', () => {
    (global.fetch as any).mockResolvedValueOnce({
      ok: false,
    });

    render(<StorageModeSelector userId="test-user" />);

    expect(screen.getByText(/cargando/i)).toBeInTheDocument();
  });

  it('should render mode selector after loading', async () => {
    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ mode: 'cloud', configured: true, requiresExplicitChoice: false }),
    });

    render(<StorageModeSelector userId="test-user" />);

    // Wait for async load
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(screen.getByText(/Modo de Almacenamiento/i)).toBeInTheDocument();
    expect(screen.getByText(/Local-First/i)).toBeInTheDocument();
    expect(screen.getByText(/Cloud/i)).toBeInTheDocument();
    expect(screen.getByText(/Híbrido/i)).toBeInTheDocument();
  });

  it('should display error when fetch fails', async () => {
    (global.fetch as any).mockRejectedValueOnce(new Error('Network error'));

    render(<StorageModeSelector userId="test-user" />);

    // Wait for async load
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(screen.getByText(/Error al cargar modo/i)).toBeInTheDocument();
  });

  it('should show active state for current mode', async () => {
    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ mode: 'cloud', configured: true, requiresExplicitChoice: false }),
    });

    render(<StorageModeSelector userId="test-user" />);

    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(screen.getByText(/Activo/i)).toBeInTheDocument();
  });
});
