-- 061_test_school_schema.sql
-- Test de inserción de datos para verificar RLS y relaciones

-- Insertar institución de prueba
INSERT INTO school_institutions (
  name, country, student_count, plan, admin_user_id, contact_email
) VALUES (
  'Colegio San Martín',
  'Argentina',
  450,
  'pilot',
  (SELECT id FROM auth.users LIMIT 1), -- Usar primer usuario existente
  'director@sanmartin.edu.ar'
) ON CONFLICT DO NOTHING;

-- Verificar que se creó
SELECT 
  id, name, country, student_count, plan, is_active 
FROM school_institutions 
WHERE name = 'Colegio San Martín';

-- Insertar docente de prueba
INSERT INTO school_teachers (
  institution_id,
  user_id,
  name,
  email
)
SELECT 
  id,
  admin_user_id,
  'Prof. María González',
  'mgonzalez@sanmartin.edu.ar'
FROM school_institutions
WHERE name = 'Colegio San Martín'
ON CONFLICT DO NOTHING;

-- Verificar docente
SELECT 
  t.id, t.name, t.email, i.name as institution_name
FROM school_teachers t
JOIN school_institutions i ON t.institution_id = i.id
WHERE t.name = 'Prof. María González';

-- Insertar aula de prueba
INSERT INTO school_classrooms (
  institution_id,
  teacher_id,
  name,
  grade,
  subject
)
SELECT 
  i.id,
  t.id,
  'Aula 5to A',
  '5to',
  'Matemática'
FROM school_institutions i
JOIN school_teachers t ON t.institution_id = i.id
WHERE i.name = 'Colegio San Martín'
  AND t.name = 'Prof. María González'
ON CONFLICT DO NOTHING;

-- Verificar aula
SELECT 
  c.id, c.name, c.grade, c.subject,
  t.name as teacher_name,
  i.name as institution_name
FROM school_classrooms c
JOIN school_teachers t ON c.teacher_id = t.id
JOIN school_institutions i ON c.institution_id = i.id
WHERE c.name = 'Aula 5to A';

COMMENT ON FILE '061_test_school_schema.sql' IS 'Test de inserción - verificar que no hay errores de FK';
