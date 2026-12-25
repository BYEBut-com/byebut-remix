> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# PWA + Flutter Parallel Development — RESUMEN EJECUTIVO

**Fecha:** 2026-09-02
**Estado:** Guía Completa Lista para Implementación
**Responsable:** Development Team (3 streams: PWA, Flutter, Backend)

---

## 🎯 Objetivo

Desarrollar **en paralelo**:

- **PWA (Next.js)** → Dashboard web responsive para padres (2-3 semanas)
- **Flutter App** → App nativa iOS/Android (4-6 semanas)
- **Backend (Express)** → Server compartido (orchestration)

Ambos clientes contra **UN MISMO backend**. Backend es source of truth.

---

## 📋 Documentos Creados (Referencia Rápida)

| Documento               | Ruta                       | Qué contiene                                      |
| ----------------------- | -------------------------- | ------------------------------------------------- |
| **API_CONTRACT.md**     | \docs/API_CONTRACT.md\     | Todos los endpoints (request/response/errors)     |
| **SCAFFOLDS_SETUP.md**  | \docs/SCAFFOLDS_SETUP.md\  | Estructura carpetas + setup inicial + código base |
| **DEPLOYMENT_GUIDE.md** | \docs/DEPLOYMENT_GUIDE.md\ | Cómo deployar en Vercel, Play Store, App Store    |

**ACCIÓN:** Leer estos en orden para entender la arquitectura completa.

---

## 🏗️ Arquitectura en 1 minuto

\\\
┌─────────────────┐ ┌─────────────────┐
│ PWA (PWA) │ │ Flutter (iOS) │
│ Next.js 14 │ │ + Android │
│ Tailwind │ │ Native │
│ Vercel Deploy │ │ App Store │
└────────┬────────┘ └────────┬────────┘
│ │
└────────────┬──────────────┘
│ (HTTP/JSON)
┌────────────▼──────────────┐
│ Backend Express (3002) │
│ Supabase Auth + DB │
│ Railway Deploy │
└────────────┬──────────────┘
│ (SQL Queries)
┌────────────▼──────────────┐
│ Supabase Postgres + RLS │
│ Redis (cache) │
└────────────────────────────┘
\\\

**Nota:** Device Agent (Python) NO entra en este flujo (es para el niño/laptop).

---

## 👥 Teams y Responsabilidades

### Team A — PWA (Web)

**Lead:** 1-2 devs (Next.js + TypeScript)

- Crear \yebut-pwa/\ desde zero
- Login/Register + Dashboard
- Conectar a Backend Express
- Deploy en Vercel (automático desde main)
- Timeline: Semana 1-3

### Team B — Flutter (Mobile)

**Lead:** 1-2 devs (Flutter/Dart)

- Crear \yebut_app/\ desde zero
- Mismos flujos que PWA (pero en Dart)
- Conectar a Backend Express
- Deploy Play Store + App Store
- Timeline: Semana 1-6 (con review times)

### Team C — Backend (Orchestration)

**Lead:** 1-2 devs (Express/TypeScript)

- Exponer endpoints del API_CONTRACT
- Validar requests con Zod
- Auth (User JWT + Device JWT)
- RLS en Supabase
- Timeline: Semana 1-2 (core endpoints)

---

## 🔄 Sincronización Entre Teams

### Reunión Daily (15 min)

\\\
Lunes-Viernes 10:00 AM

1. ¿Alguien bloqueado por Backend?
2. ¿API_CONTRACT cambió?
3. ¿Algún error en ambos clientes?
4. ¿Qué se completa hoy?
   \\\

### Artefacto Compartido

**docs/API_CONTRACT.md** es LAW:

- Cambios requieren aprobación de todos
- No mergear si rompe contrato
- Update en mismo commit

### Git Flow

\\\ash

# Ramas por team

feature/pwa-dashboard (Team A)
feature/flutter-auth (Team B)
feature/backend-devices (Team C)

#

1. API_CONTRACT.md aprobado por todos
2. Tests en verde
3. No rompe contratos previos
   \\\

---

## 📅 Timeline Sugerido

| Semana | PWA                        | Flutter                       | Backend                  |
| ------ | -------------------------- | ----------------------------- | ------------------------ |
| **1**  | Setup Next.js + auth UI    | Setup Flutter + auth UI       | Exponer /auth + /devices |
| **2**  | Dashboard + devices list   | Dashboard screens             | /dashboard endpoints     |
| **3**  | Alerts + responsive design | Push notifications            | Real-time WebSocket      |
| **4**  | Testing + Lighthouse       | Testing + Testflight beta     | Monitoring setup         |
| **5**  | Vercel deploy              | Play Store submission         | —                        |
| **6**  | —                          | App Store submission + review | —                        |

