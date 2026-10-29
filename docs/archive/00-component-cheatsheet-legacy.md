# 📋 CHEATSHEET DE COMPONENTES - ByeBut Remix

## Guía rápida para encontrar lo que necesitas

---

## 🔑 COMPONENTES CLAVE (Los que más usarás)

### Autenticación

| Archivo                                        | Descripción                         |
| ---------------------------------------------- | ----------------------------------- |
| `src/components/AuthenticationSystem.tsx`      | Sistema principal de login/logout   |
| `src/components/AuthModal.tsx`                 | Modal emergente para autenticación  |
| `src/components/RequireAuth.tsx`               | HOC para proteger rutas             |
| `src/components/VerifiableParentalConsent.tsx` | Consentimiento parental verificable |

### Privacidad y GDPR

| Archivo                                   | Descripción                      |
| ----------------------------------------- | -------------------------------- |
| `src/components/GDPRComplianceHub.tsx`    | Hub central de cumplimiento GDPR |
| `src/components/GDPRConsentManager.tsx`   | Gestor de consentimientos        |
| `src/components/GDPRDataPortability.tsx`  | Exportar datos personales        |
| `src/components/PrivacyCenter.tsx`        | Centro de privacidad             |
| `src/components/DownloadMyDataButton.tsx` | Botón para descargar datos       |
| `src/components/AgeGate.tsx`              | Comprobación de edad             |
| `src/components/ConsentModal.tsx`         | Modal de consentimiento          |

### Dashboards

| Archivo                                         | Descripción                |
| ----------------------------------------------- | -------------------------- |
| `src/components/FamilyDashboard.tsx`            | Dashboard para familias    |
| `src/components/CorporateDashboard.tsx`         | Dashboard para empresas    |
| `src/components/EnterpriseSegmentDashboard.tsx` | Dashboard por segmento     |
| `src/components/SwarmControlPanel.tsx`          | Panel de control de red    |
| `src/components/SwarmDecisionPanel.tsx`         | Panel de decisiones en red |

### Dispositivos y Seguridad

| Archivo                                         | Descripción               |
| ----------------------------------------------- | ------------------------- |
| `src/components/DeviceEnforcementIndicator.tsx` | Indicador de cumplimiento |
| `src/components/EnforcementLevelIndicator.tsx`  | Nivel de cumplimiento     |
| `src/components/CurfewOverlay.tsx`              | Restricción horaria       |
| `src/components/RustAgentBridge.tsx`            | Comunicación con Rust     |
| `src/components/RustAgentSimulator.tsx`         | Simulador del agente      |

### Pagos y Suscripciones

| Archivo                                  | Descripción              |
| ---------------------------------------- | ------------------------ |
| `src/components/MercadoPagoCheckout.tsx` | Checkout Mercado Pago    |
| `src/components/StripeCheckout.tsx`      | Checkout Stripe          |
| `src/components/SubscriptionStatus.tsx`  | Estado de suscripción    |
| `src/components/PaymentConsentGate.tsx`  | Puerta de consentimiento |

### Economía y Recompensas

| Archivo                                          | Descripción                  |
| ------------------------------------------------ | ---------------------------- |
| `src/components/BbytRewardsLedger.tsx`           | Ledger de recompensas        |
| `src/components/Leaderboard.tsx`                 | Clasificación                |
| `src/components/CarbonFootprintImpactModule.tsx` | Impacto de huella de carbono |
| `src/components/CarbonNeutralityProgress.tsx`    | Progreso de neutralidad      |

### Onboarding y Configuración

| Archivo                                     | Descripción                |
| ------------------------------------------- | -------------------------- |
| `src/components/OnboardingWizard.tsx`       | Asistente de incorporación |
| `src/components/GuidedSetupTourOverlay.tsx` | Tour de configuración      |
| `src/components/ChildOnboarding.tsx`        | Onboarding infantil        |
| `src/components/FamilyOnboarding.tsx`       | Onboarding familiar        |

---

## 🔍 CÓMO BUSCAR COMPONENTES

### Por Funcionalidad

**¿Necesitas hacer algo con consentimientos?**

- `GDPRConsentManager.tsx` - Gestión
- `ConsentModal.tsx` - Modal emergente
- `VerifiableParentalConsent.tsx` - Consentimiento parental

**¿Necesitas trabajar con dispositivos?**

- `DeviceEnforcementIndicator.tsx` - Indicador visual
- `CurfewOverlay.tsx` - Restricción horaria
- `RustAgentBridge.tsx` - Comunicación Rust

**¿Necesitas pagos?**

- `MercadoPagoCheckout.tsx` - Mercado Pago
- `StripeCheckout.tsx` - Stripe
- `SubscriptionStatus.tsx` - Estado

**¿Necesitas privacidad/GDPR?**

- `GDPRComplianceHub.tsx` - Hub central
- `PrivacyCenter.tsx` - Centro de privacidad
- `DownloadMyDataButton.tsx` - Exportar datos

---

## 📁 ESTRUCTURA DE CARPETAS

```
src/components/
├── auth/                # Autenticación
│   ├── AuthenticationSystem.tsx
│   ├── AuthModal.tsx
│   └── RequireAuth.tsx
├── brand/               # Marca y diseño
│   └── (componentes de branding)
├── curfew/              # Restricción horaria
│   └── CurfewOverlay.tsx
├── dashboard/           # Dashboards
│   ├── FamilyDashboard.tsx
│   └── CorporateDashboard.tsx
├── demos/               # Demostraciones
│   └── (componentes de demo)
├── forms/               # Formularios
│   └── (componentes de formulario)
├── layout/              # Layout y navegación
│   └── PrivacySettings.tsx
├── pricing/             # Precios
│   └── (componentes de precios)
├── school/              # Escuelas
│   └── SchoolLanding.tsx
├── SEO/                 # SEO
│   └── (componentes SEO)
├── simulator/           # Simuladores
│   └── FamilySimulatorWizard.tsx
└── ui/                  # Componentes UI reutilizables
    ├── (botones, inputs, etc.)
```

---

## 🛠️ UTILIDADES EN src/lib/

| Archivo                         | Descripción                 |
| ------------------------------- | --------------------------- |
| `src/lib/api.ts`                | Funciones API (CRUD)        |
| `src/lib/consent.ts`            | Funciones de consentimiento |
| `src/lib/supabase.ts`           | Cliente Supabase            |
| `src/lib/crypto/`               | Encriptación E2E            |
| `src/lib/analytics.ts`          | Análisis de eventos         |
| `src/lib/performanceMonitor.ts` | Monitoreo de rendimiento    |

---

## 🚀 COMANDOS ÚTILES

```bash
# Ver todos los componentes
ls src/components/*.tsx

# Buscar componentes por nombre
grep -r "ComponentName" src/components/

# Buscar componentes por funcionalidad
grep -r "consent\|auth\|device" src/components/

# Ver componentes que usan Supabase
grep -r "supabase" src/components/
```

---

## 📊 RESUMEN RÁPIDO

- **Total Componentes:** 60+
- **Autenticación:** 4 componentes
- **Privacidad/GDPR:** 7 componentes
- **Dashboards:** 5 componentes
- **Pagos:** 3 componentes
- **Dispositivos:** 5 componentes
- **Economía:** 5 componentes
- **Onboarding:** 5 componentes
- **Simuladores:** 3 componentes

---

**Este cheatsheet es tu mapa del tesoro. Usa las tablas para encontrar componentes rápidamente.**

Última actualización: 4 de Agosto 2026
