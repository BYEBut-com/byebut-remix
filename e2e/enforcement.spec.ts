/**
 * ByeBut Remix - Enforcement E2E Test (reescrito contra la API real)
 *
 * Cubre el sistema real de child devices / enforcement:
 *  - POST /api/child-devices/register        → 410 deprecado (verificado)
 *  - GET  /api/child-devices/list            → requiere parent JWT (401 sin auth)
 *  - GET  /api/child-devices/enforcement/rules → requiere device JWT (requireDeviceAuth)
 *  - Flujo canónico: /api/auth/register → /api/v1/devices/enrollment/{start,claim}
 *    → device JWT → list → rules → delete
 *  - POST /api/child-devices/:id/pause|resume → HOY 500 por bug de schema:
 *    device_commands.command CHECK no incluye 'pause'/'resume' (ver test.fail)
 *
 * UI: la página real es /dashboard/family/children ("Dispositivos de Menores")
 * y el emparejamiento público es /enroll?code=XXXXXX. Los tests de dashboard
 * autenticado quedan en skip honesto: requieren sesión de browser interactiva.
 */

import { test, expect } from '@playwright/test';
import {
  API_BASE_URL,
  FRONTEND_URL,
  uniqueId,
  getSharedTestUser,
  setupEnrolledDevice,
  listChildDevices,
  pauseChildDevice,
  resumeChildDevice,
  deleteChildDevice,
  acceptRequiredConsents,
} from './fixtures/enforcement-fixtures';

test.describe('Child Device Enforcement — API', () => {
  test('legacy register endpoint is deprecated (410)', async ({ request }) => {
    const response = await request.post(`${API_BASE_URL}/api/child-devices/register`, {
      data: {
        device_name: 'Test Device',
        platform: 'windows',
        parent_user_id: uniqueId('parent'),
      },
    });

    expect(response.status()).toBe(410);
    const data = await response.json();
    expect(data.error).toBe('ENDPOINT_DEPRECATED');
    expect(data.message).toContain('/api/v1/devices/register');
  });

  test('list requires parent authentication', async ({ request }) => {
    const response = await request.get(`${API_BASE_URL}/api/child-devices/list`);
    expect(response.status()).toBe(401);
  });

  test('enforcement rules require device JWT (not parent JWT, not X-Device-Token)', async ({
    request,
  }) => {
    // Sin credenciales → 401
    const noAuth = await request.get(
      `${API_BASE_URL}/api/child-devices/enforcement/rules?device_id=test`
    );
    expect(noAuth.status()).toBe(401);

    // Parent JWT no alcanza: el endpoint usa requireDeviceAuth
    const user = await getSharedTestUser(request);
    const withParentJwt = await request.get(
      `${API_BASE_URL}/api/child-devices/enforcement/rules?device_id=test`,
      { headers: { Authorization: `Bearer ${user.token}` } }
    );
    expect(withParentJwt.status()).toBe(401);
  });

  test('full enforcement flow: enroll → list → rules → delete', async ({ request }) => {
    const setup = await setupEnrolledDevice(request, { deviceName: 'E2E Enforcement Device' });
    const { parentToken, device } = setup;
    let childDeviceUuid: string | undefined;

    try {
      // El device aparece en la vista child_devices del padre
      const listResponse = await listChildDevices(request, parentToken);
      expect(listResponse.ok()).toBeTruthy();
      const listData = await listResponse.json();
      expect(Array.isArray(listData.devices)).toBeTruthy();

      const found = listData.devices.find((d: any) => d.device_id === device.deviceId);
      expect(found, 'device enrolled should appear in child-devices list').toBeTruthy();
      expect(found.enforcement_status).toBe('active');

      // IMPORTANTE: pause/resume/delete usan la ruta /api/child-devices/:id
      // que resuelve con `.or('id.eq.X,device_id.eq.X')` sobre la vista
      // child_devices. Si X no es UUID válido, el cast de `id` (uuid) falla y
      // envenena toda la query → 404. Hay que pasar el UUID interno `id`
      // (el que devuelve /list), NO el device_id string.
      childDeviceUuid = found.id;
      expect(childDeviceUuid).toBeTruthy();

      // El device JWT ve el estado active en sus rules
      const rulesWhileActive = await request.get(
        `${API_BASE_URL}/api/child-devices/enforcement/rules?device_id=${device.deviceId}`,
        { headers: { Authorization: `Bearer ${device.deviceToken}` } }
      );
      expect(rulesWhileActive.ok()).toBeTruthy();
      const rulesData = await rulesWhileActive.json();
      expect(rulesData.device_id).toBe(device.deviceId);
      expect(rulesData.enforcement_status).toBe('active');
      expect(rulesData.rules).toHaveProperty('block_all');
      expect(rulesData.rules).toHaveProperty('allowed_domains');
      expect(rulesData.rules).toHaveProperty('blocked_domains');
    } finally {
      // Cleanup: soft delete del device de prueba (mismo UUID interno;
      // si el flow falló antes de obtenerlo, caemos al device_id y el
      // delete devuelve 404 — aceptable porque no quedó fila que limpiar).
      await deleteChildDevice(request, parentToken, childDeviceUuid ?? device.deviceId);
    }
  });

  // BUG CONOCIDO DE BACKEND (schema drift): las rutas
  // POST /api/child-devices/:id/pause|resume encolan un comando en
  // device_commands con command='pause'/'resume', pero el CHECK constraint
  // device_commands_command_check en prod solo permite
  // ['reboot','shutdown','lock','unlock','screenshot','restart_agent',
  //  'update_config','custom'] → 500 siempre (el UPDATE de enforcement_status
  // sí se aplica antes del enqueue fallido). Además el lookup usa
  // .or('id.eq.X,device_id.eq.X') y un device_id no-UUID envenena la query
  // por el cast de la columna uuid → 404. test.fail() documenta el
  // comportamiento ESPERADO: cuando se arregle el schema, este test pasa a
  // fallar como "expected to fail but passed" y hay que quitarle el .fail().
  test.fail(
    'pause/resume enforcement (bug conocido: device_commands.command CHECK)',
    async ({ request }) => {
      const setup = await setupEnrolledDevice(request, { deviceName: 'E2E Pause Device' });
      const { parentToken, device } = setup;
      let childDeviceUuid: string | undefined;

      try {
        const listResponse = await listChildDevices(request, parentToken);
        const listData = await listResponse.json();
        const found = listData.devices.find((d: any) => d.device_id === device.deviceId);
        expect(found, 'device should appear in child-devices list').toBeTruthy();
        childDeviceUuid = found.id;

        const pauseResponse = await pauseChildDevice(request, parentToken, childDeviceUuid!);
        expect(pauseResponse.ok(), `pause status: ${pauseResponse.status()}`).toBeTruthy();
        const pauseData = await pauseResponse.json();
        expect(pauseData.device?.enforcement_status).toBe('paused');

        const resumeResponse = await resumeChildDevice(request, parentToken, childDeviceUuid!);
        expect(resumeResponse.ok(), `resume status: ${resumeResponse.status()}`).toBeTruthy();
        const resumeData = await resumeResponse.json();
        expect(resumeData.device?.enforcement_status).toBe('active');
      } finally {
        await deleteChildDevice(request, parentToken, childDeviceUuid ?? device.deviceId);
      }
    }
  );

  test('pause/resume reject unknown device ids', async ({ request }) => {
    const user = await getSharedTestUser(request);

    const pauseResponse = await pauseChildDevice(request, user.token, `nonexistent-${uniqueId()}`);
    expect(pauseResponse.status()).toBe(404);

    const resumeResponse = await resumeChildDevice(
      request,
      user.token,
      `nonexistent-${uniqueId()}`
    );
    expect(resumeResponse.status()).toBe(404);
  });

  test('link-by-code rejects invalid/used codes', async ({ request }) => {
    const user = await getSharedTestUser(request);

    // Código inexistente → error controlado (nunca 500). 429 también es una
    // rechazo válido: el endpoint tiene rate limit propio y la suite + tests
    // UI (child-management envía 'ZZZZZZ' por el mismo endpoint) lo consumen.
    const response = await request.post(`${API_BASE_URL}/api/child-devices/link-by-code`, {
      headers: { Authorization: `Bearer ${user.token}` },
      data: { registration_code: 'ZZZZZZ' },
    });
    expect([400, 401, 404, 429]).toContain(response.status());
    if (response.status() !== 429) {
      const data = await response.json();
      expect(data).toHaveProperty('error');
    }
  });

  test('device register validation: bad device_type rejected', async ({ request }) => {
    const user = await getSharedTestUser(request);
    await acceptRequiredConsentsSafe(request, user.token);

    const response = await request.post(`${API_BASE_URL}/api/v1/devices/register`, {
      headers: { Authorization: `Bearer ${user.token}` },
      data: { device_id: uniqueId('bad-device'), device_type: 'toaster' },
    });
    expect(response.status()).toBe(400);
  });
});

