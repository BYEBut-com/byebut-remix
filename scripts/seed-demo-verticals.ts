// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * Seed de datos demo para verticales — el "primer pantallazo" de cada
 * dashboard nunca debe verse vacío en una demo comercial.
 *
 * Uso:
 *   npm run seed:demo-verticals -- --email demo@byebut.test
 *   node --import tsx scripts/seed-demo-verticals.ts --email demo@byebut.test [--force]
 *
 * Siembra (todo idempotente — re-correr no duplica):
 *   1. Org demo "ByeBut Demo" (organizations + member owner)
 *   2. Escuela demo (accounts account_type='school' + teachers + classrooms
 *      + class_sessions 7d + classroom_devices + devices_unified)
 *   3. Departamentos + empleados enterprise en la org demo
 *   4. vertical_hub_items para los 22 verticales hub/Tier-B
 *   5. agro_fields + agro_sensor_readings (serie 24h, source='device')
 *   6. shipments + custody_events con cadena hasheada REAL (custodyChain.ts)
 *
 * Mismo guard de entorno que seed-demo-parent: nunca contra producción.
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import {
  buildChainEvent,
  checkEventTransition,
  type ChainEvent,
  type CustodyEventInput,
  type ShipmentStatus,
} from '../server/services/custodyChain.js';

dotenv.config({ path: '.env' });
dotenv.config({ path: '.env.local', override: true });

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY no configuradas');
  process.exit(1);
}

const looksLocal = /^(https?:\/\/)?(localhost|127\.0\.0\.1|\[?::1\]?)([:/]|$)/.test(supabaseUrl);
const allowRemoteSeed = process.env.ALLOW_REMOTE_SEED === 'true';
if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PROD_SEED !== 'true') {
  console.error('Abortado: NODE_ENV=production.');
  process.exit(1);
}
if (!looksLocal && !allowRemoteSeed) {
  console.error(
    `Abortado: SUPABASE_URL="${supabaseUrl}" no parece local/dev. ` +
      'Para proyecto dev remoto: ALLOW_REMOTE_SEED=true.'
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { persistSession: false },
});

// ─── Args ────────────────────────────────────────────────────────────────────

function argValue(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const EMAIL = argValue('--email') ?? 'dev-parent-seed@byebut.test';
const FORCE = process.argv.includes('--force');

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function findUserByEmail(email: string) {
  let page = 1;
  for (;;) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const users = data.users as { id: string; email?: string | null }[];
    const hit = users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (hit) return hit as never;
    if (data.users.length < 200) return null;
    page += 1;
  }
}

async function ensureOrg(userId: string): Promise<string> {
  const slug = 'byebut-demo-uy';
  const { data: existing } = await supabase
    .from('organizations')
    .select('id')
    .eq('slug', slug)
    .maybeSingle();
  if (existing?.id) return existing.id;

  const { data: org, error } = await supabase
    .from('organizations')
    .insert({
      name: 'ByeBut Demo',
      slug,
      owner_id: userId,
      owner_user_id: userId,
      organization_type: 'demo',
      country: 'UY',
      settings: { demo_seed: true, seeded_at: new Date().toISOString() },
    })
    .select('id')
    .single();
  if (error) throw error;

  await supabase.from('organization_members').insert({
    org_id: org.id,
    user_id: userId,
    role: 'owner',
    invited_at: new Date().toISOString(),
    accepted_at: new Date().toISOString(),
  });
  return org.id;
}

// ─── 1. Escuela demo ─────────────────────────────────────────────────────────

