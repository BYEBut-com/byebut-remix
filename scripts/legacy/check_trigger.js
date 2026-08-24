import pg from 'pg';
import dotenv from 'dotenv';
dotenv.config();

const projectRef = process.env.SUPABASE_PROJECT_REF;
const dbPassword = process.env.SUPABASE_DB_PASSWORD;
const hostStr = process.env.SUPABASE_DB_HOST || 'aws-0-sa-east-1.pooler.supabase.com:5432';

if (!projectRef || !dbPassword) {
  console.error('Missing required environment variables: SUPABASE_PROJECT_REF, SUPABASE_DB_PASSWORD');
  process.exit(1);
}

async function checkTrigger() {
  const connStr = `postgres://postgres.${projectRef}:${encodeURIComponent(dbPassword)}@${hostStr}/postgres`;
  const client = new pg.Client({
    connectionString: connStr,
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    console.log('Connected to database');

    // Check trigger function definition
    const funcDef = await client.query(`
      SELECT pg_get_functiondef(oid) as definition
      FROM pg_proc
      WHERE proname = 'handle_new_user'
    `);
    
    console.log('\n=== handle_new_user function definition ===');
    if (funcDef.rows.length === 0) {
      console.log('Function does not exist');
    } else {
      console.log(funcDef.rows[0].definition);
    }

  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await client.end();
  }
}

checkTrigger();
