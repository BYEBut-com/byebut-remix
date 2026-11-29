/**
 * Helpers de UI de autenticación (página real /auth de landing-next).
 *
 * Problema que resuelven: en `next dev` la página /auth es SSR y la
 * hidratación de React puede tardar varios segundos. Un click/submit antes
 * de hidratar dispara el submit NATIVO del <form> (GET → los credenciales
 * quedan en la URL como ?email=...&password=...) en vez del handler
 * onRegisterSubmit/onLoginSubmit de React.
 *
 * Sonda de hidratación: el botón "ver contraseña" (type="button", al lado
 * del input de password) usa onClick de React y cambia input[type] de
 * password → text. Cuando eso pasa, React ya attachó los handlers.
 */

import { expect, request as pwRequest, type Page } from '@playwright/test';
import { E2E_FRONTEND_URL } from '../test-constants';
import fs from 'fs';
import os from 'os';
import path from 'path';

const BASE = E2E_FRONTEND_URL;
const API_BASE = process.env.E2E_BACKEND_URL || 'http://localhost:3102';

// Cache del usuario compartido entre specs del mismo run (workers=1).
// /api/auth/* tiene rate limit de 10 req / 5 min por IP — registrar por UI
// en cada test agotaba la ventana y volvía flaky toda la suite.
const SHARED_USER_CACHE = path.join(os.tmpdir(), 'byebut-e2e-shared-user.json');
const SHARED_USER_TTL_MS = 50 * 60 * 1000; // 50 min (< ventana del rate limit)

interface SharedUserCreds {
  email: string;
  password: string;
  token: string;
  refreshToken: string;
  expiresAt: string | null;
  user: unknown;
  cookies: { name: string; value: string; domain: string; path: string }[];
  createdAt: number;
}

async function getOrCreateSharedUser(): Promise<SharedUserCreds> {
  try {
    if (fs.existsSync(SHARED_USER_CACHE)) {
      const cached = JSON.parse(fs.readFileSync(SHARED_USER_CACHE, 'utf8'));
      if (Date.now() - cached.createdAt < SHARED_USER_TTL_MS) return cached;
    }
  } catch {
    /* cache corrupto → recrear */
  }

  const email = `e2e-shared-${Date.now()}@byebut-test.com`;
  const password = 'SharedE2EPass123!';
  const ctx = await pwRequest.newContext();
  try {
    const res = await ctx.post(`${API_BASE}/api/auth/register`, {
      data: { email, password, displayName: 'E2E Shared', userType: 'family' },
    });
    if (!res.ok()) {
      throw new Error(`Shared user register failed: ${res.status()} ${await res.text()}`);
    }
    const data = await res.json();
    const state = await ctx.storageState();
    const creds: SharedUserCreds = {
      email,
      password,
      token: data.token,
      refreshToken: data.refreshToken,
      expiresAt: data.expiresAt ?? null,
      user: data.user,
      cookies: state.cookies as SharedUserCreds['cookies'],
      createdAt: Date.now(),
    };
    fs.writeFileSync(SHARED_USER_CACHE, JSON.stringify(creds));
    return creds;
  } finally {
    await ctx.dispose();
  }
}

/**
 * Deja el browser autenticado como el usuario compartido E2E:
 *  - Cookie httpOnly `byebut_session` (la lee el layout de /dashboard).
 *  - Sesión de supabase-js en localStorage (la lee auth-store client-side).
 *
 * 1 sola llamada a /api/auth/register por corrida (cache en tmpdir).
 */
export async function ensureAuthenticated(page: Page): Promise<SharedUserCreds> {
  const creds = await getOrCreateSharedUser();

  await page.context().addCookies(
    creds.cookies.map((c) => ({
      name: c.name,
      value: c.value,
      domain: c.domain,
      path: c.path,
    }))
  );

  // supabase-js persiste la sesión en localStorage bajo
  // sb-<project-ref>-auth-token. addInitScript la re-inyecta en cada
  // navegación (sobrevive a reloads dentro del test).
  const lsKey = 'sb-bcnlkieshcjseyyqnrwx-auth-token';
  const session = {
    access_token: creds.token,
    refresh_token: creds.refreshToken,
    expires_in: 3600,
    expires_at: creds.expiresAt
      ? Math.floor(new Date(creds.expiresAt).getTime() / 1000)
      : Math.floor(Date.now() / 1000) + 3600,
    token_type: 'bearer',
    user: creds.user,
  };
  await page.context().addInitScript(
    ([key, value]) => {
      try {
        window.localStorage.setItem(key as string, JSON.stringify(value));
      } catch {
        /* storage bloqueado → el cookie igual alcanza para el layout */
      }
    },
    [lsKey, session] as const
  );

  return creds;
}

/**
 * Espera a que el form de /auth esté hidratado.
 * @param passwordPlaceholder placeholder del input de password visible
 *   ('••••••••' en login, 'Mínimo 8 caracteres' en register).
 */
export async function ensureAuthHydrated(page: Page, passwordPlaceholder: string) {
  const pw = page.getByPlaceholder(passwordPlaceholder);
  await expect(pw).toBeVisible({ timeout: 20_000 });

  // El botón está dentro del mismo wrapper relative que el input.
  const toggle = pw.locator('xpath=..').locator('button[type="button"]').first();

  await expect(async () => {
    await toggle.click();
    await expect(pw).toHaveAttribute('type', 'text', { timeout: 2_000 });
  }).toPass({ timeout: 60_000 });

  // Restaurar a password para que asserts posteriores de type="password"
  // sigan siendo válidos (y no dejar la contraseña en texto plano).
  await toggle.click();
  await expect(pw).toHaveAttribute('type', 'password', { timeout: 5_000 });
}

/** Login vía el form real de /auth (modo login default). */
export async function loginViaUI(page: Page, email: string, password: string): Promise<string> {
  await page.goto(`${BASE}/auth`, { waitUntil: 'load' });
  await ensureAuthHydrated(page, '••••••••');

  await page.getByPlaceholder('tu@email.com').fill(email);
  await page.getByPlaceholder('••••••••').fill(password);
  await page
    .getByRole('button', { name: /Iniciar Sesión/i })
    .first()
    .click();

  await page.waitForTimeout(6000);
  return page.url();
}

/**
 * Registro de usuario nuevo vía /auth?mode=register.
 * Devuelve { email, url } — url puede no ser /dashboard si falló.
 */
export async function registerViaUI(
  page: Page,
  prefix: string,
  opts: { name?: string; password?: string } = {}
): Promise<{ email: string; url: string }> {
  const testEmail = `e2e-${prefix}-${Date.now()}@byebut-test.com`;
  await page.goto(`${BASE}/auth?mode=register`, { waitUntil: 'load' });
  await ensureAuthHydrated(page, 'Mínimo 8 caracteres');

  await page
    .getByRole('heading', { name: 'Registrarse', exact: true })
    .waitFor({ state: 'visible', timeout: 20_000 });

  await page.getByPlaceholder('Ej. Juan Pérez').fill(opts.name ?? 'E2E Test User');
  await page.getByPlaceholder('tu@email.com').fill(testEmail);
  await page.getByPlaceholder('Mínimo 8 caracteres').fill(opts.password ?? 'TestPass123!');
  await page.getByRole('button', { name: /Crear Cuenta Gratis/i }).click();

  await page.waitForURL(/\/dashboard/, { timeout: 30_000 }).catch(() => {});
  return { email: testEmail, url: page.url() };
}
