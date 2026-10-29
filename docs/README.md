# ByeBut Documentation — Índice Maestro

**Última actualización:** 24 de Agosto, 2026
**Estructura:** Consolidada y organizada con documentación de FASE 3 y FASE 4

---

## 🚀 Quick Start por Rol

### 👨‍💼 **Para CEO / Founder**

````text
1. docs/phases/fase-4-bajos-completa.md     (5 min) - Últimas capacidades enterprise
2. docs/AUDITORIA_PROMESAS_VS_REALIDAD_AGOSTO_2026.md  (10 min) - Estado actual
3. docs/ANALISIS_ORGANIZACION_UMENTACION_AGOSTO_2026.md  (5 min) - Organización

```text
### 👨‍💻 **Para Dev Lead / Engineering**

```text
1. AGENTS.md                            (10 min) - Guía rápida de desarrollo
2. docs/phases/fase-3-medios-completa.md  (10 min) - FASE 3 implementación
3. docs/phases/fase-4-bajos-completa.md   (15 min) - FASE 4 implementación
4. architecture/                         (20 min) - Arquitectura técnica

```text
### 🛡️ **Para Legal / Compliance**

```text
1. security/                             (30 min) - Estado de seguridad
2. legal/RoPA.md + DPIA.md              (15 min) - GDPR docs
3. docs/AUDITORIA_PROMESAS_VS_REALIDAD_AGOSTO_2026.md  (10 min) - Gaps y riesgos

```text
### 📊 **Para Product / Marketing**

```text
1. docs/phases/fase-4-bajos-completa.md   (10 min) - Nuevas capacidades AI/ML
2. docs/ANALISIS_ESTRATEGICO_SEGMENTOS.md  (15 min) - Estrategia de segmentos

```text
---

## 📁 Estructura de Carpetas

### 🔍 **phases/** — Documentación por fases (NUEVO)

```fase-2-altos-completa.md       ⭐ FASE 2: Security, Redis, Loki, MFA
fase-3-medios-completa.md      ⭐ FASE 3: Dashboard, Backup, Cookies, Tests
fase-4-bajos-completa.md        ⭐ FASE 4: Geo-routing, Monitoring, AI/ML

```text
**Propósito:** Documentación detallada de implementación de cada fase.

### 🔍 **audit/** — Auditoría, decisiones, roadmap

```00-index.md                    ⭐ COMIENZA AQUÍ
01-detailed-audit.md
02-executive-summary.md
03-investor-version.md
04-risks-mitigation.md
05-immediate-actions.md
audit-archive-deprecated/      (auditorías antiguas, referencia solamente)

```text
**Propósito:** Entender estado actual, riesgos, y próximos pasos.

---

### 🏗️ **architecture/** — Diseño técnico y decisiones

```ARCHITECTURE_BACKEND.md
ARCHITECTURE_FRONTEND.md
ARCHITECTURE_RUST_SIDECAR.md
ARCHITECTURE_DECISION_*.md
ARQUITECTURA_LOCALFIRST_TECNICA.md
E2E_ENCRYPTION_GUIDE.md
enforcement-system-design.md
screen-time-tracking-design.md

```text
**Propósito:** Cómo está construida cada parte del sistema.

---

### 🧪 **testing/** — Estrategia y guías de testing

```E2E_TESTING_GUIDE.md
TESTING_STRATEGY.md
TEST_RESULTS_SUMMARY.md
00-p0-e2e-guide.md
01-p0-testing.md
TESTING_GOOGLE_OAUTH.md
WEBHOOK_IDEMPOTENCY.md

```text
**Propósito:** Cómo testear features y changes.

---

### 🚀 **deployment/** — Deployment, releases, ops

```DEPLOYMENT_GUIDE.md
VERCEL_DEPLOYMENT_GUIDE.md
DEPLOYMENT_SESSION_2026-08-04.md
00-deployment-log.md
01-launch-plan.md
beta-deployment-plan.md
beta-preparation.md
HARDENING_LOAD_BETA_CHECKLIST.md

```text
**Propósito:** Cómo desplegar, versiones, checklists.

---

### 📄 **landing/** — Landing page (legacy: HTML static)

```LANDING_PAGE_IMPLEMENTATION.md
00-legacy-checklist.md
01-legacy-seo.md
02-messaging-guide.md
ESTRATEGIA_SEO_STRUCTURED_DATA.md
POSICIONAMIENTO_VS_COMPETENCIA.md

