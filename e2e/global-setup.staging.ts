/**
 * Playwright Global Setup for Staging Environment
 *
 * Seeds a test user in staging Supabase for E2E tests.
 * This runs once before all staging tests.
 *
 * Requires: STAGING_SUPABASE_URL and STAGING_SUPABASE_SERVICE_ROLE_KEY in environment.
 */

import { createClient } from '@supabase/supabase-js';
import type { FullConfig } from '@playwright/test';

const E2E_TEST_EMAIL = process.env.E2E_TEST_EMAIL || 'e2e-staging-test@byebut.com';
const E2E_TEST_PASSWORD = process.env.E2E_TEST_PASSWORD || 'StagingTest123!';

async function globalSetup(config: FullConfig) {
  const supabaseUrl = process.env.STAGING_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceRoleKey =
    process.env.STAGING_SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.log(
      '[E2E Staging Setup] STAGING_SUPABASE_URL / STAGING_SUPABASE_SERVICE_ROLE_KEY not set.'
    );
    console.log('[E2E Staging Setup] Skipping user seeding. Tests will use registration flow.');
    return;
  }

  console.log(`[E2E Staging Setup] Seeding staging test user: ${E2E_TEST_EMAIL}`);

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    // Check if user already exists
    const { data: existingUsers } = await supabase.auth.admin.listUsers();
    const existing = existingUsers?.users?.find((u) => u.email === E2E_TEST_EMAIL);

    if (existing) {
      console.log(`[E2E Staging Setup] Test user already exists: ${existing.id}`);

      // Ensure user is confirmed
      if (!existing.email_confirmed_at) {
        await supabase.auth.admin.updateUserById(existing.id, {
          email_confirm: true,
        });
        console.log('[E2E Staging Setup] Confirmed email for existing test user');
      }

      // Update user metadata for staging identification
      await supabase.auth.admin.updateUserById(existing.id, {
        user_metadata: {
          displayName: 'E2E Staging Test User',
          environment: 'staging',
        },
      });

      return;
    }

    // Create staging test user
    const { data, error } = await supabase.auth.admin.createUser({
      email: E2E_TEST_EMAIL,
      password: E2E_TEST_PASSWORD,
      email_confirm: true,
      user_metadata: {
        displayName: 'E2E Staging Test User',
        environment: 'staging',
      },
    });

    if (error) {
      console.error('[E2E Staging Setup] Failed to create test user:', error.message);
      return;
    }

    console.log(`[E2E Staging Setup] Test user created successfully: ${data.user?.id}`);

    // Register a test device for the user
    if (data.user) {
      const { error: deviceError } = await supabase.from('devices').insert({
        owner_user_id: data.user.id,
        device_id: 'e2e-staging-device-001',
        device_name: 'E2E Staging Device',
        device_type: 'web',
        registered_at: new Date().toISOString(),
        is_active: true,
        last_seen_at: new Date().toISOString(),
      });

      if (deviceError) {
        console.warn('[E2E Staging Setup] Could not create test device:', deviceError.message);
      } else {
        console.log('[E2E Staging Setup] Test device created successfully');
      }
    }
  } catch (err) {
    console.error('[E2E Staging Setup] Unexpected error:', err);
  }

  console.log('[E2E Staging Setup] Complete.');
}

export default globalSetup;
