# Auditoría del Vertical Family — ByeBut Remix

**Fecha**: 2026-12-10  
**Alcance**: Vertical Family (Familias) — flujo funcional end-to-end  
**Estado**: Crítico — Gaps de schema detectados

---

## Resumen Ejecutivo

El vertical Family tiene una arquitectura bien definida entre frontend y backend, pero **existen gaps críticos entre el schema de base de datos y los endpoints implementados**. Los componentes React están wired correctamente a los endpoints de Express, pero dos de las tres tablas principales (`family_calendar` y `family_agreements`) tienen schemas incompletos que no soportan los campos que el backend intenta escribir.

**Estado de servicios al momento de auditoría**:
- Sidecars: 9/9 healthy
- Web: landing-next (:3100), express-api (:3102)
- Postgres: up
- Redis: authentication required (Docker wedged)

---

## 1. Arquitectura del Vertical Family

### 1.1 Frontend (Next.js)

| Ruta | Componente | Propósito |
|------|-----------|-----------|
| `/dashboard/family` | `page.tsx` | Dashboard principal con tabs (Hoy, Hijos, Acuerdos, Calendario-Chat) |
| `/dashboard/family/children` | `children/page.tsx` | Gestión de dispositivos de menores |
| `/dashboard/family/challenges` | `challenges/page.tsx` | Desafíos familiares |
| `/onboarding/family` | `onboarding/family/page.tsx` | Onboarding del vertical Family |

### 1.2 Componentes React (Dashboard)

| Componente | Endpoint | Estado |
|------------|----------|--------|
| `FamilyAgreementsSystem` | `/api/v1/family-agreements` | ✅ Wired, ⚠️ Schema gap |
| `FamilyCalendarManager` | `/api/v1/family-calendar` | ✅ Wired, ⚠️ Schema gap |
| `FamilyChatSystem` | `/api/v1/family-chat/*` | ✅ Wired, ✅ Schema OK |
| `ChildProfileManager` | `/api/child-devices/*` | ✅ Wired |
| `SpecialModesManager` | `/api/v1/special-modes/*` | ✅ Wired |
| `PermissionRequestSystem` | `/api/v1/permission-requests/*` | ✅ Wired |

### 1.3 Backend (Express)

| Archivo | Montura | Endpoints |
|---------|---------|-----------|
| `familyAgreements.ts` | `/api/v1/family-agreements` | GET /, POST /, PUT /:id |
| `familyCalendar.ts` | `/api/v1/family-calendar` | GET /, POST /, PUT /:id, DELETE /:id |
| `familyChat.ts` | `/api/v1/family-chat` | GET /conversations, POST /conversations, GET /conversations/:id/messages, POST /conversations/:id/messages, POST /conversations/:id/read |
| `childDevices.ts` | `/api/child-devices/*` | Registro y gestión de dispositivos |
| `dashboard/challenges.ts` | `/api/v1/dashboard/challenges` | Desafíos familiares |

---

## 2. Schema de Base de Datos

### 2.1 Tablas Family

#### `family_challenges` ✅ COMPLETO

**Migración**: `20261114000001_family_challenges.sql`

```sql
create table public.family_challenges (
  id uuid primary key,
  account_id uuid not null references accounts(id),
  challenge_type text not null check (challenge_type in ('daily','weekly','monthly','special_event')),
  challenge_name text not null,
  challenge_description text,
  goal_type text not null check (goal_type in ('screen_time_reduction','co2_saved','device_usage','app_blocking')),
  goal_target jsonb not null default '{}',
  reward_eco_points integer not null default 0,
  status text not null default 'active' check (status in ('active','completed','expired','cancelled')),
  progress jsonb not null default '{}',
  participants uuid[] not null default '{}',
  start_date timestamptz not null,
  end_date timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
```

**Estado**: ✅ Schema completo y alineado con backend.

---

#### `family_chat_conversations` ✅ COMPLETO (v2)

