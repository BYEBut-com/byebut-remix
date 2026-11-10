# Dashboard Consolidation Analysis — 2026-11-10

## Estado verificado en disco

Existen **dos árboles de dashboard paralelos** en `landing-next/src/app/`:

### A) `src/app/dashboard/` — árbol legacy (30+ secciones) — CANÓNICO DE HECHO

- Secciones: agent, agent-tasks, ai, automation, billing, carbon, casino, debt-technical, devices, enterprise, esg, esg-certificates, family, government, healthcare, ide, kyc, marketing, marketplace, monitoring, my-apps, nft, office, org-admin, predictions, referrals, retail, school, settings, subagent-executor, swarm-intelligence, ui-optimization, video-studio, wallet, zkp
- **Toda la navegación interna apunta acá** (`/dashboard/billing`, `/dashboard/settings`, `/dashboard/enterprise`, etc. — 26+ archivos linkean)
- Layout con auth Supabase — **tenía bypass `DISABLE_AUTH` que abría el dashboard en producción** → fixeado hoy (solo `NODE_ENV=development` bypasea)

### B) `src/app/(dashboard)/` — route group nuevo (6 páginas) — shell de segmentos

- Route group (no agrega segmento URL): `/`, `/family/{children,challenges}`, `/enterprise/{employees,departments}`, `/school/{students,classrooms}`, `/marketplace`, `/marketplace/collection`, `/carbon`
- Auth correcta (Supabase SSR + redirect)
- README propio: "unified platform dashboard" — es la versión nueva por segmentos (familia/empresa/escuela), alineada con la estrategia EdTech
- Usa `DashboardShell` + `WidgetGrid` + `InnovationHubPanel`

### C) Colisiones detectadas

- `(dashboard)/page.tsx` → resuelve a `/` — compite con `src/app/page.tsx` (landing). Next.js build pasa (205 páginas), pero **cuál gana en runtime hay que verificarlo en dev server** — posible landing dashboard para usuarios logueados vs visitante.
- `(dashboard)/family/*` → `/family/children` etc. NO colisiona con `src/app/family/page.tsx` (solo existe `/family`, no subrutas) — conviven pero es confuso: la misma feature "children" vive en `/dashboard/family` (legacy) y `/family/children` (nuevo).

## Recomendación de consolidación

1. **Canónico para usuarios**: `dashboard/` legacy tree — es lo que la navegación usa. Migrar features faltantes, no borrar.
2. **Canónico para segmentos**: `(dashboard)/` group — es la base de la estrategia familia/escuela/empresa. Las subrutas de segmento deberían redirigir o migrarse a `/dashboard/{segment}/...` para una sola URL space.
3. **Acción concreta propuesta**:
   - Unificar URLs de segmento bajo `/dashboard/`: `/dashboard/family/children` debe ser UNA página, no dos.
   - Decidir si `(dashboard)/page.tsx` (overview con WidgetGrid) reemplaza al legacy `dashboard/page.tsx` — comparar features y elegir.
   - Auditar las 30+ secciones legacy: cuáles están linkadas y vivas vs huérfanas.
4. **Riesgo**: borrar árboles sin mapa de imports rompe la app — la consolidación real requiere inventario de qué página usa qué componente antes de mover.

## Fix aplicado hoy

- `dashboard/layout.tsx`: auth bypass restringido a `NODE_ENV=development` únicamente.

## Pendiente

- Correr dev server y verificar qué responde `/` (¿landing o dashboard?) y `/family/children` vs `/dashboard/family`.
- Inventario de componentes compartidos entre ambos árboles.