```text
**Propósito:** Documentación del landing HTML antiguo. (Nuevo: `/landing-next/`)

---

### 🔐 **security/** — Seguridad, compliance, GDPR

```MONITORING_SECURITY.md
TAMPERING_DETECTION_REPORTING.md
BREACH_NOTIFICATION_PROCEDURE.md
CODE_SIGNING_GUIDE.md
DATA_RETENTION_POLICY.md
01-timing-attack-fix.md
02-timing-attack-summary.md
03-p0-vulnerabilities.md

```text
**Propósito:** Políticas, procedimientos, y fixes de seguridad.

---

### 📝 **changes/** — Code reviews, cambios, refactors

```01-timing-attack-fix.md
02-timing-attack-summary.md
RESUMEN_REFACTORIZACION_COMPLETA.md
CORRECCIONES_SEGURIDAD_RENDIMIENTO_DB.md

```text
**Propósito:** Historias de cambios importantes.

---

### 📊 **analysis/** — Análisis, estrategia, insights

```ANALISIS_ESTRATEGICO_SEGMENTOS.md
01-current-status.md
ADMIN_PROVISION_GUIDE.md
GAMIFICATION_MONITORING.md
ENFORCEMENT_STRATEGY.md
ENFACEMENT_STRATEGY.md
POSICIONAMIENTO_VS_COMPETENCIA.md
FAQ_PRIVACIDAD_FAMILIAS.md
MICRO_INTERACCIONES_GUIA.md
PAIRING_AND_SECURITY_CONTRACT.md

```text
**Propósito:** Análisis de producto, estrategia, y guías.

---

### 🔗 **integrations/** — Third-party integrations

```MERCADOPAGO_INTEGRATION.md
MERCADOPAGO_QUICKSTART.md
MERCADOPAGO_CREDENTIALS_GUIDE.md
GOOGLE_OAUTH_SETUP.md
00-oauth-setup.md
01-image-optimization.md
API_VERSIONING_GUIDE.md
WEBHOOK_IDEMPOTENCY.md
REDIS_UPSTASH_SETUP.md
DATADOG_SETUP_GUIDE.md

```text
**Propósito:** Guías de setup y configuración de integraciones.

---

### 📋 **api/** — API documentation

```(Archivos de OpenAPI/Swagger aquí)

```text
**Propósito:** Especificaciones y guías de API.

---

### ⚖️ **legal/** — Legal, compliance, GDPR

```LEGAL_COMPLIANCE_STATUS.md
RoPA.md
DPIA.md
DPA_SUBPROCESSORS.md
BREACH_NOTIFICATION_PROCEDURE.md
INTERNATIONAL_TRANSFERS_MAP.md
ACCESIBILIDAD_WCAG_AA.md

```text
**Propósito:** Documentos legales y compliance.

---

### 🛠️ **operations/** — Operaciones, setup, deployment

```LOCAL_DEVELOPMENT_NO_DOCKER.md
DATABASE_SETUP.md
NATIVE_INSTALLER_AND_DOWNLOADS.md
ADMIN_PROVISION_GUIDE.md

```text
**Propósito:** Guías operacionales.

---

### 🗺️ **roadmap/** — Roadmap y planning

```STUB_VS_RUST_AGENT_ROADMAP.md
POC_LOCALFIRST_IMPLEMENTACION.md
IMPLEMENTACION_COMPLETADA.md

```text
**Propósito:** Roadmap técnico y planning.

---

### ⚙️ **rust-implementation/** — Rust sidecar specifics

```(Docs específicos del Rust agent aquí)

```text
**Propósito:** Documentación del sidecar Rust.

---

### 👶 **guides/** — Guías generales

```GUIA_CONSENTIMIENTO_PARENTAL.md
MONITORING_DESIGN.md
E2E_ENCRYPTION_GUIDE.md
(Más guías aquí)

```text
**Propósito:** Guías de cómo hacer cosas.

---

## 🔗 Links Importantes

- **Codebase:** `/landing-next/` (Next.js 16 frontend), `/server/` (Express backend), `/rust-sidecar/` (Rust)
- **Landing:** `/landing-next/` (Next.js 16 SSG)
- **Tests:** `/tests/`, `/e2e/` (Playwright)
- **Deploy:** Vercel (frontend) + Supabase (backend)

---

## 📝 Convenciones

- Archivos con `00-`, `01-` prefix = orden de lectura recomendado
- Archivos sin número = referencia, consulta según necesidad
- Carpetas con `-deprecated` o `-archive` = para referencia histórica solo
- Archivos en **root** = si existe en raíz, hay que mover acá

---

## 🚀 Próximos Pasos

1. **Leer:** `audit/00-index.md` (5 min)
2. **Decidir:** `audit/05-immediate-actions.md` (10 min)
3. **Actuar:** Implementar según prioridades

---

**Última revisión:** 24 de Agosto, 2026
````
