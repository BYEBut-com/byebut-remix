-- 060_create_school_tables.sql
-- Tablas para el segmento educativo (instituciones, docentes, aulas, sesiones de clase)
-- RLS: docente solo ve sus aulas, admin ve toda la institución

-- ==========================================
-- TABLA: school_institutions
-- ==========================================
CREATE TABLE IF NOT EXISTS school_institutions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  country TEXT NOT NULL,
  student_count INTEGER NOT NULL DEFAULT 0,
  plan TEXT NOT NULL CHECK (plan IN ('pilot', 'institutional', 'on_premise')),
  admin_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contact_email TEXT NOT NULL,
  contact_phone TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_school_institutions_admin ON school_institutions(admin_user_id);
CREATE INDEX idx_school_institutions_country ON school_institutions(country);

-- ==========================================
-- TABLA: school_teachers
-- ==========================================
CREATE TABLE IF NOT EXISTS school_teachers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES school_institutions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(institution_id, user_id)
);

CREATE INDEX idx_school_teachers_institution ON school_teachers(institution_id);
CREATE INDEX idx_school_teachers_user ON school_teachers(user_id);

-- ==========================================
-- TABLA: school_classrooms
-- ==========================================
CREATE TABLE IF NOT EXISTS school_classrooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES school_institutions(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES school_teachers(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  grade TEXT,
  subject TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_school_classrooms_institution ON school_classrooms(institution_id);
CREATE INDEX idx_school_classrooms_teacher ON school_classrooms(teacher_id);

-- ==========================================
-- TABLA: class_sessions
-- ==========================================
CREATE TABLE IF NOT EXISTS class_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  classroom_id UUID NOT NULL REFERENCES school_classrooms(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES school_teachers(id) ON DELETE CASCADE,
  teacher_name TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  enforcement_rules JSONB NOT NULL DEFAULT '{"blockAll": true}'::jsonb
);

CREATE INDEX idx_class_sessions_classroom ON class_sessions(classroom_id);
CREATE INDEX idx_class_sessions_active ON class_sessions(is_active) WHERE is_active = true;

-- UNIQUE INDEX para garantizar solo una sesión activa por aula
-- Esto reemplaza el CHECK constraint unsafe con una solución transaccionalmente segura
CREATE UNIQUE INDEX idx_class_sessions_one_active_per_classroom 
ON class_sessions(classroom_id) 
WHERE is_active = true;

-- ==========================================
-- TABLA: classroom_devices
-- ==========================================
CREATE TABLE IF NOT EXISTS classroom_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  classroom_id UUID NOT NULL REFERENCES school_classrooms(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL,
  student_name TEXT,
  registered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'offline' CHECK (status IN ('online', 'offline', 'blocked')),
  UNIQUE(classroom_id, device_id)
);

CREATE INDEX idx_classroom_devices_classroom ON classroom_devices(classroom_id);
CREATE INDEX idx_classroom_devices_device ON classroom_devices(device_id);

-- ==========================================
-- ROW LEVEL SECURITY POLICIES
-- ==========================================

-- school_institutions: Admin ve su institución, docentes ven su institución
ALTER TABLE school_institutions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "School admins can view their institution"
  ON school_institutions FOR SELECT
  USING (admin_user_id = auth.uid());

CREATE POLICY "School teachers can view their institution"
  ON school_institutions FOR SELECT
  USING (
    id IN (
      SELECT institution_id FROM school_teachers 
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "School admins can create institutions"
  ON school_institutions FOR INSERT
  WITH CHECK (admin_user_id = auth.uid());

CREATE POLICY "School admins can update their institution"
  ON school_institutions FOR UPDATE
  USING (admin_user_id = auth.uid());

-- school_teachers: Admin ve todos, docentes ven solo ellos mismos
ALTER TABLE school_teachers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "School admins can view all teachers"
  ON school_teachers FOR SELECT
  USING (
    institution_id IN (
      SELECT id FROM school_institutions 
      WHERE admin_user_id = auth.uid()
    )
  );

CREATE POLICY "Teachers can view themselves"
  ON school_teachers FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "School admins can add teachers"
  ON school_teachers FOR INSERT
  WITH CHECK (
    institution_id IN (
      SELECT id FROM school_institutions 
      WHERE admin_user_id = auth.uid()
    )
  );

-- school_classrooms: Docentes ven sus aulas, admins ven todas
ALTER TABLE school_classrooms ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Teachers can view their classrooms"
  ON school_classrooms FOR SELECT
  USING (
    teacher_id IN (
      SELECT id FROM school_teachers 
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "School admins can view all classrooms"
  ON school_classrooms FOR SELECT
  USING (
    institution_id IN (
      SELECT id FROM school_institutions 
      WHERE admin_user_id = auth.uid()
    )
  );

CREATE POLICY "Teachers can create classrooms"
  ON school_classrooms FOR INSERT
  WITH CHECK (
    teacher_id IN (
      SELECT id FROM school_teachers 
      WHERE user_id = auth.uid()
    )
  );

-- class_sessions: Docente ve sus sesiones, admin ve todas
ALTER TABLE class_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Teachers can manage their sessions"
  ON class_sessions FOR ALL
  USING (
    teacher_id IN (
      SELECT id FROM school_teachers 
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "School admins can view all sessions"
  ON class_sessions FOR SELECT
  USING (
    classroom_id IN (
      SELECT id FROM school_classrooms 
      WHERE institution_id IN (
        SELECT id FROM school_institutions 
        WHERE admin_user_id = auth.uid()
      )
    )
  );

-- classroom_devices: Docente ve dispositivos de sus aulas, admin ve todos
ALTER TABLE classroom_devices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Teachers can view devices in their classrooms"
  ON classroom_devices FOR ALL
  USING (
    classroom_id IN (
      SELECT id FROM school_classrooms 
      WHERE teacher_id IN (
        SELECT id FROM school_teachers 
        WHERE user_id = auth.uid()
      )
    )
  );

CREATE POLICY "School admins can view all devices"
  ON classroom_devices FOR SELECT
  USING (
    classroom_id IN (
      SELECT id FROM school_classrooms 
      WHERE institution_id IN (
        SELECT id FROM school_institutions 
        WHERE admin_user_id = auth.uid()
      )
    )
  );

-- Public access para que los dispositivos puedan hacer polling sin auth complejo
CREATE POLICY "Public read for enforcement polling"
  ON class_sessions FOR SELECT
  USING (true);

COMMENT ON TABLE school_institutions IS 'Instituciones educativas registradas en ByeBut';
COMMENT ON TABLE school_teachers IS 'Docentes dentro de cada institución';
COMMENT ON TABLE school_classrooms IS 'Aulas virtuales o físicas';
COMMENT ON TABLE class_sessions IS 'Sesiones de clase activas';
COMMENT ON TABLE classroom_devices IS 'Dispositivos de alumnos en cada aula';