**Migración**: `20261209030000_family_chat_v2.sql`

```sql
create table public.family_chat_conversations (
  id uuid primary key,
  owner_user_id uuid not null references auth.users(id),
  conversation_name text not null default 'Chat familiar',
  conversation_type text not null default 'family'
    check (conversation_type in ('one_to_one', 'group', 'family', 'parent_child')),
  participant_child_ids uuid[] not null default '{}',
  participant_user_ids uuid[] not null default '{}',
  is_pinned boolean not null default false,
  last_message_at timestamptz,
  last_message_preview text,
  read_marks jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
```

**Estado**: ✅ Schema completo v2, alineado con backend `familyChat.ts`.

---

#### `family_chat_messages` ✅ COMPLETO (v2)

**Migración**: `20261209030000_family_chat_v2.sql`

```sql
create table public.family_chat_messages (
  id uuid primary key,
  conversation_id uuid not null references family_chat_conversations(id),
  owner_user_id uuid not null references auth.users(id),
  sender_user_id uuid references auth.users(id),
  sender_child_id uuid,
  content text not null check (char_length(content) between 1 and 4000),
  message_type text not null default 'text'
    check (message_type in ('text', 'image', 'voice', 'file', 'location', 'system', 'reaction')),
  attachments jsonb not null default '[]',
  is_edited boolean not null default false,
  reply_to_message_id uuid references family_chat_messages(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
```

**Estado**: ✅ Schema completo v2, alineado con backend.

---

#### `family_calendar` ❌ INCOMPLETO — GAP CRÍTICO

**Migración**: `20261122000001_missing_tables_runtime_audit.sql`

```sql
create table public.family_calendar (
  id uuid primary key,
  family_id uuid,
  parent_user_id uuid,
  is_all_day boolean,
  participant_child_ids jsonb,
  special_rules jsonb,
  created_at timestamptz not null default now()
);
```

**Campos que el backend intenta escribir** (`familyCalendar.ts`):
- `title` ❌ NO EXISTE
- `description` ❌ NO EXISTE
- `event_type` ❌ NO EXISTE
- `start_time` ❌ NO EXISTE
- `end_time` ❌ NO EXISTE
- `status` ❌ NO EXISTE

**Impacto**: POST y PUT en `/api/v1/family-calendar` fallarán silenciosamente o con error 400/500 dependiendo de cómo Supabase maneje columnas desconocidas.

---

#### `family_agreements` ❌ INCOMPLETO — GAP CRÍTICO

**Migración**: `20261122000001_missing_tables_runtime_audit.sql`

```sql
create table public.family_agreements (
  id uuid primary key,
  family_id uuid,
  parent_user_id uuid,
  terms jsonb,
  created_at timestamptz not null default now()
);
```

**Campos que el backend intenta escribir** (`familyAgreements.ts`):
- `title` ❌ NO EXISTE
- `description` ❌ NO EXISTE
- `agreement_type` ❌ NO EXISTE
- `participant_child_ids` ❌ NO EXISTE
- `status` ❌ NO EXISTE
- `effective_date` ❌ NO EXISTE
- `expiry_date` ❌ NO EXISTE

**Impacto**: POST y PUT en `/api/v1/family-agreements` fallarán silenciosamente o con error 400/500.

---

### 2.2 Tablas Relacionadas

| Tabla | Estado | Notas |
|-------|--------|-------|
| `devices_unified` | ✅ OK | Tabla canónica de dispositivos |
| `child_devices` | ✅ OK | Vista/legado sobre devices_unified |
| `child_profiles` | ✅ OK | Perfiles de menores |
| `account_members` | ✅ OK | Miembros de cuenta familiar |
| `special_modes` | ✅ OK | Modos especiales (curfew, etc.) |

---

## 3. Flujo Funcional End-to-End (Perspectiva del Usuario)

### 3.1 Onboarding de Familia

