const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabaseUrl = process.env.VITE_SUPABASE_URL || 'https://mkshoaosrtjhsxvwskxe.supabase.co';
const supabaseKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseKey) {
  console.error('Error: VITE_SUPABASE_PUBLISHABLE_KEY not found in environment');
  console.error('Please create a .env file with your Supabase credentials');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function testAuthTrigger() {
  const testEmail = `test${Date.now()}@gmail.com`;
  const testPassword = 'TestPass123!';

  console.log('=== Testing Supabase Auth Trigger ===');
  console.log(`Test email: ${testEmail}`);
  console.log('');

  try {
    // Step 1: Sign up a new user
    console.log('Step 1: Signing up new user...');
    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
      email: testEmail,
      password: testPassword,
      options: {
        data: {
          full_name: 'Test User',
          user_type: 'family',
        },
        emailRedirectTo: undefined,
      },
    });

    if (signUpError) {
      console.error('Sign up failed:', signUpError.message);
      return;
    }

    console.log('✓ Sign up successful');
    console.log('  User ID:', signUpData.user?.id);
    console.log('  Email:', signUpData.user?.email);
    console.log('  Session:', signUpData.session ? 'Yes' : 'No (email confirmation required)');
    console.log('');

    // Step 2: Check if profile was created in public.profiles
    console.log('Step 2: Checking if profile was created in public.profiles...');
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', signUpData.user?.id)
      .single();

    if (profileError) {
      console.error('Failed to fetch profile:', profileError.message);
      console.log('  This might mean the trigger did NOT fire correctly');
    } else if (profile) {
      console.log('✓ Profile found in public.profiles');
      console.log('  Profile ID:', profile.id);
      console.log('  Email:', profile.email);
      console.log('  Display Name:', profile.display_name);
      console.log('  User Type:', profile.user_type);
      console.log('');
      console.log('✓✓✓ AUTH TRIGGER IS WORKING CORRECTLY ✓✓✓');
    } else {
      console.log('✗ Profile not found in public.profiles');
      console.log('  The trigger may not be working');
    }

    // Step 3: Clean up - delete the test user
    console.log('');
    console.log('Step 3: Cleaning up test user...');
    const { error: deleteError } = await supabase.auth.admin.deleteUser(signUpData.user?.id);
    
    if (deleteError) {
      console.warn('Could not delete test user (may need service role key):', deleteError.message);
    } else {
      console.log('✓ Test user deleted');
    }

  } catch (error) {
    console.error('Unexpected error:', error);
  }
}

testAuthTrigger();
