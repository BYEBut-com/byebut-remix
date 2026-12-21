/**
 * seed-demo-accounts.ts — usuarios demo por vertical para la pasada visual.
 *
 * El gate de /dashboard/* usa user_metadata.user_type (un usuario = un tipo).
 * Para poder demoar cada vertical con datos reales hace falta un usuario por
 * tipo, miembro de las cuentas/org ya sembradas por seed-demo-verticals.
 *
 * Crea (idempotente, password fijo de demo):
 *   demo-school@byebut.test      user_type=school      → /dashboard/school
 *   demo-enterprise@byebut.test  user_type=enterprise  → /dashboard/enterprise + verticales org Tier-B
 *   demo-gov@byebut.test         user_type=government  → /dashboard/government + Tier-B
 *   demo-health@byebut.test      user_type=healthcare  → /dashboard/healthcare + Tier-B
 *
 * Todos quedan miembros (admin) del "Liceo Demo ByeBut" y de la org "ByeBut Demo"
 * para que las páginas traigan los datos sembrados.
 *
 * Uso:  npm run seed:demo-accounts   (requiere SUPABASE_URL + SERVICE_ROLE_KEY)
 */

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY no configuradas');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const PASSWORD = 'ByeButDemo2026!';

const DEMO_USERS = [
  {
    email: 'demo-school@byebut.test',
    userType: 'school',
    displayName: 'Directora Demo',
  },
  {
    email: 'demo-enterprise@byebut.test',
    userType: 'enterprise',
    displayName: 'CEO Demo',
  },
  {
    email: 'demo-gov@byebut.test',
    userType: 'government',
    displayName: 'Ministro Demo',
  },
  {
    email: 'demo-health@byebut.test',
    userType: 'healthcare',
    displayName: 'Director Demo Salud',
  },
] as const;

async function findUserByEmail(email: string) {
  const { data } = await supabase.auth.admin.listUsers({ perPage: 1000 });
  return data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
}

async function ensureUser(email: string, userType: string, displayName: string) {
  const existing = await findUserByEmail(email);
  const desiredMeta = {
    displayName,
    user_type: userType,
    role: 'user',
    // Sin esto el gate de /dashboard/* rebota a /onboarding/{tipo}
    onboarding_completed: true,
  };
  if (existing) {
    const meta = (existing.user_metadata ?? {}) as Record<string, unknown>;
    const needsUpdate = meta.user_type !== userType || meta.onboarding_completed !== true;
    if (needsUpdate) {
      await supabase.auth.admin.updateUserById(existing.id, {
        user_metadata: { ...meta, ...desiredMeta },
      });
      console.log(`  ↻ ${email}: user_type → ${userType} (+onboarding_completed)`);
    } else {
      console.log(`  = ${email}: ya existe`);
    }
    return existing.id;
  }
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: desiredMeta,
  });
  if (error) throw error;
  const id = data.user.id;
  console.log(`  + ${email} creado (${id})`);
  return id;
}

async function main() {
  console.log('Cuentas demo por vertical\n');

  // Localizar las cuentas/org sembradas
  const { data: schoolAccount } = await supabase
    .from('accounts')
    .select('id')
    .eq('account_type', 'school')
    .eq('account_name', 'Liceo Demo ByeBut')
    .limit(1)
    .maybeSingle();

  const { data: org } = await supabase
    .from('organizations')
    .select('id')
    .eq('slug', 'byebut-demo-uy')
    .maybeSingle();

  if (!schoolAccount)
    console.warn('  ! No se encontró "Liceo Demo ByeBut" — corré seed:demo-verticals primero');
  if (!org)
    console.warn('  ! No se encontró org "byebut-demo-uy" — corré seed:demo-verticals primero');

  for (const u of DEMO_USERS) {
    const userId = await ensureUser(u.email, u.userType, u.displayName);

    if (schoolAccount) {
      const { data: mem } = await supabase
        .from('account_members')
        .select('id')
        .eq('account_id', schoolAccount.id)
        .eq('user_id', userId)
        .maybeSingle();
      if (!mem) {
        const { error } = await supabase.from('account_members').insert({
          account_id: schoolAccount.id,
          user_id: userId,
          member_role: 'admin',
          status: 'active',
        });
        if (error) console.warn(`  ! account_members school: ${error.message}`);
        else console.log(`    + member admin en Liceo Demo`);
      }
    }

    if (org) {
      const { data: om } = await supabase
        .from('organization_members')
        .select('user_id')
        .eq('org_id', org.id)
        .eq('user_id', userId)
        .maybeSingle();
      if (!om) {
        const { error } = await supabase.from('organization_members').insert({
          org_id: org.id,
          user_id: userId,
          role: 'admin',
          invited_at: new Date().toISOString(),
          accepted_at: new Date().toISOString(),
        });
        if (error) console.warn(`  ! organization_members: ${error.message}`);
        else console.log(`    + member admin en ByeBut Demo`);
      }
    }
  }

  console.log('\nListo. Password para todos: ' + PASSWORD);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
