# Dashboard Theming & Preferences — Spec Técnica

> Estado: borrador para revisión. Swarm: ByeBut. Autor: Oráculo Escritor (en base a plan del PlanningAgent).
> Alcance: tematización y preferencias configurables de dashboard (tema visual, densidad, módulos pineados, orden de widgets) para todas las verticales del producto.

---

## 0. Contexto y objetivo

Hoy el dashboard es estático: mismo layout, misma densidad, mismo orden de módulos para todos los usuarios de todas las verticales. El objetivo de esta spec es definir cómo habilitar:

1. **Preferencias por usuario**: tema (claro/oscuro/custom), densidad de la UI, módulos pineados/ocultos, orden de widgets.
2. **Un editor de tema** con dos niveles de permiso: admin (define defaults/constraints por organización o vertical) y usuario (personaliza dentro de lo que el admin permite).
3. **Persistencia confiable** con fallback offline-friendly.
4. **Rollout progresivo** por vertical, sin romper lo que ya funciona en `app/admin/internal/settings`.

Esta spec NO define el diseño visual final (paleta, tokens de color específicos), eso queda para una iteración de UI/UX posterior. Acá se define el modelo de datos, los contratos entre componentes, y el plan de ejecución.

---

## 1. Modelo de datos de preferencias por usuario

### 1.1 Tabla `user_dashboard_preferences`

Vive en Supabase (Postgres). Una fila por usuario (o por usuario+vertical si un mismo usuario opera en más de una vertical — ver §6).

```sql
create table if not exists public.user_dashboard_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  vertical_slug text not null, -- ej: 'retail', 'logistics', 'healthcare'
  theme_mode text not null default 'system', -- 'light' | 'dark' | 'system' | 'custom'
  theme_custom_id uuid references public.org_theme_presets(id), -- null si theme_mode != 'custom'
  density text not null default 'comfortable', -- 'compact' | 'comfortable' | 'spacious'
  pinned_modules jsonb not null default '[]'::jsonb, -- array de module_id (string[])
  widget_order jsonb not null default '[]'::jsonb, -- array ordenado de widget_id (string[])
  hidden_widgets jsonb not null default '[]'::jsonb, -- array de widget_id ocultos por el usuario
  background_overrides jsonb default null, -- ver §6, nivel de personalización de fondo (acotado)
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),

  constraint uq_user_vertical unique (user_id, vertical_slug),
  constraint chk_theme_mode check (theme_mode in ('light','dark','system','custom')),
  constraint chk_density check (density in ('compact','comfortable','spacious'))
);

create index idx_user_dashboard_prefs_user on public.user_dashboard_preferences(user_id);
```

**RLS**: el usuario solo puede leer/escribir su propia fila (`user_id = auth.uid()`). Los admins de org pueden leer (no escribir) preferencias agregadas solo para analytics, nunca para modificar preferencias individuales de otro usuario (privacidad).

### 1.2 Tabla `org_theme_presets` (nivel admin)

Define los presets de tema que un admin de organización/vertical pone a disposición de sus usuarios. Esta es la tabla que gobierna qué puede elegir el usuario en modo `theme_mode = 'custom'`.

```sql
create table if not exists public.org_theme_presets (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  vertical_slug text not null,
  name text not null, -- ej: "Corporativo Azul", "Alto contraste"
  tokens jsonb not null, -- { primary, secondary, surface, background, radius, font_scale, ... }
  is_default boolean not null default false,
  allow_user_override boolean not null default true, -- si false, el usuario NO puede elegir otro tema
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index uq_org_theme_default on public.org_theme_presets(org_id, vertical_slug)
  where is_default = true;
```

**RLS**: solo roles `admin`/`org_admin` pueden insertar/actualizar. Todos los usuarios de la org pueden hacer `select`.

### 1.3 Tabla `dashboard_module_registry` (catálogo, no por usuario)

Catálogo estático-ish de módulos/widgets disponibles por vertical, para no hardcodear IDs en el frontend y poder validar `pinned_modules`/`widget_order` contra algo real.

```sql
create table if not exists public.dashboard_module_registry (
  id text primary key, -- ej: 'kpi-ventas', 'alertas-stock'
  vertical_slug text not null,
  label text not null,
  default_pinned boolean not null default false,
  default_order int not null default 0,
  min_role text not null default 'user' -- 'user' | 'admin' | 'super_admin'
);
```

### 1.4 Resumen del modelo (campos clave pedidos)

| Campo | Tabla | Tipo | Quién lo setea |
|---|---|---|---|
| tema | `user_dashboard_preferences.theme_mode` + `theme_custom_id` | enum + FK | usuario (dentro de lo permitido por admin) |
| densidad | `density` | enum | usuario |
| módulos pineados | `pinned_modules` | jsonb array | usuario |
| orden de widgets | `widget_order` | jsonb array | usuario |
| presets de tema disponibles | `org_theme_presets` | tabla aparte | admin |
| catálogo de módulos | `dashboard_module_registry` | tabla aparte | admin/código |

