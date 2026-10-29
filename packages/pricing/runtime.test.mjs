import assert from 'node:assert/strict';
import test from 'node:test';

test('pricing package loads through its Node ESM entrypoint', async () => {
  const pricing = await import('./dist/index.js');

  assert.equal(typeof pricing.getCorporateTier, 'function');
  assert.equal(pricing.FAMILY_PRICING_MULTI.free.monthlyUSD, 0);
});