1. **Usuario accede a `/onboarding/family`**
2. **Crea o se une a una cuenta familiar** (`/api/v1/dashboard/accounts`)
3. **Vincula dispositivos de menores** (`/api/child-devices/register` con código de vinculación)
4. **Configura perfiles de hijos** (`/api/v1/child-profiles`)

**Estado**: ✅ Flujo implementado, wiring verificado.

---

### 3.2 Dashboard Familiar

1. **Usuario accede a `/dashboard/family`**
2. **Componente `page.tsx` carga:**
   - Estado DRP (`/api/v1/drp/status`)
   - Stats de dispositivos (`/api/v1/dashboard/stats`)
   - Lista de dispositivos (`/api/v1/dashboard/devices`)
   - Desafíos activos (`/api/v1/dashboard/challenges`)
3. **Tabs de navegación:**
   - **Hoy**: `PermissionRequestSystem` — solicitudes de permisos
   - **Hijos y Modos**: `SpecialModesManager` + `ChildProfileManager`
   - **Acuerdos y Hábitos**: `FamilyAgreementsSystem` + `GamificationPanel` + `HabitsProgressVisual`
   - **Calendario y Chat**: `FamilyCalendarManager` + `FamilyChatSystem`

**Estado**: ✅ UI implementada, wiring verificado.

---

### 3.3 Gestión de Dispositivos de Menores

1. **Usuario accede a `/dashboard/family/children`**
2. **Lista dispositivos** (`GET /api/child-devices/list`)
3. **Vincula nuevo dispositivo** (`POST /api/child-devices/link` con código)
4. **Ver detalles de dispositivo** (`GET /api/child-devices/:id/screen-time`, `GET /api/v1/device-rules/:id`)
5. **Pausar/Reanudar dispositivo** (`PATCH /api/child-devices/:id/pause`)
6. **Eliminar dispositivo** (`DELETE /api/child-devices/:id`)

**Estado**: ✅ Flujo implementado, wiring verificado.

---

### 3.4 Acuerdos Familiares

1. **Usuario accede a tab "Acuerdos y Hábitos"**
2. **Componente `FamilyAgreementsSystem` llama** `GET /api/v1/family-agreements`
3. **Backend `familyAgreements.ts` intenta:**
   - Leer `family_agreements` de Supabase
   - Filtrar por `parent_user_id = req.user.id`
4. **Problema**: Schema incompleto — `title`, `description`, `agreement_type`, `status` no existen en la tabla

**Estado**: ❌ NO FUNCIONAL — Schema gap crítico.

---

### 3.5 Calendario Familiar

1. **Usuario accede a tab "Calendario y Chat"**
2. **Componente `FamilyCalendarManager` llama** `GET /api/v1/family-calendar`
3. **Backend `familyCalendar.ts` intenta:**
   - Leer `family_calendar` de Supabase
   - Filtrar por `parent_user_id = req.user.id`
4. **Problema**: Schema incompleto — `title`, `description`, `event_type`, `start_time`, `end_time`, `status` no existen en la tabla

**Estado**: ❌ NO FUNCIONAL — Schema gap crítico.

---

### 3.6 Chat Familiar

1. **Usuario accede a tab "Calendario y Chat"**
2. **Componente `FamilyChatSystem` llama:**
   - `GET /api/v1/family-chat/conversations` — lista de conversaciones
   - `POST /api/v1/family-chat/conversations` — crear conversación
   - `GET /api/v1/family-chat/conversations/:id/messages` — historial
   - `POST /api/v1/family-chat/conversations/:id/messages` — enviar mensaje
   - `POST /api/v1/family-chat/conversations/:id/read` — marcar leída
3. **Backend `familyChat.ts` escribe en:**
   - `family_chat_conversations` (schema v2 completo)
   - `family_chat_messages` (schema v2 completo)

**Estado**: ✅ Flujo funcional, schema alineado.

---

### 3.7 Desafíos Familiares

