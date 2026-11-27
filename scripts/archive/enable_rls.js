// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}
const supabase = createClient(supabaseUrl, supabaseKey);

const tables = [
  // Tablas críticas de usuarios
  'profiles',
  'children',
  'users',
  'users_backup',
  'devices',
  'subscriptions',
  'notifications',
  'notification_preferences',
  'user_consents',
  'user_email_verifications',
  'user_preferences',
  // Gamificación familiar
  'family_challenges',
  'family_members',
  'family_messages',
  'family_state',
  'kid_habits',
  'medals_of_honor',
  'reward_requests',
  'weekend_quests',
  'xp_transactions',
  // Organizaciones
  'organizations',
  'organization_members',
  'organization_metrics',
  // Dispositivos y control parental
  'rules',
  'curfew_configs',
  'device_groups',
  'device_unlock_tokens',
  // Invitaciones y comunidad
  'invitations',
  'community_groups',
  'community_members',
  'community_messages',
  // Ubicaciones
  'locations',
  // Auditoría y compliance
  'deletion_requests',
  'relay_sessions',
  'usage_logs',
  'verification_codes',
  'report_history',
  // Blog y contenido
  'blog_posts',
  'blog_post_tags',
  'content_categories',
  'content_tags',
  // ESG
  'esg_reports',
  // Descargas y guías
  'guide_downloads',
  'pdf_guides',
  // Alertas
  'alerts',
  // Actividad y auditoría
  'activity_logs',
  'admin_audit_log',
  'audit_log',
  // Carbono
  'carbon_purchases',
  // DPA
  'dpa_providers',
  // Malware
  'malware_scan_logs',
];

async function enableRLS() {
  console.log('Habilitando RLS en todas las tablas críticas...\n');
  console.log(
    '⚠️  NOTA: El cliente REST de Supabase no permite ejecutar ALTER TABLE directamente.'
  );
  console.log('Por favor, ejecuta el SQL manualmente en Supabase Studio.\n');
  console.log('Archivo con el SQL: supabase/migrations/20260821000001_enable_rls_all_tables.sql\n');
  console.log('Instrucciones:');
  console.log('1. Abre Supabase Studio');
  console.log('2. Ve a SQL Editor');
  console.log('3. Copia el contenido del archivo');
  console.log('4. Pégalo y haz clic en Run\n');

  console.log('Tablas que necesitan RLS habilitado:');
  tables.forEach((table) => console.log(`  - ${table}`));
}

enableRLS();
