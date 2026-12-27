// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * Auth Error Analysis Script
 *
 * Analyzes authentication errors in audit_log to identify patterns:
 * - Invalid password errors
 * - Failed login attempts
 * - Users affected
 * - Time patterns
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config({ path: join(__dirname, '..', '.env') });

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing required environment variables');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

interface AuthError {
  id: string;
  user_id: string;
  event_type: string;
  event_timestamp: string;
  success: boolean;
  failure_reason: string | null;
  ip_address: string | null;
  user_agent: string | null;
}

async function getAuthErrors(): Promise<AuthError[]> {
  try {
    const { data, error } = await supabase
      .from('audit_log')
      .select('*')
      .or('event_type.eq.login,event_type.eq.register_success,event_type.eq.login_failure')
      .order('event_timestamp', { ascending: false })
      .limit(50);

    if (error) throw error;
    return data || [];
  } catch (error: any) {
    console.error('Error fetching auth logs:', error.message);
    return [];
  }
}

async function getUserEmails(userIds: string[]): Promise<Map<string, string>> {
  const emailMap = new Map<string, string>();

  try {
    const { data, error } = await supabase.from('users').select('id, email').in('id', userIds);

    if (error) throw error;

    data?.forEach((user) => {
      emailMap.set(user.id, user.email);
    });
  } catch (error: any) {
    console.error('Error fetching user emails:', error.message);
  }

  return emailMap;
}

async function analyzeErrors() {
  console.log('🔍 Analyzing Authentication Errors...\n');
  console.log('='.repeat(60));

  const authLogs = await getAuthErrors();

  if (authLogs.length === 0) {
    console.log('No auth logs found');
    return;
  }

  // Separate by success/failure
  const successfulLogins = authLogs.filter((log) => log.event_type === 'login' && log.success);
  const failedLogins = authLogs.filter(
    (log) => (log.event_type === 'login' || log.event_type === 'login_failure') && !log.success
  );
  const registrations = authLogs.filter((log) => log.event_type === 'register_success');

  console.log(`\n📊 Total Auth Events: ${authLogs.length}`);
  console.log(`✅ Successful Logins: ${successfulLogins.length}`);
  console.log(`❌ Failed Logins: ${failedLogins.length}`);
  console.log(`📝 Registrations: ${registrations.length}`);

  // Analyze failure reasons
  console.log('\n' + '='.repeat(60));
  console.log('❌ FAILURE REASONS');
  console.log('='.repeat(60));

  const failureReasons = new Map<string, number>();
  failedLogins.forEach((log) => {
    const reason = log.failure_reason || 'Unknown';
    failureReasons.set(reason, (failureReasons.get(reason) || 0) + 1);
  });

  failureReasons.forEach((count, reason) => {
    console.log(`\n${reason}: ${count} occurrences`);
  });

  // Get user emails for failed logins
  const failedUserIds = [...new Set(failedLogins.map((log) => log.user_id).filter(Boolean))];
  const emailMap = await getUserEmails(failedUserIds);

  // Show failed login details
  console.log('\n' + '='.repeat(60));
  console.log('❌ FAILED LOGIN DETAILS');
  console.log('='.repeat(60));

  failedLogins.slice(0, 10).forEach((log, index) => {
    const email = emailMap.get(log.user_id) || 'Unknown';
    console.log(`\n${index + 1}. User: ${email}`);
    console.log(`   User ID: ${log.user_id}`);
    console.log(`   Timestamp: ${log.event_timestamp}`);
    console.log(`   Reason: ${log.failure_reason}`);
    console.log(`   IP: ${log.ip_address || 'N/A'}`);
  });

  // Analyze patterns by user
  console.log('\n' + '='.repeat(60));
  console.log('👤 USERS WITH MULTIPLE FAILURES');
  console.log('='.repeat(60));

  const failuresByUser = new Map<string, number>();
  failedLogins.forEach((log) => {
    failuresByUser.set(log.user_id, (failuresByUser.get(log.user_id) || 0) + 1);
  });

  const usersWithMultipleFailures = [...failuresByUser.entries()]
    .filter(([_, count]) => count > 1)
    .sort((a, b) => b[1] - a[1]);

  if (usersWithMultipleFailures.length > 0) {
    usersWithMultipleFailures.forEach(([userId, count]) => {
      const email = emailMap.get(userId) || 'Unknown';
      console.log(`\n${email}: ${count} failed attempts`);
    });
  } else {
    console.log('\nNo users with multiple failed attempts');
  }

  // Time analysis
  console.log('\n' + '='.repeat(60));
  console.log('⏰ TIME PATTERN ANALYSIS');
  console.log('='.repeat(60));

  const recentFailures = failedLogins.filter((log) => {
    const logTime = new Date(log.event_timestamp);
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    return logTime > oneDayAgo;
  });

  console.log(`\nFailed logins in last 24 hours: ${recentFailures.length}`);

  if (recentFailures.length > 0) {
    console.log('\nMost recent failures:');
    recentFailures.slice(0, 5).forEach((log) => {
      const email = emailMap.get(log.user_id || '') || 'Unknown';
      console.log(`- ${email}: ${log.failure_reason} at ${log.event_timestamp}`);
    });
  }

  // Recommendations
  console.log('\n' + '='.repeat(60));
  console.log('💡 RECOMMENDATIONS');
  console.log('='.repeat(60));

  if ((failureReasons.get('Invalid password') || 0) > 0) {
    console.log('\n⚠️  Invalid password errors detected:');
    console.log('   - Users may be forgetting passwords');
    console.log('   - Consider implementing password reset flow');
    console.log('   - Check if password requirements are clear during registration');
  }

  if (usersWithMultipleFailures.length > 0) {
    console.log('\n⚠️  Users with multiple failed attempts:');
    console.log('   - May indicate account lockout needed');
    console.log('   - Consider rate limiting login attempts');
    console.log('   - Could be brute force attacks');
  }

  if (recentFailures.length > 10) {
    console.log('\n⚠️  High volume of recent failures:');
    console.log('   - May indicate systematic attack');
    console.log('   - Consider IP-based blocking');
    console.log('   - Review security logs');
  }

  console.log('\n' + '='.repeat(60));
}

analyzeErrors().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