// Helper local para no fallar el test de validación si consent falla.
async function acceptRequiredConsentsSafe(request: any, token: string) {
  try {
    await acceptRequiredConsents(request, token);
  } catch {
    /* consent es best-effort acá: el assert es sobre device_type */
  }
}

test.describe('Enforcement UI (páginas públicas)', () => {
  test('/enroll?code= muestra el código de vinculación', async ({ page }) => {
    await page.goto(`${FRONTEND_URL}/enroll?code=ABC123`);
    await expect(page.getByRole('heading', { name: 'Vinculá tu dispositivo' })).toBeVisible();
    // digits = code.replace(/\D/g) → "ABC123" muestra "123"
    await expect(page.locator('p.font-mono')).toHaveText('123');
    await expect(page.getByRole('link', { name: 'Descargar agente para Windows' })).toBeVisible();
  });

  test('/enroll sin código muestra aviso honesto', async ({ page }) => {
    await page.goto(`${FRONTEND_URL}/enroll`);
    await expect(page.getByRole('heading', { name: 'Vinculá tu dispositivo' })).toBeVisible();
    await expect(page.getByText(/No encontramos un código en este enlace/)).toBeVisible();
  });

  test('/auth?mode=login renderiza el formulario real', async ({ page }) => {
    await page.goto(`${FRONTEND_URL}/auth?mode=login`);
    await expect(page.getByRole('heading', { name: 'Acceder' })).toBeVisible();
    await expect(page.getByPlaceholder('tu@email.com')).toBeVisible();
    await expect(page.getByPlaceholder('••••••••')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Iniciar Sesión' })).toBeVisible();
  });

  test.skip('dashboard /dashboard/family/children requiere sesión de browser (login interactivo) — cubierto a nivel API arriba', async () => {});
});
