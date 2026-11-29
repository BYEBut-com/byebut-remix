/**
 * E2E Test – Gamification Flow (reescrito contra la API real)
 *
 * Realidad verificada en server/routes/gamificationEvents.ts (montado en
 * /api/v1/gamification, alias legacy /api/gamification):
 *  - POST /events        → requireDeviceAuth (device JWT del enrollment/claim)
 *                          body: { device_id, event_type, timestamp, data? }
 *                          event_type enum: screen_time_respected, curfew_complied,
 *                          healthy_break_taken, content_filtered, positive_behavior,
 *                          co2_milestone, carbon_hashrate_yield, disconnection_streak
 *                          → { success, reward_applied, xp_rewarded, coins_rewarded }
 *                            o { reward_applied:false, cooldown_active:true }
 *  - GET  /rules         → público → { rules: { <event_type>: {...} } }
 *                          OJO: rules es OBJETO keyed por event_type, no array
 *  - GET  /leaderboard   → requireAuth → { leaderboard: [{user_id, display_name,
 *                          family_xp, kid_coins}] }
 *  - GET  /xp-history    → requireAuth
 *  - GET  /device/:id    → requireAuth
 *
 * El spec viejo posteaba a /api/gamification/events sin device JWT y asumía
 * rules como array — ambos incorrectos. Acá se usa el flujo real:
 * register → enrollment/start → enrollment/claim → device JWT → events.
 */

import { test, expect } from '@playwright/test';
import {
  API_BASE_URL,
  uniqueId,
  getSharedTestUser,
  setupEnrolledDevice,
} from './fixtures/enforcement-fixtures';

const GAMIFICATION = `${API_BASE_URL}/api/v1/gamification`;

const VALID_EVENT_TYPES = [
  'screen_time_respected',
  'curfew_complied',
  'healthy_break_taken',
  'content_filtered',
  'positive_behavior',
  'co2_milestone',
  'carbon_hashrate_yield',
  'disconnection_streak',
] as const;

function gamificationEvent(deviceId: string, eventType: string) {
  return {
    device_id: deviceId,
    event_type: eventType,
    timestamp: new Date().toISOString(),
    data: { source: 'e2e' },
  };
}

test.describe('Gamification API — rules y auth', () => {
  test('GET /rules es público y devuelve objeto keyed por event_type', async ({ request }) => {
    const response = await request.get(`${GAMIFICATION}/rules`);
    expect(response.ok()).toBeTruthy();

    const body = await response.json();
    expect(body).toHaveProperty('rules');
    // Regla real: rules es un Record<event_type, GamificationRule>, NO un array
    expect(Array.isArray(body.rules)).toBe(false);
    expect(typeof body.rules).toBe('object');

    for (const eventType of VALID_EVENT_TYPES) {
      expect(body.rules, `missing rule for ${eventType}`).toHaveProperty(eventType);
      expect(body.rules[eventType]).toHaveProperty('xp_reward');
      expect(body.rules[eventType]).toHaveProperty('coins_reward');
      expect(body.rules[eventType]).toHaveProperty('cooldown_minutes');
    }
  });

  test('POST /events requiere device JWT', async ({ request }) => {
    const response = await request.post(`${GAMIFICATION}/events`, {
      data: gamificationEvent('any-device', 'screen_time_respected'),
    });
    expect(response.status()).toBe(401);
  });

  test('POST /events con parent JWT también es rechazado (no es device auth)', async ({
    request,
  }) => {
    const user = await getSharedTestUser(request);
    const response = await request.post(`${GAMIFICATION}/events`, {
      headers: { Authorization: `Bearer ${user.token}` },
      data: gamificationEvent('any-device', 'screen_time_respected'),
    });
    // requireDeviceAuth espera JWT de device (aud=device-agent), no el de usuario
    expect([401, 403]).toContain(response.status());
  });

  test('GET /leaderboard requiere autenticación', async ({ request }) => {
    const response = await request.get(`${GAMIFICATION}/leaderboard`);
    expect(response.status()).toBe(401);
  });

  test('GET /leaderboard con user JWT devuelve { leaderboard: [...] }', async ({ request }) => {
    const user = await getSharedTestUser(request);
    const response = await request.get(`${GAMIFICATION}/leaderboard`, {
      headers: { Authorization: `Bearer ${user.token}` },
    });
    expect(response.ok()).toBeTruthy();

    const body = await response.json();
    expect(body).toHaveProperty('leaderboard');
    expect(Array.isArray(body.leaderboard)).toBeTruthy();
    if (body.leaderboard.length > 0) {
      const entry = body.leaderboard[0];
      expect(entry).toHaveProperty('user_id');
      expect(entry).toHaveProperty('family_xp');
      expect(entry).toHaveProperty('kid_coins');
    }
  });
});

