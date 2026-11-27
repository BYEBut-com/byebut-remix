/**
 * ByeBut Database Seeder
 *
 * This script populates the database with sample data for development and testing.
 * It should be run AFTER migrations have been applied.
 *
 * Usage:
 *   npm run seed:db
 *   or
 *   node --import tsx scripts/seedDatabase.ts
 */

import { Pool } from 'pg';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import path from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables from project root
dotenv.config({ path: path.join(__dirname, '..', '.env') });

// Parse DATABASE_URL or construct from individual components
const parseDatabaseUrl = () => {
  const databaseUrl = process.env.DATABASE_URL;

  if (databaseUrl) {
    return databaseUrl.replace('postgres://', 'postgresql://');
  }

  const host = process.env.DB_HOST || 'localhost';
  const port = process.env.DB_PORT || '5432';
  const database = process.env.DB_NAME || 'byebut_db';
  const user = process.env.DB_USER || 'postgres';
  const password = process.env.DB_PASSWORD || 'postgres';

  return `postgresql://${user}:${password}@${host}:${port}/${database}`;
};

const databaseUrl = parseDatabaseUrl();

// ─── Guard de entorno ──────────────────────────────────────────────────────
// Los seeds escriben datos reales: abortar en producción o contra URLs que
// no sean locales/dev, salvo opt-in explícito.
//   ALLOW_REMOTE_SEED=true  → permite hosts remotos (ej. Supabase pooler dev)
//   ALLOW_PROD_SEED=true    → permite correr con NODE_ENV=production (peligroso)
const looksLocalDb = /\/\/(?:[^@/]*@)?(localhost|127\.0\.0\.1|\[?::1\]?)([:/]|$)/.test(databaseUrl);
const allowRemoteSeed = process.env.ALLOW_REMOTE_SEED === 'true';
if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PROD_SEED !== 'true') {
  console.error('❌ Abortado: NODE_ENV=production. Los seeds no corren contra producción.');
  process.exit(1);
}
if (!looksLocalDb && !allowRemoteSeed) {
  console.error(
    '❌ Abortado: DATABASE_URL no parece local/dev. ' +
      'Si es una base de desarrollo remota, reintentar con ALLOW_REMOTE_SEED=true.'
  );
  process.exit(1);
}

const pool = new Pool({
  connectionString: databaseUrl,
  ssl:
    process.env.DB_SSL === 'false'
      ? false
      : {
          rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
        },
});

/**
 * Seed profiles (uses existing Supabase Auth users)
 * NOTE: This script only updates profiles for existing auth.users.
 * Users should be created via the normal auth flow or Supabase dashboard.
 */
async function seedUsers() {
  console.log('🌱 Updating profiles for existing auth.users...');

  // Get existing users from auth.users
  const authUsersResult = await pool.query(
    'SELECT id, email FROM auth.users ORDER BY created_at DESC LIMIT 10'
  );
  const authUsers = authUsersResult.rows;

  if (authUsers.length === 0) {
    console.log('  ⚠ No auth.users found. Skipping profile seeding.');
    console.log('  💡 Create users via the auth flow or Supabase dashboard first.');
    return;
  }

  console.log(`  Found ${authUsers.length} existing auth.users`);

  const profileUpdates = [
    {
      email_pattern: 'demo',
      display_name: 'Demo Parent',
      timezone: 'America/Montevideo',
      language: 'es',
    },
    {
      email_pattern: 'maria',
      display_name: 'María González',
      timezone: 'America/Montevideo',
      language: 'es',
    },
    {
      email_pattern: 'carlos',
      display_name: 'Carlos Rodríguez',
      timezone: 'America/Montevideo',
      language: 'es',
    },
  ];

  for (const authUser of authUsers) {
    // Find matching profile update based on email pattern
    const update = profileUpdates.find((u) =>
      authUser.email.toLowerCase().includes(u.email_pattern)
    );

    if (update) {
      try {
        const result = await pool.query(
          `INSERT INTO profiles (id, email, display_name, timezone, language)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (id) DO UPDATE SET
             display_name = EXCLUDED.display_name,
             timezone = EXCLUDED.timezone,
             language = EXCLUDED.language,
             updated_at = NOW()
           RETURNING id, email`,
          [authUser.id, authUser.email, update.display_name, update.timezone, update.language]
        );

        console.log(`  ✓ Profile updated: ${authUser.email} (ID: ${result.rows[0].id})`);
      } catch (error: any) {
        console.log(`  ⚠ Failed to update profile for ${authUser.email}: ${error.message}`);
      }
    } else {
      console.log(`  ℹ No update pattern for ${authUser.email}, skipping`);
    }
  }

  console.log('✅ Profiles updated successfully\n');
}

/**
 * Seed devices for the test users
 */