async function seedSchool(userId: string) {
  const SCHOOL_NAME = 'Liceo Demo ByeBut';
  let { data: account } = await supabase
    .from('accounts')
    .select('id')
    .eq('account_type', 'school')
    .eq('account_name', SCHOOL_NAME)
    .eq('owner_id', userId)
    .maybeSingle();

  if (!account) {
    const { data: created, error } = await supabase
      .from('accounts')
      .insert({
        account_type: 'school',
        account_name: SCHOOL_NAME,
        owner_id: userId,
        subscription_tier: 'premium',
        tenant_data: {
          country: 'UY',
          student_count: 420,
          plan: 'demo',
          contact_email: 'demo@byebut.test',
        },
      })
      .select('id')
      .single();
    if (error) throw error;
    account = created;
  }
  const instId = account!.id;

  // member row para que /institutions/mine lo liste aunque owner falte
  const { data: mem } = await supabase
    .from('account_members')
    .select('id')
    .eq('account_id', instId)
    .eq('user_id', userId)
    .maybeSingle();
  if (!mem) {
    await supabase.from('account_members').insert({
      account_id: instId,
      user_id: userId,
      member_role: 'admin',
      status: 'active',
    });
  }

  // Teachers (user_id es uuid libre — no FK en el schema)
  const teachers = [
    { name: 'Prof. Laura Méndez', role: 'teacher' },
    { name: 'Prof. Diego Ferreiro', role: 'teacher' },
    { name: 'Prof. Carolina Sosa', role: 'teacher' },
  ];
  const teacherIds: string[] = [];
  for (const [i, t] of teachers.entries()) {
    const uid = i === 0 ? userId : crypto.randomUUID();
    const { data: existing } = await supabase
      .from('school_teachers')
      .select('id')
      .eq('institution_id', instId)
      .eq('name', t.name)
      .maybeSingle();
    if (existing?.id) {
      teacherIds.push(existing.id);
      continue;
    }
    const { data: row, error } = await supabase
      .from('school_teachers')
      .insert({
        institution_id: instId,
        user_id: uid,
        name: t.name,
        role: t.role,
        status: 'active',
      })
      .select('id')
      .single();
    if (error) throw error;
    teacherIds.push(row!.id);
  }

  // Classrooms
  const classrooms = [
    { name: '1er Año A', grade: '1ro', subject: 'Matemática', teacher: 0 },
    { name: '2do Año B', grade: '2do', subject: 'Historia', teacher: 1 },
    { name: '3er Año A', grade: '3ro', subject: 'Biología', teacher: 2 },
    { name: '4to Año C', grade: '4to', subject: 'Inglés', teacher: 0 },
    { name: 'Laboratorio', grade: null, subject: 'Ciencias', teacher: 2 },
  ];
  const classroomIds: {
    id: string;
    teacherId: string | null;
    teacherName: string;
    name: string;
  }[] = [];
  for (const c of classrooms) {
    const { data: existing } = await supabase
      .from('school_classrooms')
      .select('id, teacher_id')
      .eq('institution_id', instId)
      .eq('name', c.name)
      .maybeSingle();
    if (existing?.id) {
      classroomIds.push({
        id: existing.id,
        teacherId: existing.teacher_id,
        teacherName: teachers[c.teacher].name,
        name: c.name,
      });
      continue;
    }
    const { data: row, error } = await supabase
      .from('school_classrooms')
      .insert({
        institution_id: instId,
        teacher_id: teacherIds[c.teacher] ?? null,
        name: c.name,
        grade: c.grade,
        subject: c.subject,
      })
      .select('id, teacher_id')
      .single();
    if (error) throw error;
    classroomIds.push({
      id: row!.id,
      teacherId: row!.teacher_id,
      teacherName: teachers[c.teacher].name,
      name: c.name,
    });
  }

  // Devices del aula (classroom_devices) + devices_unified.account_id
  for (const [ci, c] of classroomIds.entries()) {
    for (let d = 0; d < 4; d++) {
      const deviceKey = `demo-${instId.slice(0, 8)}-${ci}-${d}`;
      const { data: existingDev } = await supabase
        .from('devices_unified')
        .select('device_id')
        .eq('device_id', deviceKey)
        .maybeSingle();
      if (!existingDev) {
        await supabase.from('devices_unified').insert({
          device_id: deviceKey,
          user_id: userId,
          owner_id: userId,
          device_name: `Tablet Aula ${d + 1}`,
          device_type: 'tablet',
          account_id: instId,
          status: d < 3 ? 'online' : 'offline',
          last_heartbeat: new Date(Date.now() - d * 7 * 60000).toISOString(),
          last_seen: new Date(Date.now() - d * 7 * 60000).toISOString(),
        });
      }
      const { data: existingCd } = await supabase
        .from('classroom_devices')
        .select('id')
        .eq('classroom_id', c.id)
        .eq('device_id', deviceKey)
        .maybeSingle();
      if (!existingCd) {
        await supabase.from('classroom_devices').insert({
          classroom_id: c.id,
          device_id: deviceKey,
          student_name: `Estudiante ${String.fromCharCode(65 + d)}`,
          status: d < 3 ? 'online' : 'offline',
          last_seen_at: new Date(Date.now() - d * 7 * 60000).toISOString(),
        });
      }
    }
  }

  // Class sessions últimos 7 días (2-3 por aula) + 1 activa ahora
  for (const c of classroomIds) {
    const teacherName = c.teacherName;
    for (let s = 0; s < 3; s++) {
      const started = new Date(Date.now() - (s * 2 + 1) * 24 * 3600 * 1000 - 9 * 3600 * 1000);
      const ended = new Date(started.getTime() + 45 * 60000);
      const { data: existing } = await supabase
        .from('class_sessions')
        .select('id')
        .eq('classroom_id', c.id)
        .eq('started_at', started.toISOString())
        .maybeSingle();
      if (!existing) {
        await supabase.from('class_sessions').insert({
          classroom_id: c.id,
          teacher_id: c.teacherId,
          teacher_name: teacherName,
          is_active: false,
          started_at: started.toISOString(),
          ended_at: ended.toISOString(),
        });
      }
    }
    // una sesión activa ahora en el primer aula
    if (classroomIds[0]?.id === c.id) {
      const { data: active } = await supabase
        .from('class_sessions')
        .select('id')
        .eq('classroom_id', c.id)
        .eq('is_active', true)
        .maybeSingle();
      if (!active) {
        await supabase.from('class_sessions').insert({
          classroom_id: c.id,
          teacher_id: c.teacherId,
          teacher_name: teacherName,
          is_active: true,
          started_at: new Date(Date.now() - 20 * 60000).toISOString(),
          ended_at: null,
        });
      }
    }
  }

  console.log(
    `  ✓ Escuela "${SCHOOL_NAME}" (${classroomIds.length} aulas, ${teacherIds.length} docentes)`
  );
  return instId;
}