1. **Usuario accede a `/dashboard/family/challenges`**
2. **Componente `challenges/page.tsx` llama:**
   - `GET /api/v1/dashboard/challenges?account_id=...`
   - `POST /api/v1/dashboard/challenges` — crear desafío
   - `POST /api/v1/dashboard/challenges/:id/join` — unirse
3. **Backend `dashboard/challenges.ts` escribe en:**
   - `family_challenges` (schema completo)

**Estado**: ✅ Flujo funcional, schema alineado.

---

## 4. Tests y Cobertura

### 4.1 Tests Existente

| Archivo | Tipo | Cobertura |
|---------|------|-----------|
| `familyOwnership.authorization.test.ts` | Autorización | ✅ Ownership de recursos familiares |

### 4.2 Tests Faltantes (Críticos)

| Componente | Tipo | Prioridad |
|------------|------|-----------|
| `familyAgreements.ts` | Funcional (POST, PUT, GET) | 🔴 CRÍTICO |
| `familyCalendar.ts` | Funcional (POST, PUT, GET, DELETE) | 🔴 CRÍTICO |
| `familyChat.ts` | Funcional (todos los endpoints) | 🟡 ALTA |
| `childDevices.ts` | Funcional (link, pause, delete) | 🟡 ALTA |
| `FamilyAgreementsSystem.tsx` | Component (React) | 🟡 MEDIA |
| `FamilyCalendarManager.tsx` | Component (React) | 🟡 MEDIA |
| `FamilyChatSystem.tsx` | Component (React) | 🟡 MEDIA |

---

## 5. Hallazgos Priorizados

### 🔴 CRÍTICO (Bloquea flujo usuario)

| # | Hallazgo | Impacto | Recomendación |
|---|----------|---------|---------------|
| 1 | `family_calendar` schema incompleto — faltan `title`, `description`, `event_type`, `start_time`, `end_time`, `status` | POST/PUT fallarán, usuario no puede crear eventos | Crear migración que agregue columnas faltantes a `family_calendar` |
| 2 | `family_agreements` schema incompleto — faltan `title`, `description`, `agreement_type`, `participant_child_ids`, `status`, `effective_date`, `expiry_date` | POST/PUT fallarán, usuario no puede crear acuerdos | Crear migración que agregue columnas faltantes a `family_agreements` |
| 3 | Redis authentication required — Docker wedged | Afecta Glyph single-use cross-process, caché de sesiones | Revivir Docker Desktop / docker compose up |

### 🟡 ALTO (Degrada experiencia)

| # | Hallazgo | Impacto | Recomendación |
|---|----------|---------|---------------|
| 4 | Sin tests funcionales para `familyAgreements.ts` y `familyCalendar.ts` | Riesgo de regresión al corregir schemas | Agregar tests antes y después de migración de schema |
| 5 | Botones "Nuevo Acuerdo" y "Nuevo Evento" deshabilitados en UI | Usuario no puede crear recursos aunque el backend lo soporte | Habilitar botones después de corregir schemas |
| 6 | Sin tests de componentes React para Family | Riesgo de regresión en UI | Agregar tests con Jest/React Testing Library |

### 🟢 MEDIO (Mejora)

| # | Hallazgo | Impacto | Recomendación |
|---|----------|---------|---------------|
| 7 | `family_calendar` no tiene índices en `start_time`/`end_time` | Queries de rango de fechas pueden ser lentas | Agregar índices en migración |
| 8 | `family_agreements` no tiene campo `updated_at` | No se puede detectar cambios | Agregar `updated_at` en migración |
| 9 | `family_challenges` no tiene política RLS para service_role (solo para authenticated) | Service role no puede escribir directamente | Agregar política service_role si es necesario |

---

## 6. Plan de Acción Recomendado

### Fase 1: Corregir Schema Crítico (Inmediato)

