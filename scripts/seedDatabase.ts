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

const pool = new Pool({
  connectionString: parseDatabaseUrl(),
  ssl: process.env.DB_SSL === 'false' ? false : {
    rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
  },
});

/**
 * Seed profiles (uses Supabase Auth)
 * NOTE: In production, users register via Supabase Auth which auto-creates profiles.
 * This seed is for development only - profiles need auth.users entries first.
 */
async function seedUsers() {
  console.log('🌱 Seeding profiles...');
  console.log('⚠️  Note: This requires manual auth.users creation in Supabase dashboard first.');
  
  const users = [
    {
      email: 'demo@byebut.local',
      display_name: 'Demo Parent',
      timezone: 'America/Montevideo',
      language: 'es',
    },
    {
      email: 'parent1@byebut.local',
      display_name: 'María González',
      timezone: 'America/Montevideo',
      language: 'es',
    },
    {
      email: 'parent2@byebut.local',
      display_name: 'Carlos Rodríguez',
      timezone: 'America/Montevideo',
      language: 'es',
    },
  ];
  
  for (const user of users) {
    const result = await pool.query(
      `INSERT INTO profiles (email, display_name, timezone, language)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO UPDATE SET
         display_name = EXCLUDED.display_name,
         updated_at = NOW()
       RETURNING id, email`,
      [user.email, user.display_name, user.timezone, user.language]
    );
    
    console.log(`  ✓ Profile created/updated: ${user.email} (ID: ${result.rows[0].id})`);
  }
  
  console.log('✅ Profiles seeded successfully\n');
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
    const owner = users.find(u => u.email === device.owner_email);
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
    const user = users.find(u => u.email === sub.user_email);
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
    
    console.log(`  ✓ Subscription created/updated: ${sub.user_email} (${sub.plan_type} - ${sub.status})`);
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
