# 🚀 FASE 4 ORCHESTRATION: PWA + i18n + Account Types

**Rama**: \eature/pwa-i18n-phase4\  
**Duración Estimada**: 2-3 semanas (trabajo paralelo)  
**Inicio**: 2026-09-01 HOY  
**Objetivo**: Completar todas las features Phase 4 sin depender de migraciones

---

## 📊 Overview de Tareas

Total: **20 tareas principales** organizadas en **5 ondas**:

| Onda | Tema                          | Duración | Tareas               |
| ---- | ----------------------------- | -------- | -------------------- |
| 1    | PWA + i18n Infrastructure     | 5 días   | 4.1-4.4              |
| 2    | Account Types Específicos     | 5 días   | 4.7-4.11             |
| 3    | Subscription + A11y + Billing | 5 días   | 4.12-4.13, 4.14-4.20 |
| 4    | Performance Optimization      | 4 días   | 4.21-4.25            |
| 5    | Data + Misc Features          | 4 días   | 4.30-4.36            |

**Total de horas**: ~150-180 horas (3-4 semanas a tiempo completo)

---

## 🎯 ONDA 1: PWA + i18n Infrastructure (Semana 1)

### [4.1] PWA Manifest (1 día)

**Archivo**: \landing-next/app/manifest.ts\

Crear manifest con Next.js 14 metadata:

- Íconos: 72x72, 96x96, 128x128, 192x192, 512x512 (PNG)
- Shortcuts: dashboard, carbon, marketplace, add-device
- Display: standalone
- Theme colors: del design token
- Verify: \
  pm run build\ y Lighthouse muestra "installable"

### [4.2] Service Worker Básico (1.5 días)

**Archivo**: \landing-next/public/service-worker.js\

Implementar estrategias:

- **Install**: Precache assets críticos (HTML, CSS, JS core)
- **Fetch**:
  - API calls: network-first (10s timeout → cache fallback)
  - Assets: cache-first (JS, CSS, images)
  - HTML: network-first
- **Offline**: Mostrar página offline si no hay conexión
- Verify: Abrir DevTools → Application → Service Workers, desactivar red, recargar

### [4.3] i18n Setup Infraestructura (1.5 días)

**Libería**: \
ext-intl\ (recomendado para Next.js 14)

Archivos:

- \landing-next/i18n/en.json\ - English (fallback)
- \landing-next/i18n/es.json\ - Español
- \landing-next/i18n/pt.json\ - Português

Configuración:

- Middleware para detectar locale de URL (/en/..., /es/..., /pt/...)
- Persistencia de locale en localStorage
- Fallback a EN si traducción falta
- Verify: Cambiar URL locale, recargar, verificar idioma persiste

### [4.4] Traducir Core Components (2 días)

**Componentes**: Dashboard shell + auth pages

Extraer strings:

- Botones: "Login", "Register", "Logout", "Settings", etc.
- Labels: "Email", "Password", "Device Name", etc.
- Error messages: "Invalid email", "Password too short", etc.
- Widget titles: "Device Status", "Screen Time", "Carbon Saved", etc.

Traducir a 3 idiomas (es, pt son prioritarios en Latinoamérica).

---

## 🎯 ONDA 2: Account Types Específicos (Semana 1.5)

### [4.7] Family Account Features (2 días)

**Rutas**: \landing-next/app/(dashboard)/family/\

Páginas:

- \/family/children/page.tsx\ - List de hijos con botón "Add Child"
- Modal: Crear hijo con age-based presets (si aplica)
- Screen time limits: Slider UI + save

Componentes:

- \ChildrenList.tsx\ - Tabla con hijos
- \AddChildModal.tsx\ - Form para agregar
- \ScreenTimeLimits.tsx\ - Settings por hijo

### [4.8] Enterprise Account Features (1.5 días)

**Rutas**: \landing-next/app/(dashboard)/enterprise/\

Páginas:

- \/enterprise/employees/page.tsx\ - List de employees
- \/enterprise/departments/page.tsx\ - Departments (opcional)
- Analytics stub: screen time by employee

Verificación: Acceso restringido a managers/admins

### [4.9] School Account Features (1.5 días)

**Rutas**: \landing-next/app/(dashboard)/school/\

Páginas:

- \/school/students/page.tsx\ - List de estudiantes
- \/school/classrooms/page.tsx\ - Classrooms
- Device usage by classroom: tabla simple

Verificación: Acceso restringido a teachers/staff