// ─── 2. Enterprise: departamentos + empleados ────────────────────────────────

async function seedEnterprise(orgId: string, userId: string) {
  const departments = [
    { name: 'Operaciones', description: 'Logística, depósitos y distribución' },
    { name: 'Tecnología', description: 'Plataforma, datos y soporte' },
    { name: 'Comercial', description: 'Ventas, marketing y cuentas clave' },
    { name: 'Administración', description: 'Finanzas, legal y personas' },
  ];
  const deptIds: string[] = [];
  for (const d of departments) {
    const { data: existing } = await supabase
      .from('organization_departments')
      .select('id')
      .eq('org_id', orgId)
      .eq('name', d.name)
      .maybeSingle();
    if (existing?.id) {
      deptIds.push(existing.id);
      continue;
    }
    const { data: row, error } = await supabase
      .from('organization_departments')
      .insert({ org_id: orgId, name: d.name, description: d.description })
      .select('id')
      .single();
    if (error) throw error;
    deptIds.push(row!.id);
  }

  const names = [
    ['María González', 'Directora de Operaciones', 0],
    ['Javier Pereira', 'Jefe de Depósito', 0],
    ['Lucía Ramírez', 'Coordinadora de Flota', 0],
    ['Andrés Silva', 'CTO', 1],
    ['Carolina Vega', 'Data Engineer', 1],
    ['Pedro Molina', 'Soporte N1', 1],
    ['Sofía Herrera', 'KAM Retail', 2],
    ['Diego Castillo', 'Marketing Digital', 2],
    ['Elena Torres', 'Controller', 3],
    ['Martín Ríos', 'Legal & Compliance', 3],
    ['Valentina Paz', 'RRHH', 3],
    ['Gonzalo Medina', userId ? 'Admin Demo' : 'Admin Demo', 3],
  ] as const;

  let inserted = 0;
  for (const [full_name, job_title, di] of names) {
    const email = `${full_name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '.')}@byebut.demo`;
    const { data: existing } = await supabase
      .from('organization_employees')
      .select('id')
      .eq('org_id', orgId)
      .eq('email', email)
      .maybeSingle();
    if (existing) continue;
    const { error } = await supabase.from('organization_employees').insert({
      org_id: orgId,
      department_id: deptIds[di],
      user_id: full_name === 'Gonzalo Medina' ? userId : null,
      full_name,
      email,
      job_title,
      status: 'active',
      hired_at: '2025-03-01',
    });
    if (!error) inserted++;
  }
  console.log(`  ✓ Empresa demo: ${deptIds.length} departamentos, ${inserted} empleados nuevos`);
}

