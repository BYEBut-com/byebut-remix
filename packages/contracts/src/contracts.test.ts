import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AuthSessionSchema,
  SessionOrgSchema,
  VerticalHubCreateItemSchema,
  VerticalHubItemSchema,
  VerticalHubStatusSchema,
  NicheProbeRequestSchema,
  Studio3DExportOptionsSchema,
} from './index.js';

test('AuthSessionSchema validates minimal session', () => {
  const parsed = AuthSessionSchema.parse({
    access_token: 'tok_123',
    user: { id: 'u1', email: 'dev@byebut.com', role: 'owner' },
  });
  assert.equal(parsed.user.id, 'u1');
});

test('SessionOrgSchema rejects invalid role', () => {
  assert.throws(() => SessionOrgSchema.parse({ id: 'org_1', name: 'ByeBut', role: 'supergod' }));
});

test('VerticalHub schemas validate item and reject empty title', () => {
  assert.equal(VerticalHubStatusSchema.parse('pending'), 'pending');
  const created = VerticalHubCreateItemSchema.parse({ title: '  Demo  ' });
  assert.equal(created.title, 'Demo');
  assert.equal(created.status, 'active');
  assert.throws(() => VerticalHubCreateItemSchema.parse({ title: '   ' }));

  const item = VerticalHubItemSchema.parse({
    id: 'item_1',
    title: 'Demo',
    status: 'active',
    value: 100,
  });
  assert.equal(item.value, 100);
});

test('NicheProbeRequestSchema applies defaults', () => {
  const req = NicheProbeRequestSchema.parse({ vertical: 'retail', query: 'pos' });
  assert.equal(req.region, 'UY');
  assert.equal(req.max_results, 20);
});

test('Studio3DExportOptionsSchema applies defaults', () => {
  const opts = Studio3DExportOptionsSchema.parse({});
  assert.equal(opts.format, 'glb');
  assert.equal(opts.unit, 'mm');
  assert.equal(opts.scale, 1);
  assert.equal(opts.binary, true);
});
