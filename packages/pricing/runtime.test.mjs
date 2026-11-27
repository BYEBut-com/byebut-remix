import assert from 'node:assert/strict';
import test from 'node:test';

test('pricing package loads through its Node ESM entrypoint', async () => {
  const pricing = await import('./dist/index.js');

  assert.equal(typeof pricing.getCorporateTier, 'function');
  // FAMILY_PRICING es el catálogo cobrable (Mercado Pago / $BYE).
  assert.equal(pricing.FAMILY_PRICING.free.monthlyUSD, 0);
  assert.equal(pricing.FAMILY_PRICING.premium.monthlyUSD, 9.99);
  assert.equal(pricing.FAMILY_PRICING.premium.monthlyUYU, 390);
  assert.equal(pricing.TV_SCREEN_PRICING.sku, 'tvScreenSaaS');
});