---

## 🚀 Primeros Pasos (HOY)

### 1. Backend Team

\\\ash

# Leer docs/API_CONTRACT.md

# Crear endpoints en server/routes/

- POST /auth/signup
- POST /auth/login
- POST /devices/register
- POST /devices/heartbeat
- GET /dashboard/summary

# Validar con Zod (ver SCAFFOLDS_SETUP.md)

# Pushear a branch feature/backend-endpoints

\\\

### 2. PWA Team

\\\ash

# Leer docs/SCAFFOLDS_SETUP.md (sección A)

# npx create-next-app byebut-pwa

# npm install axios zustand @supabase/ssr

# Crear lib/api/client.ts (ver SCAFFOLDS_SETUP.md)

# Pushear a branch feature/pwa-dashboard

\\\

### 3. Flutter Team

\\\ash

# Leer docs/SCAFFOLDS_SETUP.md (sección B)

# flutter create byebut_app

# flutter pub add dio flutter_secure_storage provider

# Crear lib/services/api_service.dart (ver SCAFFOLDS_SETUP.md)

# Pushear a branch feature/flutter-auth

\\\

### 4. Sync

\\\ash

# Primer daily (mañana a esta hora)

# Todos leen API_CONTRACT.md

# Validar que Backend endpoints matchean

# Decidir orden de implementación

\\\

---

## ✅ Checklist Antes de Launch

### Backend

- [ ] Todos los 15 endpoints en API_CONTRACT.md están mounted
- [ ] Auth JWT funciona (User + Device tokens)
- [ ] RLS policies en Supabase activas
- [ ] Tests unitarios en verde
- [ ] Rate limiting activado
- [ ] Logs estructurados

### PWA

- [ ] Login/Register funciona
- [ ] Dashboard carga desde /dashboard/summary
- [ ] Responsive (mobile/tablet/desktop OK)
- [ ] Lighthouse score > 90
- [ ] PWA installable (app en home screen)
- [ ] HTTPS everywhere

### Flutter

- [ ] Login/Register funciona
- [ ] Mismo flujo que PWA
- [ ] Offline mode (al menos caché básico)
- [ ] Push notifications funciona
- [ ] Testflight > 10 beta testers
- [ ] App Store & Play Store listings completos

---

## 🔗 Links Importantes

- **Documentación oficial:**
  - API_CONTRACT.md → Todos los endpoints
  - SCAFFOLDS_SETUP.md → Setup inicial por plataforma
  - DEPLOYMENT_GUIDE.md → Cómo deployar

- **Repos:**
  - PWA: \yebut-pwa/\ (nuevo)
  - Flutter: \yebut_app/\ (nuevo)
  - Backend: \server/\ (existente, expandir)

- **Plataformas Deploy:**
  - PWA: Vercel ([https://byebut-pwa.vercel.app](https://byebut-pwa.vercel.app))
  - Backend: Railway ([https://api.byebut.com](https://api.byebut.com))
  - Flutter: Play Store + App Store

---

## ⚠️ Riesgos & Mitigación

| Riesgo                       | Impacto | Mitigación                       |
| ---------------------------- | ------- | -------------------------------- |
| API_CONTRACT cambia sin sync | Alto    | Daily meeting + 1 aprobador      |
| Flutter review tarda 72h     | Medio   | Testflight desde semana 2        |
| Backend sin RLS → data leak  | Crítico | RLS activa desde día 1           |
| Versiones desincronizadas    | Bajo    | Git tags después de cada release |

---

## 💬 Preguntas Frecuentes

**Q: ¿Cómo empezamos si el backend no está listo?**
A: Teams PWA + Flutter usan mocks inicialmente. SCAFFOLDS_SETUP.md tiene ejemplos.

**Q: ¿Flutter necesita iOS + Android o solo Android?**
A: Ambos. App Store + Play Store para máximo reach.

**Q: ¿Cuánto tiempo para ir a producción?**
A: PWA: 3 semanas. Flutter: 5-6 semanas (review delays). Backend: 2 semanas.

**Q: ¿El Device Agent (Python) interfiere?**
A: No. Python corre en laptop del niño. Este flujo es para PADRE (PWA + Flutter).

---

## 📞 Punto de Contacto

**Cualquier duda sobre arquitectura:**

- Leer docs/API_CONTRACT.md primero
- Luego leer docs/SCAFFOLDS_SETUP.md
- Si sigue sin estar claro → Daily meeting

**Mergear a main solo si:**

- API_CONTRACT.md validado por todos
- Tests en verde
- Code review aprobado

---

**Próximo paso:** Reunión mañana para kick-off. Todos han leído los 3 documentos.
