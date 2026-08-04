/**
 * Playwright Global Setup
 *
 * Seeds a test user in Supabase for E2E tests.
 * This runs once before all tests.
 *
 * Requires: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in environment.
 */

import { createClient } from '@supabase/supabase-js';
import type { FullConfig } from '@playwright/test';

const E2E_TEST_EMAIL = process.env.E2E_TEST_EMAIL || 'e2e-test-user@byebut-test.com';
const E2E_TEST_PASSWORD = process.env.E2E_TEST_PASSWORD || 'TestPassword123!';

async function globalSetup(config: FullConfig) {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    const usedBy = process.env.CI ? 'CI' : 'local';
    console.log(`[E2E Setup] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set. Skipping user seeding (${usedBy}).`);
    console.log('[E2E Setup] Tests will use a clean registration flow instead.');
    return;
  }

  console.log(`[E2E Setup] Seeding test user: ${E2E_TEST_EMAIL}`);

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    // Check if user already exists
    const { data: existingUsers } = await supabase.auth.admin.listUsers();
    const existing = existingUsers?.users?.find(u => u.email === E2E_TEST_EMAIL);

    if (existing) {
      console.log(`[E2E Setup] Test user already exists: ${existing.id}`);
      // Ensure user is confirmed
      if (!existing.email_confirmed_at) {
        await supabase.auth.admin.updateUserById(existing.id, {
          email_confirm: true,
        });
        console.log('[E2E Setup] Confirmed email for existing test user');
      }
      return;
    }

    // Create test user
    const { data, error } = await supabase.auth.admin.createUser({
      email: E2E_TEST_EMAIL,
      password: E2E_TEST_PASSWORD,
      email_confirm: true,
      user_metadata: {
        displayName: 'E2E Test User',
      },
    });

    if (error) {
      console.error('[E2E Setup] Failed to create test user:', error.message);
      return;
    }

    console.log(`[E2E Setup] Test user created successfully: ${data.user?.id}`);

    // Register a test device for the user
    if (data.user) {
      const { error: deviceError } = await supabase.from('devices').insert({
        owner_user_id: data.user.id,
        device_id: 'e2e-test-device-001',
        device_name: 'E2E Test Device',
        device_type: 'web',
        registered_at: new Date().toISOString(),
        is_active: true,
        last_seen_at: new Date().toISOString(),
      });

      if (deviceError) {
        console.warn('[E2E Setup] Could not create test device:', deviceError.message);
      } else {
        console.log('[E2E Setup] Test device created successfully');
      }
    }
  } catch (err) {
    console.error('[E2E Setup] Unexpected error:', err);
  }

  console.log('[E2E Setup] Complete.');
}

export default globalSetup;