// ─── 3. vertical_hub_items (22 verticales) ───────────────────────────────────

const HUB_SEED: Record<
  string,
  { category: string; title: string; value?: number; description?: string }[]
> = {
  retail: [
    {
      category: 'sucursal',
      title: 'Sucursal Pocitos',
      value: 420000,
      description: 'Flagship Montevideo',
    },
    { category: 'sucursal', title: 'Sucursal Carrasco', value: 310000 },
    { category: 'producto', title: 'Promo Verano —(textil)', value: 85000 },
  ],
  government: [
    { category: 'programa', title: 'Plan Digital Ciudadano 2026', value: 1 },
    { category: 'transparencia', title: 'Reporte Q3 — Servicios online', value: 1 },
    { category: 'infraestructura', title: 'Kiosco de autogestión PLAZA', value: 1 },
  ],
  healthcare: [
    { category: 'unidad', title: 'Consultorio 204 — Clínica Central', value: 1 },
    { category: 'equipo', title: 'Monitor signs paciente — Terapia', value: 1 },
    { category: 'protocolo', title: 'Protocolo derivación guardia', value: 1 },
  ],
  hospitality: [
    { category: 'hotel', title: 'Hotel Columbia — 120 hab', value: 1 },
    { category: 'servicio', title: 'Spa & bienestar — turnos', value: 1 },
  ],
  legal: [
    { category: 'caso', title: 'Contrato distribución AR — revisión', value: 1 },
    { category: 'caso', title: 'Cumplimiento DGI — Q4', value: 1 },
  ],
  manufacturing: [
    { category: 'linea', title: 'Línea envasado 2 — turno mañana', value: 1 },
    { category: 'equipo', title: 'Envasadora BOSCH-500', value: 1 },
  ],
  real_estate: [
    { category: 'propiedad', title: 'Local Puerto Market — 180m²', value: 1 },
    { category: 'propiedad', title: 'Oficina World Trade Center', value: 1 },
  ],
  fintech: [
    { category: 'producto', title: 'Cuenta PyME — onboarding batch', value: 1 },
    { category: 'producto', title: 'Créditocapital de trabajo', value: 1 },
  ],
  energy: [
    { category: 'activo', title: 'Medidor inteligente — planta 1', value: 1 },
    { category: 'activo', title: 'Parque solar — medición', value: 1 },
  ],
  logistics: [
    { category: 'ruta', title: 'Ruta Montevideo–Buenos Aires', value: 5000 },
    { category: 'almacen', title: 'Depósito Juanicó — andén 4', value: 1 },
  ],
  sales: [
    { category: 'cuenta', title: 'Cadena Tía — contrato anual', value: 120000 },
    { category: 'lead', title: 'Distribuidora Litoral — calificado', value: 1 },
  ],
  service: [
    { category: 'ticket', title: 'Ticket #4521 — SLA 24h', value: 1 },
    { category: 'contrato', title: 'Mantenimiento flota Q1', value: 1 },
  ],
  marketing: [
    { category: 'campana', title: 'Campaña back-to-school', value: 1 },
    { category: 'canal', title: 'Meta Ads — retargeting', value: 1 },
  ],
  ads: [
    { category: 'pauta', title: 'Pantalla terminal Tres Cruces', value: 1 },
    { category: 'pauta', title: 'DOOH Carrasco — 2 caras', value: 1 },
  ],
  content: [
    { category: 'pieza', title: 'Video institucional 2026', value: 1 },
    { category: 'pieza', title: 'Blog — guía ESG PyMEs', value: 1 },
  ],
  data: [
    { category: 'dataset', title: 'Ventas 2025 — consolidado', value: 1 },
    { category: 'pipeline', title: 'Ingesta POS → warehouse', value: 1 },
  ],
  api: [
    { category: 'endpoint', title: 'GET /v1/orders — v2 estable', value: 1 },
    { category: 'key', title: 'API key producción — rotada', value: 1 },
  ],
  office: [
    { category: 'equipo', title: 'Notebook dev — asignada', value: 1 },
    { category: 'servicio', title: 'Licencias ofimática — 25 seats', value: 1 },
  ],
  nonprofit: [
    { category: 'proyecto', title: 'Comedor Los Pinos — 300 beneficiarios', value: 1 },
    { category: 'donante', title: 'Donación empresa — matching', value: 1 },
  ],
  revenue: [
    { category: 'linea', title: 'Suscripciones — MRR', value: 185000 },
    { category: 'linea', title: 'Marketplace — comisión', value: 42000 },
  ],
  pricing_intelligence: [
    { category: 'competidor', title: 'Competidor X — plan pro', value: 1 },
    { category: 'competidor', title: 'Competidor Y — enterprise', value: 1 },
  ],
  sports: [
    { category: 'equipo', title: 'Club Atlético Demo — plantilla', value: 1 },
    { category: 'evento', title: 'Torneo clasificatorio — sede', value: 1 },
  ],
};

