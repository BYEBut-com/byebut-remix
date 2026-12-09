/**
 * Playwright Global Teardown — limpieza de usuarios efímeros de E2E.
 *
 * Las suites registran usuarios reales en Supabase auth (`e2e-*@byebut-test.com`,
 * `dbg-*`, `probe-*`, `test-user-*@byebut-test.local`) y nunca los borraban —
 * ~85 usuarios de test se acumularon en prod (ver docs/PENDIENTES.md).
 *
 * Borra por patrón de email TODOS los usuarios efímeros, salvo el usuario
 * sembrado persistente `e2e-test-user@byebut-test.com` (global-setup.ts lo
 * reutiliza entre corridas). También invalida el cache del shared-user para
 * que la próxima corrida lo recree si fue borrado.
 *
 * Sin SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY en env → skip silencioso
 * (mismo contrato que global-setup.ts).
 */

import { createClient } from '@supabase/supabase-js';
import type { FullConfig } from '@playwright/test';
import fs from 'fs';
import os from 'os';
import path from 'path';

/** Usuario persistente sembrado por global-setup.ts — NUNCA borrar. */
const SEEDED_USER_EMAIL = 'e2e-test-user@byebut-test.com';

/**
 * Patrones de emails efímeros creados por los specs/fixtures:
 *  - e2e-user-*, e2e-shared-*, e2e-reg-*, e2e-critical-*, e2e-child*,
 *    e2e-enroll-*, e2e-probe-*, e2e-revenue-*, e2e-checkout-*, e2e-webhook-*
 *  - dbg-*, probe-* (@byebut-test.com)
 *  - test-user-*@byebut-test.local
 */
const EPHEMERAL_EMAIL =
  /^(e2e-(?!test-user@)[a-z0-9-]+|dbg-[a-z0-9-]+|probe-[a-z0-9-]+|test-user-[a-z0-9-]+)@(byebut-test\.com|byebut-test\.local)$/i;

const SHARED_USER_CACHE = path.join(os.tmpdir(), 'byebut-e2e-shared-user.json');

async function globalTeardown(_config: FullConfig) {
  const supabaseUrl = process.env.SUPABASE_URL || '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.log(
      '[E2E Teardown] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set. Skipping cleanup.'
    );
    return;
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  let deleted = 0;
  let page = 1;
  const perPage = 200;

  for (;;) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
    if (error) {
      console.error('[E2E Teardown] listUsers failed:', error.message);
      break;
    }
    const users = data?.users ?? [];
    if (users.length === 0) break;

    for (const u of users) {
      const email = u.email ?? '';
      if (email === SEEDED_USER_EMAIL) continue;
      if (!EPHEMERAL_EMAIL.test(email)) continue;
      const { error: delErr } = await supabase.auth.admin.deleteUser(u.id);
      if (delErr) {
        console.warn(`[E2E Teardown] no se pudo borrar ${email}: ${delErr.message}`);
      } else {
        deleted++;
      }
    }

    if (users.length < perPage) break;
    page++;
    if (page > 20) break; // safety: máx ~4000 usuarios escaneados
  }

  // El shared-user cache puede apuntar a un usuario recién borrado.
  try {
    if (fs.existsSync(SHARED_USER_CACHE)) fs.unlinkSync(SHARED_USER_CACHE);
  } catch {
    /* cache ya inexistente o sin permisos — no es fatal */
  }

  console.log(`[E2E Teardown] Complete. ${deleted} usuario(s) efímero(s) eliminados.`);
}

export default globalTeardown;