### [4.10] Government Account Features (1 día)

**Rutas**: \landing-next/app/(dashboard)/government/\

Página:

- \/government/institutions/page.tsx\ - Instituciones
- Kiosk device monitoring: status badge

### [4.11] Dynamic Navigation (1 día)

**Archivo**: \landing-next/app/(dashboard)/layout.tsx\

Lógica:

- Leer \ccount_type\ del usuario
- Renderizar nav items según tipo:
  - Family: "Children", "Challenges"
  - Enterprise: "Employees", "Departments"
  - School: "Students", "Classrooms"
  - Government: "Institutions"
- Route guards: 404 si acceso a página no permitida

---

## 🎯 ONDA 3: Subscription + Accessibility (Semana 2)

### [4.12] Subscription Tier Enforcement (1.5 días)

**Archivo**: \server/middleware/subscriptionTier.ts\

Middleware que chequea:

- Device limit: free=5, basic=20, premium=100, enterprise=unlimited
- Member limit: free=3, basic=10, premium=50, enterprise=unlimited
- Feature flags por tier (si aplica)

Endpoints a proteger:

- \POST /api/accounts/:id/members\ - Add member
- \POST /api/devices/register\ - Add device

Respuesta si límite excedido: 403 + mensaje "Upgrade to add more"

### [4.13] Billing Page (1.5 días)

**Ruta**: \landing-next/app/(dashboard)/settings/billing/page.tsx\

Componentes:

- Current tier card (con ícon, precio, features)
- Usage card (X/5 devices, Y/3 members)
- Upgrade button (si no es enterprise)
- Subscription status badge (Active/Cancelled/Trial/Expired)

Si expirado: mostrar warning banner en dashboard

### [4.14-4.16] Internationalization Complete (3 días)

**Ya completado en Onda 1.4 (traducción de core)**

Tareas adicionales aquí:

- Traducir todas las páginas nuevas (family, enterprise, school, government, billing)
- Formato de fechas con date-fns locale
- Formato de números/currency por locale

### [4.17-4.20] Accessibility WCAG AA (3 días)

**[4.17]** Keyboard Navigation (1 día)

- Tab: navegar por todos elementos interactivos
- Enter/Space: activar botones
- Escape: cerrar modals
- Arrow keys: navegar listas (si aplica)
- Skip navigation link en header

**[4.18]** ARIA Labels (1 día)

- Todo icon tiene aria-label
- Inputs tienen labels asociadas
- Live regions para updates dinámica
- Semantic HTML (nav, main, article, aside, section)

**[4.19]** Color Contrast (0.5 días)

- Audit con axe DevTools
- Text: 4.5:1 (normal), 3:1 (large)
- Focus indicators: visible 3:1 contrast
- Run: \
  pm run lint\ (si hay plugin de a11y)

**[4.20]** Media Captions (0.5 días)

- Si hay video: agregar captions
- Alt text en imágenes (usando \
  ext/image alt\ prop)

---

## 🎯 ONDA 4: Performance (Semana 2.5)

### [4.21] Code Splitting + Lazy Loading (1 día)

**Archivo**: Actualizar componentes que importan recharts, heavy libs

` ypescript
// Antes
import { LineChart } from 'recharts';

// Después
const LineChart = dynamic(() => import('recharts').then(m => m.LineChart), {
loading: () => <Skeleton height={300} />,
ssr: false
});
`

Targets:

- Widgets bajo fold: lazy load
- Recharts: dynamic import
- Heavy modals: dynamic import
- Verify: \
  pm run build\ → bundle <200KB initial

### [4.22] Image + Font Optimization (1 día)

- Next.js Image component en todas imágenes
- Convertir PNGs a WebP (o usar \srcSet\ automático de Next.js)
- Self-host fonts (si están en repo)
- \ont-display: swap\ en CSS

### [4.23] API Response Caching (1 día)

**Backend** (\server/services/cacheService.ts\):

Ya está parcialmente hecho (Redis configured), agregar:

- \GET /api/dashboard/config\: Redis TTL 15min
- \GET /api/devices/list\: Redis TTL 30s
- \GET /api/carbon/stats\: Redis TTL 5min
- Cache invalidation on mutations

Verify: Check Redis key counts post-deployment

### [4.24] Database Query Optimization (1 día)

**Archivo**: \supabase/migrations/20260901000007_performance_indexes.sql\

Agregar indexes si no existen:

- \ccounts(user_id, created_at DESC)\
- \devices_unified(account_id, status)\
- \carbon_logs(account_id, created_at DESC)\
- \ccount_members(account_id, user_id)\

Verify: \EXPLAIN ANALYZE\ en queries críticas → <100ms

### [4.25] Web Vitals Monitoring (1 día)

**Archivo**: \landing-next/lib/analytics/vitals.ts\

` ypescript
import { getCLS, getFID, getFCP, getLCP, getTTFB } from 'web-vitals';

export function reportWebVitals(metric: NextWebVitalsMetric) {
fetch('/api/analytics/vitals', {
method: 'POST',
body: JSON.stringify(metric),
});
}
`

Backend endpoint: \POST /api/analytics/vitals\

Verify: Lighthouse score 90+ en todas páginas principales

---

## 🎯 ONDA 5: Data + Misc (Semana 3)

### [4.30] Data Export (1.5 días)

**Endpoint**: \POST /api/export/request\

Lógica:

1. Generar JSON con todos datos del account
2. Incluir: accounts, members, devices, carbon, NFTs, eco_points, challenges
3. Guardar en \/tmp/\ (o S3)
4. Generar link con 24h expiry
5. Enviar email con link

### [4.31] Audit Logging (1 día)

**Tabla**: \udit_logs\ (ya debería existir de P0 fixes)

Log events:

- \member_added\ - Admin agrega miembro
- \device_registered\ - Device registrado
- \subscription_changed\ - Plan actualizado
- \data_exported\ - Datos exportados
- \ccount_deleted\ - Cuenta deletrada

### [4.32] GDPR Data Deletion (1 día)

**Endpoint**: \DELETE /api/accounts/:id\

Flujo:

1. Log deletion en audit_logs ANTES de deletear
2. Cascade delete: all related records
3. Send confirmation email
4. Verify: Account y relaciones desaparecen

### [4.33-4.34] Widget Marketplace (opcional, 2 días si tiempo)

**Tabla**: \widget_marketplace\ con metadatos

Página: \(dashboard)/settings/widgets/marketplace/page.tsx\

Features:

- Browse widgets
- Filter by category
- Install widget (agregar a \vailable_widgets\ JSONB)
- Tier limits: free=5, basic=10, premium=unlimited

### [4.35-4.36] Analytics Dashboard (opcional, 2 días si tiempo)

**Página**: \(dashboard)/analytics/page.tsx\

Charts:

- Screen time trends (recharts LineChart)
- Device usage distribution (PieChart)
- Carbon trends (AreaChart)

Filters:

- Date range: 7d, 30d, 90d, 1y, custom
- Anomaly highlighting

---

## 🔄 COORDINACIÓN Y MERGING

### Merge Timeline

`
Lunes (Día 1):
├─ 4.1-4.4: PWA + i18n setup (ONDA 1)
└─ Commit: "feat: pwa manifest and i18n infrastructure"

Miércoles (Día 3):
├─ 4.7-4.11: Account types (ONDA 2)
└─ Commit: "feat: account type specific features"

Viernes (Día 5):
├─ 4.12-4.20: Subscription + A11y (ONDA 3)
└─ Commit: "feat: subscription tiers and wcag compliance"

Siguiente lunes (Día 8):
├─ 4.21-4.25: Performance (ONDA 4)
└─ Commit: "perf: optimize bundle, cache, web vitals"

Viernes (Día 12):
├─ 4.30-4.36: Data + Misc (ONDA 5)
└─ Commit: "feat: data export, audit logging, gdpr deletion"

Martes (Día 15):
├─ feature/pwa-i18n-phase4 → PR a main
└─ Code review + tests
`

### Testing por Onda

**Onda 1**: Lighthouse, PWA audit, i18n keys coverage
**Onda 2**: Role-based access, account type routing
**Onda 3**: Tier enforcement (limits), WCAG compliance (axe)
**Onda 4**: Bundle analyzer, cache hit rates, Web Vitals
**Onda 5**: Data export completeness, audit logs, deletion verification

---

## 📦 Entregables Finales

✅ PWA completa (installable, offline-first)
✅ i18n en 3 idiomas (en, es, pt)
✅ Account types funcionando (Family, Enterprise, School, Government)
✅ Subscription tiers enforced
✅ WCAG 2.1 AA compliant
✅ Performance: <200KB bundle, 90+ Lighthouse
✅ Data export + GDPR deletion

---

**¿Confirmas que avanzamos con este plan? 🚀**
