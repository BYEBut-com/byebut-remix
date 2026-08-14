'use strict';
require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

const tables = [
  'organization_members','organization_metrics','esg_reports','organizations',
  'devices','device_groups','rules','locations','invitations','audit_log',
  'device_unlock_tokens','deletion_requests','user_consents','relay_sessions',
  'curfew_configs','subscriptions','xp_transactions','profiles','users_backup',
  'user_email_verifications'
];

(async () => {
  const client = await pool.connect();
  for (const t of tables) {
    const r = await client.query(
      "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position",
      [t]
    ).catch(() => ({ rows: [] }));
    if (r.rows.length) {
      console.log(t + ': ' + r.rows.map(x => x.column_name).join(', '));
    } else {
      console.log(t + ': TABLE NOT FOUND');
    }
  }
  client.release();
  await pool.end();
})();
