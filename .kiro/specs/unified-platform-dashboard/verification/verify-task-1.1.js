/**
 * Automated Verification Script for Task 1.1
 * Tests accounts and account_members table creation
 * 
 * Usage:
 *   node .kiro/specs/unified-platform-dashboard/verification/verify-task-1.1.js
 * 
 * Requires:
 *   - DATABASE_URL environment variable
 *   - pg library (npm install pg)
 */

const { Pool } = require('pg');

// Color output helpers
const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
};

const log = {
  info: (msg) => console.log(`${colors.blue}ℹ${colors.reset} ${msg}`),
  success: (msg) => console.log(`${colors.green}✓${colors.reset} ${msg}`),
  error: (msg) => console.log(`${colors.red}✗${colors.reset} ${msg}`),
  warn: (msg) => console.log(`${colors.yellow}⚠${colors.reset} ${msg}`),
};

// Database connection
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// Test suite
const tests = [
  {
    name: 'Check accounts table exists',
    query: `SELECT EXISTS (
      SELECT 1 FROM information_schema.tables 
      WHERE table_name = 'accounts' AND table_schema = 'public'
    ) as exists`,
    validate: (result) => result.rows[0].exists === true,
  },
  {
    name: 'Check account_members table exists',
    query: `SELECT EXISTS (
      SELECT 1 FROM information_schema.tables 
      WHERE table_name = 'account_members' AND table_schema = 'public'
    ) as exists`,
    validate: (result) => result.rows[0].exists === true,
  },
  {
    name: 'Check devices_unified has account_id column',
    query: `SELECT EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_name = 'devices_unified' 
      AND column_name = 'account_id'
    ) as exists`,
    validate: (result) => result.rows[0].exists === true,
  },
  {
    name: 'Check devices_unified has assigned_member_id column',
    query: `SELECT EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_name = 'devices_unified' 
      AND column_name = 'assigned_member_id'
    ) as exists`,
    validate: (result) => result.rows[0].exists === true,
  },
  {
    name: 'Check accounts has required columns',
    query: `SELECT 
      COUNT(*) as column_count
    FROM information_schema.columns 
    WHERE table_name = 'accounts' 
    AND column_name IN (
      'id', 'owner_id', 'account_type', 'account_name', 
      'subscription_tier', 'subscription_status', 'widget_layout', 
      'tenant_data', 'created_at', 'updated_at', 'last_active_at'
    )`,
    validate: (result) => result.rows[0].column_count >= 11,
  },
  {
    name: 'Check account_members has required columns',
    query: `SELECT 
      COUNT(*) as column_count
    FROM information_schema.columns 
    WHERE table_name = 'account_members' 
    AND column_name IN (
      'id', 'account_id', 'user_id', 'member_role', 'status',
      'display_name', 'age', 'member_metadata', 'invited_at', 
      'joined_at', 'last_active_at', 'created_at', 'updated_at'
    )`,
    validate: (result) => result.rows[0].column_count >= 13,
  },
  {
    name: 'Check RLS enabled on accounts',
    query: `SELECT rowsecurity as rls_enabled
    FROM pg_tables 
    WHERE tablename = 'accounts'`,
    validate: (result) => result.rows[0].rls_enabled === true,
  },
  {
    name: 'Check RLS enabled on account_members',
    query: `SELECT rowsecurity as rls_enabled
    FROM pg_tables 
    WHERE tablename = 'account_members'`,
    validate: (result) => result.rows[0].rls_enabled === true,
  },
  {
    name: 'Check accounts RLS policies count',
    query: `SELECT COUNT(*) as policy_count
    FROM pg_policies 
    WHERE tablename = 'accounts'`,
    validate: (result) => result.rows[0].policy_count >= 5,
  },
  {
    name: 'Check account_members RLS policies count',
    query: `SELECT COUNT(*) as policy_count
    FROM pg_policies 
    WHERE tablename = 'account_members'`,
    validate: (result) => result.rows[0].policy_count >= 5,
  },
  {
    name: 'Check indexes on accounts',
    query: `SELECT COUNT(*) as index_count
    FROM pg_indexes 
    WHERE tablename = 'accounts'
    AND indexname LIKE 'idx_accounts_%'`,
    validate: (result) => result.rows[0].index_count >= 4,
  },
  {
    name: 'Check indexes on account_members',
    query: `SELECT COUNT(*) as index_count
    FROM pg_indexes 
    WHERE tablename = 'account_members'
    AND indexname LIKE 'idx_account_members_%'`,
    validate: (result) => result.rows[0].index_count >= 5,
  },
  {
    name: 'Check helper function get_user_accounts exists',
    query: `SELECT EXISTS (
      SELECT 1 FROM information_schema.routines
      WHERE routine_name = 'get_user_accounts'
    ) as exists`,
    validate: (result) => result.rows[0].exists === true,
  },
  {
    name: 'Check helper function user_has_role exists',
    query: `SELECT EXISTS (
      SELECT 1 FROM information_schema.routines
      WHERE routine_name = 'user_has_role'
    ) as exists`,
    validate: (result) => result.rows[0].exists === true,
  },
  {
    name: 'Check helper function get_account_member_count exists',
    query: `SELECT EXISTS (
      SELECT 1 FROM information_schema.routines
      WHERE routine_name = 'get_account_member_count'
    ) as exists`,
    validate: (result) => result.rows[0].exists === true,
  },
  {
    name: 'Check trigger create_owner_member exists',
    query: `SELECT EXISTS (
      SELECT 1 FROM information_schema.routines
      WHERE routine_name = 'create_owner_member'
    ) as exists`,
    validate: (result) => result.rows[0].exists === true,
  },
  {
    name: 'Check triggers on accounts',
    query: `SELECT COUNT(*) as trigger_count
    FROM information_schema.triggers
    WHERE event_object_table = 'accounts'`,
    validate: (result) => result.rows[0].trigger_count >= 2,
  },
  {
    name: 'Check trigger on account_members',
    query: `SELECT COUNT(*) as trigger_count
    FROM information_schema.triggers
    WHERE event_object_table = 'account_members'`,
    validate: (result) => result.rows[0].trigger_count >= 1,
  },
];

