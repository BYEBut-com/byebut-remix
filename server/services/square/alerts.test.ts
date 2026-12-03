// @vitest-environment node

import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

import { diffAlerts, getAlerts, recentCriticalCount, recordAlerts } from './alerts.js';
import type { SquareCheck, SquareState } from './types.js';

const tmp = mkdtempSync(path.join(tmpdir(), 'square-alerts-'));
const FILE = path.join(tmp, 'alerts.jsonl');

afterAll(() => rmSync(tmp, { recursive: true, force: true }));

function check(id: string, findings: SquareCheck['findings']): SquareCheck {
  return {
    id,
    label: `Check ${id}`,
    status: 'degraded',
    score: 50,
    weight: 1,
    findings,
    source: 'test',
  };
}

function state(partial: Partial<SquareState>): SquareState {
  return {
    generated_at: new Date().toISOString(),
    sweep_duration_ms: 1,
    squareness: 50,
    status: 'crooked',
    checks: [],
    findings_total: { info: 0, warning: 0, critical: 0 },
    checks_unknown: 0,
    history_points: 0,
    ...partial,
  };
}

const criticalFinding = {
  id: 'missing-backend',
  severity: 'critical' as const,
  title: '3 endpoints frontend sin backend',
  detail: 'detalle',
  evidence: 'reports/x.json',
};

describe('square alerts — diffAlerts', () => {
  it('emite critical_finding solo por findings critical NUEVOS', () => {
    const prev = state({
      checks: [check('wiring_audit', [criticalFinding])],
      squareness: 50,
    });
    const next = state({
      checks: [
        check('wiring_audit', [criticalFinding]), // ya estaba → no re-alerta
        check('envmesh', [
          { ...criticalFinding, id: 'env-new', title: 'env nueva crítica' },
        ]),
      ],
      squareness: 50,
    });
    const alerts = diffAlerts(prev, next);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].kind).toBe('critical_finding');
    expect(alerts[0].check_id).toBe('envmesh');
    expect(alerts[0].severity).toBe('critical');
  });

  it('no emite nada si el estado no cambió', () => {
    const s = state({ checks: [check('a', [criticalFinding])], squareness: 50 });
    expect(diffAlerts(s, { ...s, generated_at: new Date().toISOString() })).toHaveLength(0);
  });

  it('emite squareness_drop con caída >= 5 puntos', () => {
    const prev = state({ squareness: 60, status: 'crooked' });
    const next = state({ squareness: 54, status: 'crooked' });
    const alerts = diffAlerts(prev, next);
    expect(alerts.map((a) => a.kind)).toContain('squareness_drop');
    // Caída de 4 puntos → no alerta
    expect(diffAlerts(prev, state({ squareness: 56 })).map((a) => a.kind)).not.toContain(
      'squareness_drop'
    );
  });

  it('emite status_worsened cuando la banda empeora', () => {
    const prev = state({ squareness: 75, status: 'minor_deviation' });
    const next = state({ squareness: 65, status: 'crooked' });
    const alerts = diffAlerts(prev, next);
    expect(alerts.map((a) => a.kind)).toContain('status_worsened');
    expect(alerts.find((a) => a.kind === 'status_worsened')?.title).toContain(
      'minor_deviation → crooked'
    );
  });

  it('primer sweep (prev=null) solo reporta critical_finding, sin drops', () => {
    const next = state({
      checks: [check('a', [criticalFinding])],
      squareness: 30,
    });
    const alerts = diffAlerts(null, next);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].kind).toBe('critical_finding');
  });

  it('un finding critical que desaparece y vuelve alerta de nuevo', () => {
    const prev = state({ checks: [check('a', [])], squareness: 50 });
    const mid = state({ checks: [check('a', [criticalFinding])], squareness: 50 });
    const back = state({ checks: [check('a', [criticalFinding])], squareness: 50 });
    expect(diffAlerts(prev, mid)).toHaveLength(1);
    // sigue presente → no re-alerta
    expect(diffAlerts(mid, back)).toHaveLength(0);
    // desaparece y vuelve
    const gone = state({ checks: [check('a', [])], squareness: 50 });
    const again = state({ checks: [check('a', [criticalFinding])], squareness: 50 });
    expect(diffAlerts(gone, again)).toHaveLength(1);
  });
});

describe('square alerts — persistencia', () => {
  it('recordAlerts + getAlerts hacen roundtrip y filtran', () => {
    recordAlerts(
      [
        {
          at: new Date().toISOString(),
          kind: 'critical_finding',
          severity: 'critical',
          title: 'crítica',
          detail: 'd',
          squareness: 40,
          prev_squareness: 55,
          check_id: 'x',
        },
        {
          at: new Date().toISOString(),
          kind: 'squareness_drop',
          severity: 'warning',
          title: 'drop',
          detail: 'd',
          squareness: 40,
          prev_squareness: 55,
        },
      ],
      FILE
    );

    const all = getAlerts({ limit: 10 }, FILE);
    expect(all).toHaveLength(2);
    // más nuevas primero
    expect(all[0].kind).toBe('squareness_drop');

    expect(getAlerts({ severity: 'critical' }, FILE)).toHaveLength(1);
    expect(getAlerts({ kind: 'squareness_drop' }, FILE)).toHaveLength(1);
    expect(recentCriticalCount(24, FILE)).toBe(1);
  });

  it('getAlerts sobre archivo inexistente devuelve []', () => {
    expect(getAlerts({}, path.join(tmp, 'nope.jsonl'))).toEqual([]);
    expect(recentCriticalCount(24, path.join(tmp, 'nope.jsonl'))).toBe(0);
  });
});
