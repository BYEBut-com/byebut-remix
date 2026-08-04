# ByeBut - Architecture Diagram & Overview

**Versión**: 1.0 (Julio 2026)  
**Estado**: MVP Enterprise + ESG/Carbono en progreso  
**Enfoque**: Omnicanal (Familia + B2B/B2G/B2H), Sostenibilidad y Tokenomics

## 1. Visión General (High-Level Architecture)

```
[Frontend]                  [Backend]                     [Infra & External]
┌─────────────────┐       ┌──────────────────────┐      ┌──────────────────────┐
│ React + TypeScript  │  ←→ │ Node.js / TS (Nest? / Express) │  ├─ PostgreSQL (Drizzle) │
│ Recharts + Tailwind │       │ Rust Sidecar (Tokio/SIMD)   │  ├─ Redis (cache/sessions)│
│ i18n (ES/EN/PT)     │       │ OpenAPI REST + WebSockets   │  ├─ Cloud (AWS/GCP/Render)│
│ Dark/Light Theme    │       │ JWT + SSO (Okta/Azure/Google)│  └─ Mercado Pago (Payments)│
└─────────────────┘       └──────────────────────┘         │ Stripe (opcional)      │
│ Slack/Teams Webhooks   │
│ Verra/Gold Standard API│
```

**Patrón Principal**: **Modular Monolith** → futuro Microservices (con Rust workers para heavy compute).

## 2. Capas Detalladas

### Frontend (React/TSX)
- **Core**: App.tsx, EnterpriseSegmentDashboard, LandingPage
- **Módulos clave**:
  - CarbonImpactTracker + EnvironmentalImpactPanel (Recharts)
  - EsgComplianceExporter, CarbonNeutralityProgress
  - SentimentPulse, InstitutionalPolicyGenerator
  - SSOConfigurationModule, UsageBasedBillingSimulator
  - GuidedSetupTourOverlay, EnterpriseAlertCenterWidget
- **Estado**: Zustand / React Query + local persistence
- **Estilos**: Tailwind + tema dinámico

### Backend
- **API Layer**: REST + OpenAPI (documentada en BackendArchitectureBlueprint.tsx)
- **Servicios clave**:
  - Auth & SSO (Okta, Azure AD, Google Workspace, SAML/OIDC)
  - Billing (Mercado Pago webhooks + Usage-based)
  - Metrics & Telemetry (screen time → CO₂ calculations)
  - ESG/Compliance Engine (audit logs inmutables con SHA-256)
  - Policy Engine (InstitutionalPolicyGenerator)
- **Rust Worker/Sidecar**: Análisis de sentimiento, agregación high-frequency, cálculos CO₂ pesados (Tokio + Rayon/SIMD)

### Base de Datos
- **Principal**: PostgreSQL + Drizzle ORM
  - Tablas: organizations, employees, sessions, subscriptions, carbon_credits, audit_logs, policies
- **Multi-tenancy**: Estricto por organización/sub-organización

### Integraciones Externas
- **Pagos**: Mercado Pago (principal) + Stripe
- **SSO/Identity**: Okta, Azure AD, Google
- **Notificaciones**: Slack, Teams, Email, SMS (Twilio)
- **Carbono**: Simulado → futuro Verra VCU / Gold Standard
- **Mobile Sync**: Apple Health / Google Fit (futuro)

## 3. Flujos Principales

1. **Onboarding Corporativo** → QuickStart Wizard → Policy Builder → Carbon Goals
2. **Daily Use** → SentimentPulse + Focus Blocks → CO₂ Tracker en tiempo real
3. **Reporting** → ESG Exporter (PDF/CSV/JSON) + Audit Trail inmutable
4. **Token Flow** → Recompensas BBYT → Canje beneficios → Mercado créditos carbono

## 4. Non-Functional Requirements
- **Seguridad**: Encryption at rest/transit, rate limiting, HMAC webhooks, GDPR/LGPD ready
- **Escalabilidad**: Rust sidecar para hot paths, horizontal scaling
- **Observability**: API Activity Log, SLA Monitor, Audit Trail
- **Performance**: <1ms latency crítica vía Rust
- **Compliance**: SOC2/ISO 27001 target, CSRD/GRI ready

## 5. Deuda Técnica & Roadmap (Resumen)
- Ver `SYSTEM_ROADMAP_AND_TECH_DEBT.md` y `TECHNICAL_DEBT_AND_ROADMAP.md` 

**Próximos Milestones**:
- Backend real + DB persistente
- Primer piloto enterprise
- Integración Mercado Pago completa
- Aplicación ANII

---

**¿Querés que genere también diagramas visuales (Mermaid o PlantUML) dentro del mismo archivo para que se rendericen bonito en GitHub/VS Code?**
