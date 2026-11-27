/**
 * seedSchoolDemo.ts
 * Script de seed para crear datos de demostración del segmento escolar
 *
 * Uso: npm run seed:school
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_ANON_KEY || '';

if (!supabaseUrl || !supabaseKey) {
  console.error('Error: SUPABASE_URL y SUPABASE_ANON_KEY son requeridos');
  process.exit(1);
}

// ─── Guard de entorno ──────────────────────────────────────────────────────
// Los seeds escriben datos reales: abortar en producción o contra URLs que
// no sean locales/dev, salvo opt-in explícito.
//   ALLOW_REMOTE_SEED=true  → permite URLs remotas (ej. proyecto Supabase dev)
//   ALLOW_PROD_SEED=true    → permite correr con NODE_ENV=production (peligroso)
const looksLocal = /^(https?:\/\/)?(localhost|127\.0\.0\.1|\[?::1\]?)([:/]|$)/.test(supabaseUrl);
const allowRemoteSeed = process.env.ALLOW_REMOTE_SEED === 'true';
if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PROD_SEED !== 'true') {
  console.error('❌ Abortado: NODE_ENV=production. Los seeds no corren contra producción.');
  process.exit(1);
}
if (!looksLocal && !allowRemoteSeed) {
  console.error(
    `❌ Abortado: SUPABASE_URL="${supabaseUrl}" no parece local/dev. ` +
      'Si es un proyecto de desarrollo remoto, reintentar con ALLOW_REMOTE_SEED=true.'
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function seedSchoolData() {
  console.log('🏫 Iniciando seed de datos escolares...\n');

  // 1. Crear usuario admin (si no existe)
  console.log('1️⃣  Creando usuario admin...');
  const adminEmail = 'admin@colegio-demo.edu.ar';
  const { data: authData, error: authError } = await supabase.auth.signUp({
    email: adminEmail,
    password: 'Demo123456!',
    options: {
      data: {
        role: 'school_admin',
      },
    },
  });

  if (authError) {
    console.log(`   ℹ️  Usuario ya existe o error: ${authError.message}`);
  } else {
    console.log(`   ✅ Usuario admin creado: ${adminEmail}`);
  }

  // Obtener el user ID
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    console.error('   ❌ No se pudo obtener el usuario. Asegúrate de estar autenticado.');
    return;
  }

  // 2. Crear institución
  console.log('\n2️⃣  Creando institución...');
  const { data: institution, error: instError } = await supabase
    .from('school_institutions')
    .insert({
      name: 'Colegio San Martín - Demo',
      country: 'AR',
      student_count: 450,
      plan: 'pilot',
      admin_user_id: user.id,
      contact_email: adminEmail,
      contact_phone: '+54 11 1234-5678',
    })
    .select()
    .single();

  if (instError) {
    console.error(`   ❌ Error al crear institución: ${instError.message}`);
    return;
  }
  console.log(`   ✅ Institución creada: ${institution.name} (ID: ${institution.id})`);

  // 3. Crear docentes
  console.log('\n3️⃣  Creando docentes...');
  const teachers = [
    { name: 'Prof. María González', email: 'mgonzalez@demo.edu.ar' },
    { name: 'Prof. Juan Rodríguez', email: 'jrodriguez@demo.edu.ar' },
    { name: 'Prof. Ana López', email: 'alopez@demo.edu.ar' },
  ];

  const teacherIds: string[] = [];

  for (const teacher of teachers) {
    const { data, error } = await supabase
      .from('school_teachers')
      .insert({
        institution_id: institution.id,
        user_id: user.id, // En producción sería el ID de cada docente
        name: teacher.name,
        email: teacher.email,
      })
      .select()
      .single();

    if (error) {
      console.log(`   ⚠️  Error al crear docente ${teacher.name}: ${error.message}`);
    } else {
      console.log(`   ✅ Docente creado: ${teacher.name}`);
      teacherIds.push(data.id);
    }
  }

  // 4. Crear aulas
  console.log('\n4️⃣  Creando aulas...');
  const classrooms = [
    { name: 'Aula 5to A', grade: '5to', subject: 'Matemática', teacherIdx: 0 },
    { name: 'Aula 6to B', grade: '6to', subject: 'Lengua', teacherIdx: 1 },
    { name: 'Sala de Informática', grade: null, subject: 'Informática', teacherIdx: 2 },
  ];

  const classroomIds: string[] = [];

  for (const classroom of classrooms) {
    const { data, error } = await supabase
      .from('school_classrooms')
      .insert({
        institution_id: institution.id,
        teacher_id: teacherIds[classroom.teacherIdx],
        name: classroom.name,
        grade: classroom.grade,
        subject: classroom.subject,
      })
      .select()
      .single();

    if (error) {
      console.log(`   ⚠️  Error al crear aula ${classroom.name}: ${error.message}`);
    } else {
      console.log(`   ✅ Aula creada: ${classroom.name}`);
      classroomIds.push(data.id);
    }
  }

  // 5. Crear dispositivos de alumnos
  console.log('\n5️⃣  Creando dispositivos de alumnos...');
  const deviceNames = [
    'Juan Pérez',
    'María García',
    'Pedro Rodríguez',
    'Ana Martínez',
    'Lucas Fernández',
    'Sofía Torres',
    'Mateo Sánchez',
    'Valentina Díaz',
    'Benjamín Romero',
    'Catalina Morales',
  ];

  let deviceCount = 0;

  for (const classroomId of classroomIds) {
    const devicesPerClassroom = 10;

    for (let i = 0; i < devicesPerClassroom; i++) {
      const studentName = deviceNames[i % deviceNames.length];
      const deviceId = `device-${classroomId.slice(0, 8)}-${i + 1}`;

      const { error } = await supabase.from('classroom_devices').insert({
        classroom_id: classroomId,
        device_id: deviceId,
        student_name: studentName,
        status: i < 8 ? 'online' : 'offline', // 8 online, 2 offline
        last_seen_at: i < 8 ? new Date().toISOString() : null,
      });

      if (error) {
        console.log(`   ⚠️  Error al crear dispositivo ${deviceId}: ${error.message}`);
      } else {
        deviceCount++;
      }
    }
  }
  console.log(`   ✅ ${deviceCount} dispositivos creados`);

  console.log('\n✨ Seed completado exitosamente!\n');
  console.log('📊 Resumen:');
  console.log(`   - 1 institución`);
  console.log(`   - ${teacherIds.length} docentes`);
  console.log(`   - ${classroomIds.length} aulas`);
  console.log(`   - ${deviceCount} dispositivos`);
  console.log(`\n🔗 Acceso:`);
  console.log(`   Email: ${adminEmail}`);
  console.log(`   Password: Demo123456!`);
  console.log(`   Dashboard: /school-dashboard\n`);
}

seedSchoolData()
  .then(() => {
    console.log('✅ Proceso finalizado');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Error:', error);
    process.exit(1);
  });
