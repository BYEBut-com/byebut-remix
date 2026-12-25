> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# ARQUITECTURA: ESTADO ACTUAL VS OBJETIVO

**Proyecto**: ByeBut Remix  
**Fecha**: 22 Julio 2026  
**Análisis**: Brecha entre estado actual y arquitectura objetivo

---

## 🏗️ ESTADO ACTUAL (Lo que REALMENTE existe)

```
┌─────────────────────────────────────────────────────────┐
│                    NAVEGADOR                             │
│                                                          │
│  ┌────────────────────────────────────────────┐        │
│  │         React Frontend (Vite)              │        │
│  │                                             │        │
│  │  • App.tsx (5 vistas)                      │        │
│  │  • 49 componentes                          │        │
│  │  • Estado: React state (memoria)           │        │
│  │  • API calls: NINGUNA (todo mock)          │        │
│  │  • Theme: Light/Dark ✓                     │        │
│  │  • i18n: ES/EN/PT ✓                        │        │
│  │                                             │        │
│  │  [ProductSimulator]                         │        │
│  │  [EnterpriseSegmentDashboard]              │        │
│  │  [MercadoPagoCheckout]                     │        │
│  │  [BackendArchitectureBlueprint]            │        │
│  │                                             │        │
│  └────────────────────────────────────────────┘        │
│                                                          │
│                        ↓ NO HAY CONEXIÓN ❌              │
│                                                          │
└─────────────────────────────────────────────────────────┘

                            ↓ ❌ API CALLS FALLAN
                            ↓

┌─────────────────────────────────────────────────────────┐
│                SERVIDOR (NO EXISTE)                      │
│                                                          │
│     ╔══════════════════════════════════╗                │
│     ║   Backend Node.js                ║                │
│     ║   EXPRESS SERVER                 ║                │
│     ║                                  ║                │
│     ║   ❌ NO EXISTE                   ║                │
│     ║   ❌ Sin endpoints               ║                │
│     ║   ❌ Sin auth                    ║                │
│     ║   ❌ Sin middlewares             ║                │
│     ╚══════════════════════════════╝                │
│                                                          │
│     ┌────────────────────────────────────┐             │
│     │   Rust Sidecar (Tokio + Actix)    │             │
│     │                                     │             │
│     │   ✅ Compilable                    │             │
│     │   ✅ HTTP Server (puerto 8080)     │             │
│     │   ✅ WebSocket Server               │             │
│     │   ✅ curfew_engine completo        │             │
│     │   ⚠️  Otros módulos placeholder    │             │
│     │   ❌ NO usado por frontend         │             │
│     │                                     │             │
│     └────────────────────────────────────┘             │
│                                                          │
└─────────────────────────────────────────────────────────┘

                            ↓ ❌ NO HAY CONEXIÓN

┌─────────────────────────────────────────────────────────┐
│                  BASE DE DATOS                           │
│                                                          │
│     ╔══════════════════════════════════╗                │
│     ║   PostgreSQL                     ║                │
│     ║                                  ║                │
│     ║   ❌ NO configurado              ║                │
│     ║   ❌ Sin schema                  ║                │
│     ║   ❌ Sin migraciones             ║                │
│     ║   ❌ Sin connection string       ║                │
│     ╚══════════════════════════════════╝                │
│                                                          │
└─────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────┐
│              SERVICIOS EXTERNOS                          │
│                                                          │
│   ❌ Mercado Pago (solo UI simulado)                    │
│   ❌ SSO Providers (solo UI configuración)              │
│   ❌ Slack/Teams (solo simulación)                      │
│   ❌ Carbon APIs (todo mockado)                         │
│                                                          │
└─────────────────────────────────────────────────────────┘

**RESUMEN ACTUAL**:
- Frontend: ✅ Funcional como demo
- Backend: ❌ Inexistente
- Database: ❌ No configurada
- Rust: ⚠️ Compilable pero no usado
- Integrations: ❌ Todo simulado
```