async function seedDevices() {
  console.log('🌱 Seeding devices...');

  // Get user IDs
  const usersResult = await pool.query('SELECT id, email FROM profiles ORDER BY email');
  const users = usersResult.rows;

  if (users.length === 0) {
    console.log('  ⚠ No users found. Skipping device seeding.');
    return;
  }

  const devices = [
    {
      owner_email: 'demo@byebut.local',
      device_id: 'demo-parent-phone',
      device_name: "Demo Parent's Phone",
      device_type: 'android',
    },
    {
      owner_email: 'demo@byebut.local',
      device_id: 'demo-child-tablet',
      device_name: "Demo Child's Tablet",
      device_type: 'ios',
    },
    {
      owner_email: 'parent1@byebut.local',
      device_id: 'maria-phone',
      device_name: "María's Phone",
      device_type: 'android',
    },
    {
      owner_email: 'parent1@byebut.local',
      device_id: 'juan-tablet',
      device_name: "Juan's Tablet",
      device_type: 'ios',
    },
    {
      owner_email: 'parent2@byebut.local',
      device_id: 'carlos-desktop',
      device_name: "Carlos's Desktop",
      device_type: 'desktop',
    },
  ];

  for (const device of devices) {
    const owner = users.find((u) => u.email === device.owner_email);
    if (!owner) {
      console.log(`  ⚠ User not found for device: ${device.device_name}`);
      continue;
    }

    const result = await pool.query(
      `INSERT INTO devices (owner_user_id, device_id, device_name, device_type)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (device_id) DO UPDATE SET
         device_name = EXCLUDED.device_name,
         device_type = EXCLUDED.device_type,
         last_seen_at = NOW()
       RETURNING id, device_name`,
      [owner.id, device.device_id, device.device_name, device.device_type]
    );

    console.log(`  ✓ Device created/updated: ${device.device_name} (ID: ${result.rows[0].id})`);
  }

  console.log('✅ Devices seeded successfully\n');
}

/**
 * Seed subscriptions for test users
 */
async function seedSubscriptions() {
  console.log('🌱 Seeding subscriptions...');

  const usersResult = await pool.query('SELECT id, email FROM profiles ORDER BY email');
  const users = usersResult.rows;

  if (users.length === 0) {
    console.log('  ⚠ No users found. Skipping subscription seeding.');
    return;
  }

  const subscriptions = [
    {
      user_email: 'demo@byebut.local',
      plan_type: 'family',
      status: 'active',
      max_devices: 10,
    },
    {
      user_email: 'parent1@byebut.local',
      plan_type: 'family',
      status: 'trial',
      max_devices: 5,
    },
    {
      user_email: 'parent2@byebut.local',
      plan_type: 'free',
      status: 'active',
      max_devices: 5,
    },
  ];

  for (const sub of subscriptions) {
    const user = users.find((u) => u.email === sub.user_email);
    if (!user) {
      console.log(`  ⚠ User not found for subscription: ${sub.user_email}`);
      continue;
    }

    const result = await pool.query(
      `INSERT INTO subscriptions (user_id, plan_type, status, max_devices)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id) DO UPDATE SET
         plan_type = EXCLUDED.plan_type,
         status = EXCLUDED.status,
         max_devices = EXCLUDED.max_devices,
         updated_at = NOW()
       RETURNING id, plan_type, status`,
      [user.id, sub.plan_type, sub.status, sub.max_devices]
    );

    console.log(
      `  ✓ Subscription created/updated: ${sub.user_email} (${sub.plan_type} - ${sub.status})`
    );
  }

  console.log('✅ Subscriptions seeded successfully\n');
}

/**
 * Seed sample audit logs
 */
async function seedAuditLogs() {
  console.log('🌱 Seeding audit logs...');

  const usersResult = await pool.query('SELECT id FROM profiles LIMIT 2');
  const users = usersResult.rows;

  if (users.length === 0) {
    console.log('  ⚠ No users found. Skipping audit log seeding.');
    return;
  }

  const events = [
    { event_type: 'login', success: true },
    { event_type: 'device_register', success: true },
    { event_type: 'session_create', success: true },
    { event_type: 'login', success: false, failure_reason: 'Invalid password' },
  ];

  for (const user of users) {
    for (const event of events) {
      await pool.query(
        `INSERT INTO audit_log (user_id, event_type, success, failure_reason)
         VALUES ($1, $2, $3, $4)`,
        [user.id, event.event_type, event.success, event.failure_reason || null]
      );
    }
  }

  console.log(`  ✓ Created ${events.length * users.length} audit log entries`);
  console.log('✅ Audit logs seeded successfully\n');
}

/**
 * Main seeding function
 */
async function main() {
  console.log('🚀 ByeBut Database Seeder\n');
  console.log('=====================================\n');

  try {
    // Test database connection
    console.log('Testing database connection...');
    await pool.query('SELECT NOW()');
    console.log('✅ Database connection successful\n');

    // Run seed functions
    await seedUsers();
    await seedDevices();
    await seedSubscriptions();
    await seedAuditLogs();

    console.log('=====================================');
    console.log('🎉 Database seeding completed successfully!\n');

    console.log('📝 To test, create users in Supabase Auth Dashboard:');
    console.log('  Email: demo@byebut.local');
    console.log('  Password: demo123 (or your choice)');
    console.log('  The trigger will auto-create profiles entry.\n');
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

main();