async function seedHubItems(orgId: string, userId: string) {
  let total = 0;
  for (const [vertical, items] of Object.entries(HUB_SEED)) {
    for (const it of items) {
      const { data: existing } = await supabase
        .from('vertical_hub_items')
        .select('id')
        .eq('org_id', orgId)
        .eq('vertical', vertical)
        .eq('title', it.title)
        .maybeSingle();
      if (existing) continue;
      const { error } = await supabase.from('vertical_hub_items').insert({
        org_id: orgId,
        vertical,
        title: it.title,
        category: it.category,
        status: 'active',
        value: it.value ?? null,
        description: it.description ?? null,
        created_by: userId,
      });
      if (!error) total++;
    }
  }
  console.log(`  ✓ Hub items: ${total} nuevos en ${Object.keys(HUB_SEED).length} verticales`);
}

// ─── 4. Agro: fields + readings ──────────────────────────────────────────────

async function seedAgro(orgId: string) {
  const fields = [
    {
      name: 'Campo Ituzaingó — Soja 2025/26',
      crop_type: 'soja',
      variety: 'DM 53i54',
      hectares: 85,
      lat: -34.72,
      lng: -56.48,
      season: '2025/26',
      yield_estimate: 3200,
    },
    {
      name: 'Campo Cerro — Trigo',
      crop_type: 'trigo',
      variety: 'Baguette',
      hectares: 42,
      lat: -34.65,
      lng: -56.55,
      season: '2025',
      yield_estimate: 4800,
    },
    {
      name: 'Potrero Norte — Pastoreo',
      crop_type: 'pastura',
      hectares: 120,
      lat: -34.8,
      lng: -56.4,
      season: 'perenne',
      yield_estimate: null,
    },
  ];
  const fieldIds: string[] = [];
  for (const f of fields) {
    const { data: existing } = await supabase
      .from('agro_fields')
      .select('id')
      .eq('org_id', orgId)
      .eq('name', f.name)
      .maybeSingle();
    if (existing?.id) {
      fieldIds.push(existing.id);
      continue;
    }
    const { data: row, error } = await supabase
      .from('agro_fields')
      .insert({ org_id: orgId, ...f, status: 'active', planted_at: '2025-10-01', data: {} })
      .select('id')
      .single();
    if (error) throw error;
    fieldIds.push(row!.id);
  }

  // Readings: últimos 2 días, cada 3h, 5 métricas por campo (~80 filas)
  const metrics: [string, string, number, number][] = [
    // [metric, unit, min, max]
    ['soil_moisture', '%', 18, 42],
    ['air_temperature', '°C', 8, 32],
    ['humidity', '%', 45, 95],
    ['rainfall', 'mm', 0, 12],
    ['soil_temperature', '°C', 10, 28],
  ];
  const readings: Record<string, unknown>[] = [];
  const now = Date.now();
  for (const fid of fieldIds) {
    for (let h = 0; h < 16; h++) {
      const t = new Date(now - h * 3 * 3600 * 1000);
      for (const [metric, unit, min, max] of metrics) {
        // variación determinista pseudo-realista por hora
        const wave = Math.sin(h / 3 + fid.charCodeAt(0)) * (max - min) * 0.3;
        const value =
          Math.round(
            (min + (max - min) * 0.5 + wave + (metric === 'rainfall' ? (h % 8 === 0 ? 4 : 0) : 0)) *
              10
          ) / 10;
        readings.push({
          org_id: orgId,
          field_id: fid,
          device_id: 'demo-agro-sensor-01',
          metric,
          value,
          unit,
          recorded_at: t.toISOString(),
          source: 'device',
        });
      }
    }
  }
  // dedupe por (field,metric,recorded_at) — insert solo los que no existen
  let inserted = 0;
  for (const r of readings) {
    const { data: existing } = await supabase
      .from('agro_sensor_readings')
      .select('id')
      .eq('field_id', r.field_id as string)
      .eq('metric', r.metric as string)
      .eq('recorded_at', r.recorded_at as string)
      .maybeSingle();
    if (existing) continue;
    const { error } = await supabase.from('agro_sensor_readings').insert(r);
    if (!error) inserted++;
  }
  console.log(`  ✓ Agro: ${fieldIds.length} campos, ${inserted} lecturas nuevas`);
}

