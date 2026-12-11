import { describe, it, expect, beforeEach, vi } from 'vitest';

// Sin Redis real en tests: getRedisClient → null fuerza el path de memoria
// single-process (fallback degradado que corre cuando Redis está caído).
vi.mock('../lib/redis.js', () => ({
  getRedisClient: () => null,
}));

// auditLog/supabase/OTS tienen efectos externos — fuera de scope unitario.
vi.mock('./auditLogger.js', () => ({
  auditLog: vi.fn(async () => undefined),
}));
vi.mock('./otsAnchor.js', () => ({
  stampToCalendars: vi.fn(async () => ({ ok: true })),
  getOtsProof: vi.fn(async () => null),
}));
vi.mock('./supabaseClient.js', () => ({
  supabaseAdmin: {},
  supabaseAnon: {},
}));

import {
  checkMeshKey,
  emitAlert,
  getNodeId,
  getNodeIdentity,
  ingestAlert,
  listAlerts,
  meshStatus,
  signAlert,
  verifyAlert,
  type ThreatAlert,
} from './threatMesh.js';

const MESH_KEY = 'test-mesh-key-0123456789';

function unsignedAlert(overrides: Partial<Omit<ThreatAlert, 'signature'>> = {}) {
  return {
    alert_id: 'alert-test-1',
    kind: 'ip' as const,
    indicator: '203.0.113.66',
    severity: 'high' as const,
    detail: 'scan detectado',
    source_node: getNodeId(),
    source_agent: 'SecurityAgent',
    created_at: new Date().toISOString(),
    hops: 0,
    ...overrides,
  };
}

describe('ThreatMesh', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.THREAT_MESH_KEY = MESH_KEY;
    delete process.env.THREAT_PEERS;
    delete process.env.THREAT_MESH_PUBKEYS;
  });

  describe('identidad de nodo', () => {
    it('genera identidad Ed25519 estable', () => {
      const a = getNodeIdentity();
      const b = getNodeIdentity();
      expect(a.nodeId).toHaveLength(16);
      expect(a.nodeId).toBe(b.nodeId);
      expect(a.publicKeyPem).toContain('BEGIN PUBLIC KEY');
      expect(a.privateKeyPem).toContain('BEGIN PRIVATE KEY');
    });
  });

  describe('checkMeshKey', () => {
    it('rechaza sin THREAT_MESH_KEY configurada', () => {
      delete process.env.THREAT_MESH_KEY;
      expect(checkMeshKey(MESH_KEY)).toBe(false);
    });

    it('rechaza header ausente o incorrecto', () => {
      expect(checkMeshKey(undefined)).toBe(false);
      expect(checkMeshKey('wrong-key')).toBe(false);
      expect(checkMeshKey(`${MESH_KEY}x`)).toBe(false); // largo distinto
    });

    it('acepta la key exacta', () => {
      expect(checkMeshKey(MESH_KEY)).toBe(true);
    });
  });

  describe('firma Ed25519', () => {
    it('alerta auto-firmada verifica true', () => {
      const alert = signAlert(unsignedAlert());
      expect(alert.signature).toBeTruthy();
      expect(verifyAlert(alert)).toBe(true);
    });

    it('alerta adulterada no verifica', () => {
      const alert = signAlert(unsignedAlert());
      const tampered = { ...alert, indicator: '198.51.100.9' };
      expect(verifyAlert(tampered)).toBe(false);
    });

    it('peer desconocido sin pubkey en THREAT_MESH_PUBKEYS se acepta (confianza mesh-key)', () => {
      // Documentado en verifyAlert: peers desconocidos se aceptan porque la
      // confianza viene del mesh key + dedup, no de la firma estricta.
      const foreign = signAlert(
        unsignedAlert({
          source_node: 'peer-node-desconocido',
        })
      );
      // La firma se hizo con NUESTRA clave pero source_node ajeno →
      // cryptoVerify falla si hay pubkey; sin pubkey → true por diseño.
      expect(verifyAlert(foreign)).toBe(true);
    });
  });

  describe('ingestAlert', () => {
    it('rechaza shape inválido', async () => {
      const r = await ingestAlert({ foo: 'bar' });
      expect(r.accepted).toBe(false);
      expect(r.reason).toBe('invalid_alert_shape');
    });

    it('rechaza firma inválida', async () => {
      const bad = { ...unsignedAlert(), signature: 'AAAA' };
      const r = await ingestAlert(bad);
      expect(r.accepted).toBe(false);
      expect(r.reason).toBe('bad_signature');
    });

    it('acepta alerta válida y aplica contramedidas (audit_log + ots_stamp)', async () => {
      const r = await ingestAlert(signAlert(unsignedAlert({ alert_id: 'alert-ok-1' })));
      expect(r.accepted).toBe(true);
      expect(r.countermeasures).toContain('audit_log');
      expect(r.countermeasures).toContain('ots_stamp');
    });

    it('deduplica por alert_id aunque Redis esté caído (memoria)', async () => {
      const alert = signAlert(unsignedAlert({ alert_id: 'alert-dedup-1' }));
      const first = await ingestAlert(alert);
      const second = await ingestAlert(alert);
      expect(first.accepted).toBe(true);
      expect(second.accepted).toBe(false);
      expect(second.reason).toBe('duplicate');
    });
  });

  describe('emitAlert + listAlerts', () => {
    it('emite alerta firmada con hops=0 y la lista devuelve', async () => {
      const r = await emitAlert({
        kind: 'domain',
        indicator: 'evil.example.com',
        severity: 'critical',
        source_agent: 'GuardianAgent',
      });
      expect(r.accepted).toBe(true);
      expect(r.alert?.source_node).toBe(getNodeId());
      expect(r.alert?.hops).toBe(0);
      expect(r.alert?.alert_id).toMatch(/^[0-9a-f]{32}$/);

      const alerts = await listAlerts(10);
      expect(alerts.some((a) => a.alert_id === r.alert?.alert_id)).toBe(true);
    });
  });

  describe('meshStatus', () => {
    it('reporta node_id, peers y flags de config', () => {
      const s = meshStatus();
      expect(s.node_id).toBe(getNodeId());
      expect(s.max_hops).toBe(5);
      expect(s.mesh_key_configured).toBe(true);
      expect(s.peers).toEqual([]);
    });
  });
});
