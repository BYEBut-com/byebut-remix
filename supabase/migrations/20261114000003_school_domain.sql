-- School domain schema: teachers, classrooms, classroom devices, class sessions.
-- institution_id references accounts(id) where account_type='school' —
-- las instituciones se modelan como accounts, no como tabla separada.

create table if not exists public.school_teachers (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.accounts(id) on delete cascade,
  user_id uuid not null,
  name text,
  role text not null default 'teacher',
  status text not null default 'active',
  created_at timestamptz not null default now(),
  unique (institution_id, user_id)
);

create index if not exists idx_school_teachers_institution
  on public.school_teachers (institution_id);
create index if not exists idx_school_teachers_user
  on public.school_teachers (user_id);

create table if not exists public.school_classrooms (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.accounts(id) on delete cascade,
  teacher_id uuid references public.school_teachers(id) on delete set null,
  name text not null,
  grade text,
  subject text,
  created_at timestamptz not null default now()
);

create index if not exists idx_school_classrooms_institution
  on public.school_classrooms (institution_id);
create index if not exists idx_school_classrooms_teacher
  on public.school_classrooms (teacher_id);

create table if not exists public.classroom_devices (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references public.school_classrooms(id) on delete cascade,
  device_id text not null,
  student_name text,
  status text not null default 'offline',
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  unique (classroom_id, device_id)
);

create index if not exists idx_classroom_devices_classroom
  on public.classroom_devices (classroom_id);
create index if not exists idx_classroom_devices_device
  on public.classroom_devices (device_id);

create table if not exists public.class_sessions (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references public.school_classrooms(id) on delete cascade,
  teacher_id uuid references public.school_teachers(id) on delete set null,
  teacher_name text,
  enforcement_rules jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_class_sessions_classroom
  on public.class_sessions (classroom_id);
create index if not exists idx_class_sessions_active
  on public.class_sessions (classroom_id) where is_active;
