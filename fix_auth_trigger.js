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

async function fixAuthTrigger() {
  const connStr = `postgres://postgres.${projectRef}:${encodeURIComponent(dbPassword)}@${hostStr}/postgres`;
  const client = new pg.Client({
    connectionString: connStr,
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    console.log('Connected to database');

    // Drop existing trigger
    console.log('\nDropping existing trigger...');
    await client.query('DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users');
    console.log('✅ Trigger dropped');

    // Create the function that inserts into public.profiles
    console.log('\nCreating handle_new_user function...');
    const createFunction = `
      CREATE OR REPLACE FUNCTION public.handle_new_user()
      RETURNS TRIGGER
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = public
      AS $$
      DECLARE
        _display_name TEXT;
        _user_type    TEXT;
      BEGIN
        _display_name := COALESCE(
          NEW.raw_user_meta_data->>'full_name',
          NEW.raw_user_meta_data->>'display_name',
          NEW.raw_user_meta_data->>'displayName',
          split_part(NEW.email, '@', 1)
        );
        _user_type := COALESCE(
          NEW.raw_user_meta_data->>'user_type',
          NEW.raw_user_meta_data->>'userType',
          'family'
        );

        INSERT INTO public.profiles (id, email, display_name, user_type, created_at)
        VALUES (NEW.id, NEW.email, _display_name, _user_type, NOW())
        ON CONFLICT (id) DO UPDATE SET
          email = EXCLUDED.email,
          display_name = COALESCE(EXCLUDED.display_name, profiles.display_name),
          user_type = COALESCE(EXCLUDED.user_type, profiles.user_type);

        RETURN NEW;
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'handle_new_user failed for %: % - %', NEW.id, SQLSTATE, SQLERRM;
        RETURN NEW;
      END;
      $$;
    `;
    await client.query(createFunction);
    console.log('✅ Function created');

    // Create the trigger
    console.log('\nCreating trigger...');
    const createTrigger = `
      CREATE TRIGGER on_auth_user_created
        AFTER INSERT ON auth.users
        FOR EACH ROW
        EXECUTE FUNCTION public.handle_new_user();
    `;
    await client.query(createTrigger);
    console.log('✅ Trigger created');

    // Grant permissions
    console.log('\nGranting permissions...');
    await client.query('GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role');
    await client.query('GRANT INSERT ON public.profiles TO service_role');
    console.log('✅ Permissions granted');

    console.log('\n🎉 Auth trigger fixed successfully!');

  } catch (error) {
    console.error('Error:', error.message);
    throw error;
  } finally {
    await client.end();
  }
}

fixAuthTrigger();
