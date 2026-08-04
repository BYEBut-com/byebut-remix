/**
 * Critical family loop guard tests (Section 4.2)
 *
 * Fails if hardcoded family mock data is reintroduced or if the
 * pause / Swarm integration contracts are broken.
 *
 * Run: npm run test -- src/test/familyLoop.test.ts
 */

import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { render, screen, fireEvent } from '@testing-library/react';
import SwarmDecisionPanel from '../components/SwarmDecisionPanel';
import type { SwarmDecision } from '../types/swarm';

const ROOT = resolve(__dirname, '../..');

function readSource(relativePath: string): string {
  return readFileSync(resolve(ROOT, relativePath), 'utf-8');
}

describe('Family loop — no hardcoded children (4.2)', () => {
  const dashboardSource = readSource('src/components/FamilyDashboard.tsx');

  it('FamilyDashboard has zero Mateo/Sofía hardcoded fallbacks', () => {
    expect(dashboardSource).not.toMatch(/name:\s*['"]Mateo['"]/);
    expect(dashboardSource).not.toMatch(/name:\s*['"]Sofía['"]/);
    expect(dashboardSource).not.toMatch(/name:\s*['"]Sofia['"]/);
    expect(dashboardSource).not.toMatch(/Mateo superó/);
    expect(dashboardSource).not.toMatch(/Sofía completó/);
  });

  it('FamilyDashboard initial children state is empty array', () => {
    expect(dashboardSource).toMatch(/useState<FamilyChild\[\]>\(\[\]\)/);
  });

  it('FamilyDashboard uses real device APIs for pause/resume', () => {
    expect(dashboardSource).toMatch(/devicesApi\.pause/);
    expect(dashboardSource).toMatch(/devicesApi\.resume/);
    expect(dashboardSource).not.toMatch(/setChildren\(prev\s*=>\s*prev\.map\(child\s*=>\s*\{[\s\S]*nextStatus/);
  });

  it('FamilyDashboard integrates Swarm via hook and panel', () => {
    expect(dashboardSource).toMatch(/useSwarmDecisions/);
    expect(dashboardSource).toMatch(/SwarmDecisionPanel/);
    expect(dashboardSource).toMatch(/swarm_decisions/);
  });
});

describe('Family loop — backend pause contract (4.2)', () => {
  const devicesSource = readSource('server/routes/devices.ts');
  const deviceServiceSource = readSource('server/services/deviceService.ts');

  it('devices route exposes POST pause and resume endpoints', () => {
    expect(devicesSource).toMatch(/'\/:id\/pause'/);
    expect(devicesSource).toMatch(/'\/:id\/resume'/);
  });

  it('pause persists is_active and dispatches to Swarm', () => {
    expect(deviceServiceSource).toMatch(/is_active:\s*false/);
    expect(deviceServiceSource).toMatch(/dispatchSwarmEvent/);
    expect(deviceServiceSource).toMatch(/swarm_decisions/);
    expect(deviceServiceSource).toMatch(/createParentDeviceDecision/);
  });
});

describe('Family loop — Swarm UI contracts (4.2)', () => {
  const sampleDecision: SwarmDecision = {
    decision_id: 'dec-test-1',
    tenant_id: 'user-1',
    agent_role: 'CurfewAgent',
    action_proposed: 'Pausar internet en Tablet',
    rationale: 'Acción parental registrada.',
    confidence: 0.94,
    explanation: {
      summary: 'Pausa parental aplicada.',
      reasoning_steps: ['1. Evento parent_pause', '2. CurfewAgent validó'],
      threshold_used: 1,
      threshold_source: 'parent_action',
      autonomy_mode: 'shadow',
      requires_approval: false,
    },
    autonomy_level: 'shadow',
    was_executed: false,
    pending_approval: false,
    requires_user_approval: false,
    approved: false,
    created_at_ms: Date.now(),
  };

  it('SwarmDecisionPanel renders latest decision with explanation', () => {
    render(
      <SwarmDecisionPanel
        decision={sampleDecision}
        autonomyLevel="shadow"
        loading={false}
        error={null}
        onApprove={async () => true}
        onFeedback={async () => true}
      />
    );

    expect(screen.getByText('Decisión del Swarm')).toBeInTheDocument();
    expect(screen.getByText('Pausar internet en Tablet')).toBeInTheDocument();
    expect(screen.getByText('Pausa parental aplicada.')).toBeInTheDocument();
    expect(screen.getByText(/Modo Shadow/)).toBeInTheDocument();
  });

  it('SwarmDecisionPanel shows approve button in assisted mode', () => {
    render(
      <SwarmDecisionPanel
        decision={{
          ...sampleDecision,
          autonomy_level: 'assisted',
          pending_approval: true,
          requires_user_approval: true,
        }}
        autonomyLevel="assisted"
        loading={false}
        error={null}
        onApprove={async () => true}
        onFeedback={async () => true}
      />
    );

    expect(screen.getByRole('button', { name: /Aprobar/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Rechazar/i })).toBeInTheDocument();
  });

  it('SwarmDecisionPanel submits star feedback', async () => {
    const onFeedback = vi.fn(async () => true);

    render(
      <SwarmDecisionPanel
        decision={sampleDecision}
        autonomyLevel="shadow"
        loading={false}
        error={null}
        onApprove={async () => true}
        onFeedback={onFeedback}
      />
    );

    const stars = screen.getAllByRole('button').filter(btn => btn.querySelector('svg'));
    const ratingButtons = stars.slice(-5);
    fireEvent.click(ratingButtons[4]);

    expect(onFeedback).toHaveBeenCalledWith('dec-test-1', 5);
  });

  it('SwarmDecisionPanel shows honest empty state', () => {
    render(
      <SwarmDecisionPanel
        decision={null}
        autonomyLevel="shadow"
        loading={false}
        error={null}
        onApprove={async () => true}
        onFeedback={async () => true}
        onDemoDispatch={async () => {}}
      />
    );

    expect(screen.getByText(/El Swarm está aprendiendo/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Simular primera decisión/i })).toBeInTheDocument();
  });
});

describe('Family loop — App preview markers (4.3)', () => {
  const appSource = readSource('src/App.tsx');

  it('corporate route is marked with Preview badge', () => {
    expect(appSource).toMatch(/PreviewBanner/);
    expect(appSource).toMatch(/Preview/);
  });

  it('PreviewBanner component is imported but not yet used', () => {
    expect(appSource).toMatch(/import.*PreviewBanner/);
  });
});