// ─── 5. Custodia: shipments + cadena real ────────────────────────────────────

interface DemoShipment {
  tracking: string;
  kind: string;
  mode: string;
  origin: string;
  destination: string;
  weight_kg: number;
  events: {
    type: CustodyEventInput['event_type'];
    section: CustodyEventInput['section'];
    loc: string;
    notes?: string;
    daysAgo: number;
  }[];
}

const DEMO_SHIPMENTS: DemoShipment[] = [
  {
    tracking: 'DEMO-UY-0001',
    kind: 'package',
    mode: 'road',
    origin: 'Montevideo',
    destination: 'Buenos Aires',
    weight_kg: 12.5,
    events: [
      { type: 'received', section: 'reception', loc: 'Depósito Pocitos', daysAgo: 3 },
      { type: 'sorted', section: 'sorting', loc: 'Hub Carrasco', daysAgo: 2.8 },
      { type: 'dispatch_confirmed', section: 'dispatch', loc: 'Hub Carrasco', daysAgo: 2.5 },
      { type: 'linehaul_loaded', section: 'transit', loc: 'Ruta 1 km 210', daysAgo: 2 },
      { type: 'hub_arrival', section: 'hub', loc: 'Hub CABA Norte', daysAgo: 1.2 },
      { type: 'out_for_delivery', section: 'last_mile', loc: 'CABA — zona norte', daysAgo: 0.4 },
      {
        type: 'delivered',
        section: 'last_mile',
        loc: 'Recoleta, CABA',
        notes: 'Recibido por portería',
        daysAgo: 0.1,
      },
    ],
  },
  {
    tracking: 'DEMO-UY-0002',
    kind: 'pallet',
    mode: 'sea',
    origin: 'Terminal Cuenca del Plata',
    destination: 'Santos, Brasil',
    weight_kg: 480,
    events: [
      { type: 'received', section: 'reception', loc: 'Terminal TCP', daysAgo: 5 },
      { type: 'sorted', section: 'sorting', loc: 'Patio contenedores', daysAgo: 4.8 },
      { type: 'dispatch_confirmed', section: 'dispatch', loc: 'Muelle 3', daysAgo: 4.5 },
      { type: 'linehaul_loaded', section: 'transit', loc: 'A bordo — Río de la Plata', daysAgo: 4 },
      {
        type: 'customs_scan',
        section: 'customs',
        loc: 'Aduana Santos',
        notes: 'Documentación en revisión',
        daysAgo: 0.5,
      },
    ],
  },
  {
    tracking: 'DEMO-UY-0003',
    kind: 'document',
    mode: 'air',
    origin: 'Aeropuerto de Carrasco',
    destination: 'Miami, USA',
    weight_kg: 0.8,
    events: [
      { type: 'received', section: 'reception', loc: 'Cargo Carrasco', daysAgo: 1 },
      { type: 'sorted', section: 'sorting', loc: 'Hub aeropuerto', daysAgo: 0.9 },
      {
        type: 'dispatch_confirmed',
        section: 'dispatch',
        loc: 'Pista — vuelo AR1300',
        daysAgo: 0.8,
      },
      { type: 'linehaul_loaded', section: 'transit', loc: 'En vuelo — GIG', daysAgo: 0.3 },
    ],
  },
];