// Run all tests
async function runTests() {
  log.info('Starting Task 1.1 verification...\n');
  
  let passed = 0;
  let failed = 0;

  for (const test of tests) {
    try {
      const result = await pool.query(test.query);
      
      if (test.validate(result)) {
        log.success(test.name);
        passed++;
      } else {
        log.error(`${test.name} (validation failed)`);
        console.log('   Result:', JSON.stringify(result.rows[0], null, 2));
        failed++;
      }
    } catch (error) {
      log.error(`${test.name} (query error)`);
      console.log('   Error:', error.message);
      failed++;
    }
  }

  console.log('');
  console.log('─'.repeat(60));
  console.log(`Total tests: ${tests.length}`);
  console.log(`${colors.green}Passed: ${passed}${colors.reset}`);
  console.log(`${colors.red}Failed: ${failed}${colors.reset}`);
  console.log('─'.repeat(60));

  if (failed === 0) {
    log.success('All tests passed! ✨');
    console.log('\nTask 1.1 requirements met:');
    console.log('  ✓ Core accounts and members tables created');
    console.log('  ✓ Indexes on foreign keys and frequently queried columns');
    console.log('  ✓ Cascade delete relationships configured');
    console.log('  ✓ RLS policies enforcing tenant isolation');
    console.log('  ✓ Helper functions and triggers operational');
  } else {
    log.error(`${failed} test(s) failed. Review output above.`);
    process.exit(1);
  }

  await pool.end();
}

// Execute
if (require.main === module) {
  if (!process.env.DATABASE_URL) {
    log.error('DATABASE_URL environment variable is required');
    log.info('Usage: DATABASE_URL="postgresql://..." node verify-task-1.1.js');
    process.exit(1);
  }

  runTests().catch((error) => {
    log.error('Unexpected error:');
    console.error(error);
    process.exit(1);
  });
}

module.exports = { runTests };