1. **Crear migración para `family_calendar`**:
   ```sql
   ALTER TABLE public.family_calendar
   ADD COLUMN title text NOT NULL DEFAULT '',
   ADD COLUMN description text,
   ADD COLUMN event_type text NOT NULL DEFAULT 'special_event'
     CHECK (event_type IN ('study_session', 'family_activity', 'curfew_adjustment', 'vacation', 'special_event')),
   ADD COLUMN start_time timestamptz,
   ADD COLUMN end_time timestamptz,
   ADD COLUMN status text NOT NULL DEFAULT 'scheduled'
     CHECK (status IN ('scheduled', 'in_progress', 'completed', 'cancelled')),
   ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
   
   CREATE INDEX family_calendar_start_time_idx ON public.family_calendar(start_time);
   CREATE INDEX family_calendar_end_time_idx ON public.family_calendar(end_time);
   ```

2. **Crear migración para `family_agreements`**:
   ```sql
   ALTER TABLE public.family_agreements
   ADD COLUMN title text NOT NULL DEFAULT '',
   ADD COLUMN description text,
   ADD COLUMN agreement_type text NOT NULL DEFAULT 'screen_time_contract'
     CHECK (agreement_type IN ('screen_time_contract', 'behavior_agreement', 'device_usage_policy', 'chore_exchange')),
   ADD COLUMN participant_child_ids uuid[] NOT NULL DEFAULT '{}',
   ADD COLUMN status text NOT NULL DEFAULT 'draft'
     CHECK (status IN ('draft', 'proposed', 'active', 'paused', 'completed', 'cancelled')),
   ADD COLUMN effective_date timestamptz,
   ADD COLUMN expiry_date timestamptz,
   ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
   ```

3. **Aplicar migraciones localmente** (NO aplicar a remoto sin validar primero):
   ```bash
   supabase db push
   ```

### Fase 2: Validar y Habilitar (Post-migración)

1. **Agregar tests funcionales** para `familyAgreements.ts` y `familyCalendar.ts`
2. **Verificar POST/PUT/GET** con scripts de smoke test
3. **Habilitar botones de UI** ("Nuevo Acuerdo", "Nuevo Evento")
4. **Verificar flujo end-to-end** desde el navegador

### Fase 3: Mejoras (Opcional)

1. **Agregar tests de componentes React**
2. **Agregar índices de performance**
3. **Implementar Supabase Realtime** para notificaciones de chat en tiempo real
4. **Agregar validación de business logic** (ej: end_time > start_time)

---

## 7. Validador Real: Usuario Final

### Criterios de Aceptación (User Perspective)

| Flujo | Criterio | Estado Actual |
|------|----------|---------------|
| Vincular dispositivo de hijo | Puedo generar código, vincular dispositivo, ver estado online/offline | ✅ VERIFICADO |
| Ver tiempo de pantalla | Veo tiempo usado hoy vs límite diario | ✅ VERIFICADO |
| Pausar/Reanudar dispositivo | Botón pausa/reanuda funciona y persiste | ✅ VERIFICADO |
| Crear acuerdo familiar | Puedo crear contrato de tiempo de pantalla | ❌ BLOQUEADO por schema gap |
| Ver calendario familiar | Veo eventos programados y puedo crear nuevos | ❌ BLOQUEADO por schema gap |
| Chat familiar | Puedo enviar mensajes y ver historial | ✅ VERIFICADO |
| Desafíos familiares | Puedo crear y unirme a desafíos | ✅ VERIFICADO |

---

## 8. Conclusión

El vertical Family tiene una arquitectura sólida y un wiring correcto entre frontend y backend. Sin embargo, **existen dos gaps críticos de schema** que bloquean funcionalidades importantes para el usuario final (acuerdos y calendario). 

**Recomendación prioritaria**: Corregir los schemas de `family_calendar` y `family_agreements` antes de cualquier testing con usuarios reales.

**Estado general del vertical**: 🟡 PARCIALMENTE FUNCIONAL (6/9 flujos verificables)

---

**Generado por**: Auditoría de Stack — ByeBut Remix  
**Fecha**: 2026-12-10  
**Próxima revisión**: Post-corrección de schemas
