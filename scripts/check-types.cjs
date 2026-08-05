'use strict';
require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

// Check the data types of key FK/ID columns across all tables in the migration
const queries = [
  `SELECT table_name, column_name, data_type, udt_name
   FROM information_schema.columns
   WHERE table_schema = 'public'
     AND (
       (table_name = 'organization_members' AND column_name IN ('org_id','user_id','role')) OR
       (table_name = 'organizations'        AND column_name IN ('id','owner_user_id'))      OR
       (table_name = 'devices'              AND column_name IN ('id','owner_id','organization_id')) OR
       (table_name = 'device_groups'        AND column_name IN ('id','parent_id','organization_id')) OR
       (table_name = 'device_unlock_tokens' AND column_name IN ('id','device_id'))          OR
       (table_name = 'rules'                AND column_name IN ('id','owner_id','organization_id')) OR
       (table_name = 'locations'            AND column_name IN ('id','organization_id'))     OR
       (table_name = 'invitations'          AND column_name IN ('id','organization_id','email')) OR
       (table_name = 'audit_log'            AND column_name IN ('id','user_id'))             OR
       (table_name = 'profiles'             AND column_name IN ('id'))                       OR
       (table_name = 'xp_transactions'      AND column_name IN ('id','user_id'))             OR
       (table_name = 'user_consents'        AND column_name IN ('id','user_id'))             OR
       (table_name = 'deletion_requests'    AND column_name IN ('id','user_id'))             OR
       (table_name = 'relay_sessions'       AND column_name IN ('id','owner_user_id'))       OR
       (table_name = 'curfew_configs'       AND column_name IN ('id','user_id'))             OR
       (table_name = 'subscriptions'        AND column_name IN ('id','user_id'))             OR
       (table_name = 'users_backup'         AND column_name IN ('id'))                       OR
       (table_name = 'organization_metrics' AND column_name IN ('id','org_id'))              OR
       (table_name = 'esg_reports'          AND column_name IN ('id','org_id'))              OR
       (table_name = 'user_email_verifications' AND column_name IN ('id','user_id'))
     )
   ORDER BY table_name, column_name`,
];

(async () => {
  const client = await pool.connect();
  for (const q of queries) {
    const r = await client.query(q);
    r.rows.forEach(row =>
      console.log(`${row.table_name}.${row.column_name} → ${row.data_type} (${row.udt_name})`)
    );
  }
  client.release();
  await pool.end();
})();
