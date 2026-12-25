> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# ✅ LAUNCH CHECKLIST — PWA + Flutter + Backend

**Propósito:** Verificación antes de ir a producción
**Frecuencia:** Una vez por fase (semana 2, 5, 6)
**Responsables:** Tech Leads

---

## Phase 1 — Auth + Login (Fin Semana 2)

### Backend Checklist

- [ ] POST /auth/signup → validado con Zod
- [ ] POST /auth/login → devuelve JWT válido
- [ ] JWT firmado con JWT_SECRET
- [ ] Expire time = 1 hora (user) / 24 horas (device)
- [ ] Refresh endpoint funciona
- [ ] Error handling: 401, 400, 500 devuelven formato correcto
- [ ] RLS policy: user solo ve SUS datos
- [ ] CORS activo para PWA + Flutter
- [ ] Rate limiting en /auth/login (máx 5 intentos/min)
- [ ] Logs: cada login loguea (para auditoría)

### PWA Checklist

- [ ] Login page renders
- [ ] Conexión a backend en POST /auth/login
- [ ] JWT se guarda en localStorage
- [ ] Interceptor axios agrega Authorization header
- [ ] Login error muestra mensaje (no crash)
- [ ] Logout borra JWT
- [ ] Redirect a dashboard post-login funciona
- [ ] Responsive en mobile (iPhone SE)
- [ ] HTTPS en dev (self-signed OK)

### Flutter Checklist

- [ ] Login screen renders (Dart)
- [ ] Conexión a backend en POST /auth/login
- [ ] JWT se guarda en flutter_secure_storage
- [ ] Dio interceptor agrega Authorization header
- [ ] Login error muestra snackbar
- [ ] Logout borra JWT
- [ ] Navigation a dashboard funciona
- [ ] Android APK builds sin error
- [ ] iOS app builds sin error (simulator OK)

### Integration Test

- [ ] PWA login → backend /auth/login → JWT
- [ ] Flutter login → backend /auth/login → JWT
- [ ] Ambos usan el MISMO endpoint
- [ ] Ambos reciben MISMO JWT format
- [ ] Refresh token funciona en ambos

---

## Phase 2 — Dashboard (Fin Semana 3)

- [ ] GET /dashboard/summary → devuelve { children_count, devices_online, alerts_pending }
- [ ] GET /devices → lista todos los devices del user
- [ ] GET /devices/:id → detalles de 1 device
- [ ] POST /devices/register → crea device, devuelve Device JWT
- [ ] POST /devices/heartbeat → valida Device JWT, actualiza last_heartbeat
- [ ] RLS: user solo ve devices de su user_id
- [ ] Pagination en GET /devices (limit, offset)
- [ ] Sorting en GET /devices (by created_at, status, name)
- [ ] Filtering: status=online | offline | all
- [ ] Tests: 5+ unit tests en routes

- [ ] Dashboard page carga
- [ ] GET /dashboard/summary funciona
- [ ] Muestra: children_count, devices_online, alerts_pending
- [ ] GET /devices lista devices en tabla
- [ ] Tabla: device_name, device_type, status, last_heartbeat
- [ ] Responsive: funciona en 320px (mobile)
- [ ] Lighthouse > 90
- [ ] Accessibility: WCAG AA (h1, labels, alt text)

- [ ] Dashboard screen carga
- [ ] GET /dashboard/summary funciona
- [ ] Muestra datos en cards (Material Design)
- [ ] GET /devices lista devices en ListView
- [ ] Device card: nombre, tipo, estado, último heartbeat
- [ ] Pull to refresh funciona
- [ ] Offline mode: caché local de devices
- [ ] Error handling: muestra error message si backend down

- [ ] PWA y Flutter muestran MISMOS datos
- [ ] Backend order: creado device → ambos clientes lo ven
- [ ] Backend delete device → ambos clientes actualiza
- [ ] Backend status change → ambos clientes refleja

---

## Phase 3 — Alerts + Real-time (Fin Semana 4)

- [ ] GET /dashboard/alerts → lista alertas
- [ ] POST /dashboard/alerts/:id/acknowledge → marca como read
- [ ] Websocket /ws → conexión real-time abierta
- [ ] Alerts enviadas vía WS sin latency
- [ ] Rust sidecar funcionando
- [ ] Auth: Websocket valida Device JWT
- [ ] Error: desconexión automática en JWT expirado
- [ ] Tests: reconnection logic
- [ ] Load: 100 concurrent WS connections OK

- [ ] Alerts page carga
- [ ] GET /dashboard/alerts lista alertas
- [ ] Alerta: tipo, severity, mensaje, timestamp
- [ ] Click acknowledge → POST backend
- [ ] WS connection: badge de nuevas alertas actualiza en tiempo real
- [ ] Reconnection automática si WS drops
- [ ] Badge muestra count (rojo si > 0)

- [ ] Alerts screen funciona
- [ ] GET /dashboard/alerts lista alertas
- [ ] WS connection: escucha alertas nuevas
- [ ] Push notification: alert trigger → notificación local
- [ ] Click notification → abre Alert detail
- [ ] Badge en ícono (iOS) + numero (Android)

- [ ] Device agent envía alert vía API
- [ ] Backend registra en DB
- [ ] Rust sidecar emite WS event
- [ ] PWA y Flutter reciben notificación en < 2s
- [ ] Ambos muestran alerta con detalles

---

## Phase 4 — Testing + Performance (Fin Semana 5)

### Backend