test.describe('Gamification API — events con device JWT real', () => {
  test('eventos repetidos: respuesta honesta y cooldown eventual', async ({ request }) => {
    const setup = await setupEnrolledDevice(request);
    const { device } = setup;

    // Realidad del backend (gamificationEvents.ts):
    //  - isEventInCooldown es GLOBAL por event_type (no filtra por device/user):
    //    si cualquier usuario generó ese evento dentro de cooldown_minutes,
    //    el reward se skipea → { success:true, reward_applied:false, cooldown_active:true }
    //  - La tx de XP solo se graba cuando family_state ya existía, así que el
    //    primer evento de un user nuevo crea el state sin registrar tx.
    // Contrato honesto: todos responden success y tarde o temprano aparece
    // cooldown_active. Usamos un tipo poco común para minimizar interferencia.
    const bodies = [];
    for (let i = 0; i < 3; i++) {
      const res = await request.post(`${GAMIFICATION}/events`, {
        headers: { Authorization: `Bearer ${device.deviceToken}` },
        data: gamificationEvent(device.deviceId, 'disconnection_streak'),
      });
      expect(res.ok()).toBeTruthy();
      bodies.push(await res.json());
    }

    for (const body of bodies) {
      expect(body.success).toBe(true);
      expect(typeof body.reward_applied).toBe('boolean');
      if (body.reward_applied) {
        expect(body.xp_rewarded).toBeGreaterThan(0);
        expect(body.coins_rewarded).toBeGreaterThan(0);
      } else {
        expect(body.cooldown_active).toBe(true);
      }
    }

    // Al menos un evento debe haber caído en cooldown (3 envíos del mismo tipo)
    expect(bodies.some((b) => b.cooldown_active === true)).toBe(true);
  });

  test('event_type fuera del enum es rechazado (400)', async ({ request }) => {
    const setup = await setupEnrolledDevice(request);
    const response = await request.post(`${GAMIFICATION}/events`, {
      headers: { Authorization: `Bearer ${setup.device.deviceToken}` },
      data: gamificationEvent(setup.device.deviceId, 'invented_event_type'),
    });
    expect(response.status()).toBe(400);
  });

  test('device_id desconocido → 404 (device not linked to user)', async ({ request }) => {
    const setup = await setupEnrolledDevice(request);
    const response = await request.post(`${GAMIFICATION}/events`, {
      headers: { Authorization: `Bearer ${setup.device.deviceToken}` },
      data: gamificationEvent(`ghost-${uniqueId()}`, 'curfew_complied'),
    });
    expect(response.status()).toBe(404);
  });

  test('GET /device/:deviceId devuelve estado de gamificación del device', async ({ request }) => {
    const setup = await setupEnrolledDevice(request);
    const response = await request.get(`${GAMIFICATION}/device/${setup.device.deviceId}`, {
      headers: { Authorization: `Bearer ${setup.parentToken}` },
    });
    expect(response.ok()).toBeTruthy();
    const body = await response.json();
    // La respuesta combina family_state + eventos; al menos no debe ser error
    expect(body).toBeTruthy();
  });
});