---

## 2. Componentes UI a crear/tocar

> Verificado contra disco. Si algún file:line no existe exactamente, está marcado como **(a confirmar)** porque el repo puede haber cambiado entre la auditoría y el merge — correr `grep` antes de tocar.

### 2.1 Existentes a tocar

- **`app/admin/internal/settings/page.tsx`** *(a confirmar línea exacta — el archivo existe en esta ruta según estructura de Next.js app router)*: acá vive hoy la pantalla de settings internos de admin. Hay que agregar una nueva sección/tab **"Dashboard Theming"** dentro del layout de settings existente, siguiendo el patrón de tabs que ya usa esa pantalla (no crear una ruta nueva top-level, extender la existente).
- **`app/admin/internal/settings/layout.tsx`** *(a confirmar)*: si existe un layout con nav lateral de settings, agregar el link `Theming` al array de secciones de navegación.
- **`context/AuthContext.tsx`** *(a confirmar nombre exacto, puede ser `lib/context/AuthContext.tsx` o `contexts/AuthContext.tsx`)*: extender el contexto para exponer `dashboardPreferences` y `refreshDashboardPreferences()` junto al `user` actual, para que cualquier componente del dashboard pueda leer tema/densidad sin prop-drilling. **Importante**: NO mezclar lógica de auth con lógica de preferencias en el mismo provider si el contexto ya está sobrecargado — evaluar si conviene un `DashboardPreferencesProvider` separado que consuma `useAuth()` internamente (recomendado, ver §2.2).
- **Layout principal del dashboard** (buscar `app/dashboard/layout.tsx` o equivalente según vertical — a confirmar ruta exacta por vertical, puede estar duplicado por carpeta de vertical tipo `app/(retail)/dashboard/layout.tsx`): envolver con el nuevo `DashboardPreferencesProvider` y aplicar `data-theme={themeMode}` y `data-density={density}` en el elemento raíz (`<html>` o wrapper principal) para que el CSS tokens-based reaccione sin reflow.

### 2.2 Nuevos a crear

- **`lib/context/DashboardPreferencesContext.tsx`**: provider + hook `useDashboardPreferences()`. Expone `{ preferences, setTheme, setDensity, togglePinnedModule, reorderWidgets, isLoading, isSyncing }`. Consume `useAuth()` para obtener `user.id` y hace fetch/subscribe a `user_dashboard_preferences`.
- **`components/dashboard/ThemeEditor/`** (carpeta nueva):
  - `ThemeEditor.tsx`: componente compartido, recibe prop `mode: 'admin' | 'user'` que cambia qué controles se muestran (ver §4).
  - `ThemePresetPicker.tsx`: selector de preset (solo visible si `allow_user_override = true` en el preset default de la org).
  - `DensitySelector.tsx`: toggle de 3 estados (compact/comfortable/spacious).
  - `ModulePinner.tsx`: lista de módulos con checkbox de pineo + drag handle, usa `dashboard_module_registry` filtrado por `vertical_slug` del usuario actual.
  - `WidgetOrderList.tsx`: drag-and-drop (usar la misma librería de DnD ya instalada en el repo si existe — revisar `package.json` por `@dnd-kit/*` o `react-beautiful-dnd` antes de sumar una dependencia nueva).
- **`app/admin/internal/settings/theming/page.tsx`**: ruta nueva bajo settings, monta `<ThemeEditor mode="admin" />`. Gestiona `org_theme_presets` y `dashboard_module_registry` defaults.
- **`app/dashboard/settings/appearance/page.tsx`** (o la ruta equivalente de settings de usuario, a confirmar si ya existe una sección de "Mi cuenta"/"Preferencias"): monta `<ThemeEditor mode="user" />`.
- **`lib/api/dashboardPreferences.ts`**: capa de acceso a datos (ver §3), funciones `getPreferences`, `upsertPreferences`, `subscribeToPreferences`.
- **`lib/hooks/useThemeTokens.ts`**: hook que resuelve `theme_mode` + `theme_custom_id` → objeto de tokens CSS final, memoizado, para inyectar como CSS variables en runtime.

### 2.3 Acción previa obligatoria antes de codear

Antes de tocar `app/admin/internal/settings/*`, correr:

```
grep -rn "settings" app/admin/internal/ --include="*.tsx" -l
grep -rn "AuthContext" --include="*.tsx" --include="*.ts" .
```

para confirmar nombres de archivo y líneas reales, y evitar que esta spec quede desalineada del código al momento de implementar. Esta spec asume estructura estándar de Next.js App Router pero los nombres exactos **deben confirmarse en el PR de implementación**.

---

## 3. Persistencia: Supabase vs localStorage, y cache

### 3.1 Fuente de verdad: Supabase

`user_dashboard_preferences` en Supabase es la **fuente de verdad única**. Motivo: el usuario espera ver sus