- [ ] Unit tests: 80%+ coverage
- [ ] E2E tests: 3+ critical paths (auth, devices, alerts)
- [ ] Load test: 100 req/s = latency < 100ms
- [ ] Lighthouse metrics: Core Web Vitals verde
- [ ] Security scan: OWASP ZAP 0 críticos

### PWA

- [ ] E2E tests: Playwright 3+ flows (login, view dashboard, acknowledge alert)
- [ ] Lighthouse: 90+ (Performance, Accessibility, Best Practices, SEO)
- [ ] Mobile test: iPhone 12, Pixel 5 (responsive OK)
- [ ] Accessibility: axe-core scan 0 violations
- [ ] Bundle size: JS < 200KB (gzip)

### Flutter

- [ ] Unit tests: 5+ (API service, auth logic)
- [ ] Widget tests: LoginScreen, DashboardScreen
- [ ] Integration tests: Detox 2+ critical paths
- [ ] Performance: app start < 2s
- [ ] APK size: < 60 MB

---

## Phase 5 — Deployment Prep (Fin Semana 5)

- [ ] Railway env vars completadas
- [ ] DATABASE_URL, JWT_SECRET, DEVICE_JWT_SECRET = configurados
- [ ] Health check endpoint: GET /health → { status: ok }
- [ ] Logs en production (winston/pino)
- [ ] Monitoring: Datadog/Sentry conectado
- [ ] Backup: Supabase backups enabled
- [ ] SSL: https:// en Railway
- [ ] Test: curl [https://api.byebut.com/health](https://api.byebut.com/health)

- [ ] Vercel project creado
- [ ] GitHub conectado (auto-deploy en push main)
- [ ] .env vars: NEXT_PUBLIC_API_URL, Supabase keys
- [ ] Build: npm run build sin errores
- [ ] PWA manifest.json: configurado
- [ ] Service worker: offline mode funciona
- [ ] Test: [https://byebut-pwa.vercel.app](https://byebut-pwa.vercel.app) accesible

- [ ] Play Store account creado
- [ ] App Store account creado (si iOS)
- [ ] App signing keys generadas (Android)
- [ ] iOS certificates + provisioning profiles (macOS)
- [ ] App privacy policy página está lista
- [ ] Screenshots para store listings
- [ ] Descripción de app + keywords SEO
- [ ] Version code = 1, version name = 1.0.0

---

## Phase 6 — Production Launch (Semana 6)

### Pre-Launch (24h antes)

- [ ] Todos los tests en VERDE
- [ ] Load test: 500 req/s = latency < 200ms
- [ ] Backup de Supabase hecho
- [ ] Rollback plan documentado
- [ ] Support team briefed
- [ ] Comunicación a beta testers

### Launch Day

- [ ] Deploy backend en Railway (main → prod)
- [ ] Deploy PWA en Vercel (main → [https://byebut-pwa.vercel.app](https://byebut-pwa.vercel.app))
- [ ] Flutter: Envía APK/IPA a Play Store + App Store
- [ ] Monitorea dashboards: Datadog, Railway logs, error tracking
- [ ] Beta testers reportan issues

### Post-Launch (48h)

- [ ] PWA: Lighthouse = verde
- [ ] Backend: zero 5xx errors en últimas 24h
- [ ] Flutter: App Store review pending/approved
- [ ] Usuarios: 0 login issues (monitorea auth logs)
- [ ] Performance: p95 latency < 200ms

---

## ✅ Sign-Off Criteria

| Phase          | Backend          | PWA               | Flutter          | Go/No-Go |
| -------------- | ---------------- | ----------------- | ---------------- | -------- |
| 1 (Auth)       | Tests ✅         | UI ✅             | UI ✅            | GO       |
| 2 (Dashboard)  | 5 endpoints ✅   | Responsive ✅     | Material ✅      | GO       |
| 3 (Alerts)     | WS ✅            | Badge ✅          | Notifications ✅ | GO       |
| 4 (Testing)    | Coverage 80% ✅  | Lighthouse 90+ ✅ | E2E ✅           | GO       |
| 5 (Deployment) | Railway ready ✅ | Vercel ready ✅   | Store ready ✅   | GO       |
| 6 (Production) | Live ✅          | Live ✅           | Store review     | LAUNCH   |

---

## 🚨 Failure Criteria (Stop & Fix)

| Issue                                 | Severity    | Action                      |
| ------------------------------------- | ----------- | --------------------------- |
| Backend 401 en auth login             | 🔴 CRITICAL | Stop → fix en dev → re-test |
| RLS policy bypass (user ve otro user) | 🔴 CRITICAL | Stop → security audit → fix |
| Lighthouse < 60 (PWA)                 | 🟠 HIGH     | Stop → optimization sprint  |
| Flutter APK size > 100MB              | 🟠 HIGH     | Stop → dependency audit     |
| Load test: p95 > 1s                   | 🟠 HIGH     | Stop → db query tuning      |
| Any 500 error en API                  | 🟠 HIGH     | Stop → fix → redeploy       |

---

## 📋 Sign-Off

| Role            | Name        | Approval | Date   | Notes |
| --------------- | ----------- | -------- | ------ | ----- |
| Backend Lead    | ___________ | [ ]      | ______ |       |
| PWA Lead        | ___________ | [ ]      | ______ |       |
| Flutter Lead    | ___________ | [ ]      | ______ |       |
| Tech Lead       | ___________ | [ ]      | ______ |       |
| Product Manager | ___________ | [ ]      | ______ |       |

---

**Date Completed:** __________
**Ready for Launch:** [ ] YES [ ] NO

**If NO, blocker:** ___________________________________________________________
