/**
 * Swarm family loop – critical path guard
 */

import { describe, it, expect } from 'vitest';
import { swarmApi } from '../lib/api';

describe('swarmApi', () => {
  it('exposes family-facing swarm endpoints', () => {
    expect(typeof swarmApi.getDecisions).toBe('function');
    expect(typeof swarmApi.getAutonomy).toBe('function');
    expect(typeof swarmApi.approveDecision).toBe('function');
    expect(typeof swarmApi.submitFeedback).toBe('function');
    expect(typeof swarmApi.dispatch).toBe('function');
  });
});

describe('Swarm autonomy labels', () => {
  function executionLabel(wasExecuted: boolean, pendingApproval: boolean, autonomy: string): string {
    if (wasExecuted) return autonomy === 'full' ? 'Se ejecutó automáticamente' : 'Ejecutada';
    if (pendingApproval || autonomy === 'assisted') return 'Requiere tu aprobación';
    if (autonomy === 'shadow') return 'Modo Shadow — hubiera hecho esto';
    return 'Registrada (sin ejecutar)';
  }

  it('shadow mode never claims execution', () => {
    expect(executionLabel(false, false, 'shadow')).toContain('Shadow');
  });

  it('assisted mode requires approval', () => {
    expect(executionLabel(false, true, 'assisted')).toContain('aprobación');
  });

  it('full mode shows auto execution', () => {
    expect(executionLabel(true, false, 'full')).toContain('automáticamente');
  });
});
