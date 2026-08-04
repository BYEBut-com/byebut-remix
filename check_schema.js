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

async function checkSchema() {
  const connStr = `postgres://postgres.${projectRef}:${encodeURIComponent(dbPassword)}@${hostStr}/postgres`;
  const client = new pg.Client({
    connectionString: connStr,
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    console.log('Connected to database');

    // Check if public.users exists
    const usersTable = await client.query(`
      SELECT column_name, data_type, is_nullable, column_default 
      FROM information_schema.columns 
      WHERE table_name = 'users' AND table_schema = 'public' 
      ORDER BY ordinal_position
    `);
    
    console.log('\n=== public.users table ===');
    if (usersTable.rows.length === 0) {
      console.log('Table does not exist');
    } else {
      console.log(JSON.stringify(usersTable.rows, null, 2));
    }

    // Check if public.profiles exists
    const profilesTable = await client.query(`
      SELECT column_name, data_type, is_nullable, column_default 
      FROM information_schema.columns 
      WHERE table_name = 'profiles' AND table_schema = 'public' 
      ORDER BY ordinal_position
    `);
    
    console.log('\n=== public.profiles table ===');
    if (profilesTable.rows.length === 0) {
      console.log('Table does not exist');
    } else {
      console.log(JSON.stringify(profilesTable.rows, null, 2));
    }

    // Check trigger
    const triggerCheck = await client.query(`
      SELECT trigger_name, event_manipulation, event_object_table 
      FROM information_schema.triggers 
      WHERE trigger_name = 'on_auth_user_created'
    `);
    
    console.log('\n=== Trigger on_auth_user_created ===');
    console.log(JSON.stringify(triggerCheck.rows, null, 2));

  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await client.end();
  }
}

checkSchema();