async function seedCustody(orgId: string, userId: string) {
  let shipments = 0;
  let events = 0;

  for (const d of DEMO_SHIPMENTS) {
    let { data: shipment } = await supabase
      .from('shipments')
      .select('id, status, head_hash')
      .eq('org_id', orgId)
      .eq('tracking_number', d.tracking)
      .maybeSingle();

    if (!shipment) {
      const { data: created, error } = await supabase
        .from('shipments')
        .insert({
          org_id: orgId,
          tracking_number: d.tracking,
          kind: d.kind,
          description: `Envío demo ${d.tracking}`,
          origin: d.origin,
          destination: d.destination,
          mode: d.mode,
          weight_kg: d.weight_kg,
          currency: 'UYU',
          metadata: { demo_seed: true },
          status: 'created',
        })
        .select('id, status, head_hash')
        .single();
      if (error) throw error;
      shipment = created;
      shipments++;
    }
    const shipId = shipment!.id;

    // ¿Ya tiene eventos? skip
    const { count } = await supabase
      .from('custody_events')
      .select('id', { count: 'exact', head: true })
      .eq('shipment_id', shipId);
    if ((count ?? 0) > 0) continue;

    // Replay de la cadena con hashing real — priors acumulados para que
    // checkEventTransition valide out_for_delivery/delivered igual que la ruta.
    let status: ShipmentStatus = 'created';
    let prev: ChainEvent | null = null;
    const priors: ChainEvent[] = [];
    for (const ev of d.events) {
      const occurredAt = new Date(Date.now() - ev.daysAgo * 24 * 3600 * 1000).toISOString();
      const input: CustodyEventInput = {
        event_type: ev.type,
        actor_type: 'api_key',
        actor_id: 'demo-seed',
        location: { name: ev.loc },
        section: ev.section,
        quantity: null,
        condition: null,
        notes: ev.notes ?? null,
      };
      const check = checkEventTransition(status, input, priors);
      const chain = buildChainEvent(
        { id: shipId, tracking_number: d.tracking },
        prev,
        input,
        occurredAt
      );
      const { error: evErr } = await supabase.from('custody_events').insert({
        shipment_id: shipId,
        seq: chain.seq,
        event_type: input.event_type,
        actor_type: input.actor_type,
        actor_id: input.actor_id,
        location: input.location,
        section: input.section,
        quantity: input.quantity,
        condition: input.condition,
        notes: input.notes,
        payload_hash: chain.payload_hash,
        prev_hash: chain.prev_hash,
        event_hash: chain.event_hash,
        anomalies: [],
        occurred_at: occurredAt,
        created_at: occurredAt,
      });
      if (evErr) throw evErr;
      events++;
      prev = {
        seq: chain.seq,
        event_type: input.event_type,
        section: input.section ?? null,
        actor_type: input.actor_type,
        actor_id: input.actor_id,
        payload_hash: chain.payload_hash,
        prev_hash: chain.prev_hash,
        event_hash: chain.event_hash,
        created_at: occurredAt,
      };
      priors.push(prev);
      if (check.ok) status = check.newStatus;
    }

    await supabase
      .from('shipments')
      .update({ status, head_hash: prev?.event_hash ?? null, updated_at: new Date().toISOString() })
      .eq('id', shipId);
  }

  console.log(`  ✓ Custodia: ${shipments} shipments, ${events} eventos hasheados`);
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
  console.log(`\n🌱 seed:demo-verticals — user=${EMAIL} force=${FORCE}\n`);
  const user = await findUserByEmail(EMAIL);
  if (!user) {
    console.error(`Usuario ${EMAIL} no encontrado. Corré antes el seed de usuario demo.`);
    process.exit(1);
  }
  console.log(`  user: ${user.id} (${user.email})`);

  const orgId = await ensureOrg(user.id);
  console.log(`  org demo: ${orgId}`);

  await seedSchool(user.id);
  await seedEnterprise(orgId, user.id);
  await seedHubItems(orgId, user.id);
  await seedAgro(orgId);
  await seedCustody(orgId, user.id);

  console.log(
    '\n✅ Seed demo completo. Revisá /dashboard/{school,enterprise,agro,logistics,retail,...}'
  );
}

main().catch((e) => {
  console.error('❌ seed falló:', e);
  process.exit(1);
});
