// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * Seed script para crear parent demo y device smoke para el demo 31/08
 *
 * Uso:
 *   npm run seed:demo-parent
 *
 * Esto crea:
 * - Usuario: dev-parent-seed@byebut.test (password: ByeButDemo2026!)
 * - Device: smoke-fk (14503553-b86c-4a89-82cc-9d77fd88772a)
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY no están configuradas');
  process.exit(1);
}

// ─── Guard de entorno ──────────────────────────────────────────────────────
// Los seeds escriben datos reales: abortar en producción o contra URLs que
// no sean locales/dev, salvo opt-in explícito.
//   ALLOW_REMOTE_SEED=true  → permite URLs remotas (ej. proyecto Supabase dev)
//   ALLOW_PROD_SEED=true    → permite correr con NODE_ENV=production (peligroso)
const looksLocal = /^(https?:\/\/)?(localhost|127\.0\.0\.1|\[?::1\]?)([:/]|$)/.test(supabaseUrl);
const allowRemoteSeed = process.env.ALLOW_REMOTE_SEED === 'true';
if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PROD_SEED !== 'true') {
  console.error('❌ Abortado: NODE_ENV=production. Los seeds no corren contra producción.');
  process.exit(1);
}
if (!looksLocal && !allowRemoteSeed) {
  console.error(
    `❌ Abortado: SUPABASE_URL="${supabaseUrl}" no parece local/dev. ` +
      'Si es un proyecto de desarrollo remoto, reintentar con ALLOW_REMOTE_SEED=true.'
  );
  process.exit(1);
}

const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    persistSession: false,
  },
});

async function seedDemo() {
  try {
    console.log('🌱 Iniciando seed para demo parent...\n');

    // 1. Crear usuario parent
    const PARENT_EMAIL = 'dev-parent-seed@byebut.test';
    const PARENT_PASSWORD = 'ByeButDemo2026!';
    const PARENT_ID = 'b7bdb392-1487-4d4a-86f3-f89a37fec8d6';

    console.log(`📝 Creando usuario: ${PARENT_EMAIL}`);

    const { data: existingUser, error: checkError } =
      await supabaseAdmin.auth.admin.getUserById(PARENT_ID);

    if (existingUser) {
      console.log(`✅ Usuario ya existe: ${PARENT_ID}`);
    } else if (checkError) {
      // Crear nuevo usuario
      const { data: newUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
        id: PARENT_ID,
        email: PARENT_EMAIL,
        password: PARENT_PASSWORD,
        email_confirm: true,
        user_metadata: {
          displayName: 'Demo Parent',
          role: 'parent',
        },
      });

      if (createError) {
        console.error(`❌ Error creando usuario: ${createError.message}`);
        process.exit(1);
      }

      console.log(`✅ Usuario creado: ${(newUser as any)?.id ?? (newUser as any)?.user?.id}`);
    }

    // 2. Crear device smoke
    const DEVICE_ID = '14503553-b86c-4a89-82cc-9d77fd88772a';
    const DEVICE_NAME = 'smoke-fk';

    console.log(`\n📱 Creando device: ${DEVICE_NAME} (${DEVICE_ID})`);

    const { data: existingDevice } = await supabaseAdmin
      .from('devices_unified')
      .select('*')
      .eq('device_id', DEVICE_ID)
      .single();

    if (existingDevice) {
      console.log(`✅ Device ya existe: ${DEVICE_ID}`);
    } else {
      const { data: newDevice, error: deviceError } = await supabaseAdmin
        .from('devices_unified')
        .insert({
          device_id: DEVICE_ID,
          name: DEVICE_NAME,
          owner_id: PARENT_ID,
          owner_user_id: PARENT_ID,
          device_type: 'linux',
          platform: 'linux',
          device_category: 'laptop',
          status: 'allowed',
          is_verified: true,
          last_heartbeat_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (deviceError) {
        console.error(`❌ Error creando device: ${deviceError.message}`);
        process.exit(1);
      }

      console.log(`✅ Device creado: ${newDevice?.device_id}`);
    }

    console.log('\n✨ Seed completado exitosamente!\n');
    console.log('📋 Credenciales para el demo:');
    console.log(`   Email: ${PARENT_EMAIL}`);
    console.log(`   Password: ${PARENT_PASSWORD}`);
    console.log(`\n   Device: ${DEVICE_NAME} (${DEVICE_ID})`);

    process.exit(0);
  } catch (error) {
    console.error('❌ Error inesperado:', error);
    process.exit(1);
  }
}

seedDemo();
