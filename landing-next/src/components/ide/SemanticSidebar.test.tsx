import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SemanticSidebar, type SidebarMode } from './SemanticSidebar';

describe('SemanticSidebar', () => {
  it('selects an excellence panel and exposes selected state accessibly', () => {
    const onPanelSelect = vi.fn<(panel: SidebarMode) => void>();
    render(
      <SemanticSidebar
        activePanel="explorer"
        onPanelSelect={onPanelSelect}
      />
    );

    const workflowsButton = screen.getByRole('button', { name: 'Workflows' });
    fireEvent.click(workflowsButton);

    expect(onPanelSelect).toHaveBeenCalledWith('workflows');
    expect(workflowsButton).toHaveAttribute('aria-pressed', 'false');
  });

  it('keeps every panel reachable when the sidebar is collapsed', () => {
    const onPanelSelect = vi.fn<(panel: SidebarMode) => void>();
    render(
      <SemanticSidebar
        activePanel="voice-commands"
        onPanelSelect={onPanelSelect}
        collapsed
      />
    );

    const voiceButton = screen.getByRole('button', { name: 'Comandos de voz' });
    expect(voiceButton).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Métricas' }));
    expect(onPanelSelect).toHaveBeenCalledWith('metrics');
  });
});
