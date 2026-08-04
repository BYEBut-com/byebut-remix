import test from 'node:test';
import assert from 'node:assert/strict';
import { registerUser, loginUser, getUserByEmail } from './authStore.ts';

test('register and login user with JWT-backed session', async () => {
  const email = `test-${Date.now()}@byebut.local`;
  const password = 'StrongPass123!';

  const created = await registerUser({ email, password, displayName: 'Test User' });
  assert.equal(created.email, email);
  assert.ok(created.userId);
  assert.ok(created.token);

  const login = await loginUser({ email, password });
  assert.equal(login.email, email);
  assert.ok(login.token);
  assert.ok(await getUserByEmail(email));
});
