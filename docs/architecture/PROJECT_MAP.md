# 🗺️ PROJECT MAP - ByeBut Remix

## Mapa conceptual del sistema

---

## 🌐 VISIÓN GENERAL DEL SISTEMA

```
┌─────────────────────────────────────────────────────────────────┐
│                        USER LAYER                               │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │   Families   │  │  Enterprises │  │   Schools    │          │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘          │
│         │                  │                  │                  │
│         └──────────────────┴──────────────────┘                  │
│                            │                                     │
│                  ┌─────────▼─────────┐                          │
│                  │   React Frontend  │                          │
│                  │   (60+ Components)│                          │
│                  └─────────┬─────────┘                          │
└────────────────────────────┼────────────────────────────────────┘
                             │
                    ┌────────▼────────┐
                    │   Express.js    │
                    │    Backend      │
                    └────────┬────────┘
                             │
        ┌────────────────────┼────────────────────┐
        │                    │                    │
┌───────▼────────┐  ┌────────▼────────┐  ┌───────▼────────┐
│  Supabase DB   │  │   Rust Sidecar  │  │   Cache Redis  │
│  (70+ tables)  │  │   (Security)    │  │   (Upstash)    │
└────────────────┘  └─────────────────┘  └────────────────┘
```

---

## 🏗️ ARQUITECTURA DE DATOS

### Base de Datos Supabase

```
┌─────────────────────────────────────────────────────────────┐
│                    SUPABASE DATABASE                         │
│                                                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │   users      │  │  profiles    │  │  devices     │      │
│  │   (auth)     │  │  (extended)  │  │  (managed)   │      │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘      │
│         │                  │                  │              │
│  ┌──────▼──────────────────▼──────────────────▼──────┐      │
│  │                  organizations                     │      │
│  │  (families, companies, schools)                    │      │
│  └───────────────────────────────────────────────────┘      │
│                                                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │   consents   │  │   curfew     │  │  screen_time │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
│                                                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │ notifications│  │   carbon     │  │   xp/leader  │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
│                                                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │ subscriptions│  │  retention   │  │   audit_log  │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

### Políticas de Seguridad (RLS)

```
┌─────────────────────────────────────────────────────────────┐
│              Row Level Security (RLS) Policies               │
│                                                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │   users      │  │  profiles    │  │  devices     │      │
│  │   IS_OWNER   │  │   IS_OWNER   │  │  IS_PARENT   │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
│                                                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │ organizations│  │   consents   │  │   carbon     │      │
│  │   ORG_MEMBER │  │   AUTHED     │  │   AUTHED     │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

---

## 🔐 FLUJO DE AUTENTICACIÓN

```
┌──────────────┐
│    User      │
└──────┬───────┘
       │ 1. Login
       ▼
┌─────────────────┐
│ AuthModal.tsx   │
│ Authentication  │
└──────┬──────────┘
       │ 2. Validate
       ▼
┌────���────────────┐
│ API Endpoint    │
│ /auth/login     │
└──────┬──────────┘
       │ 3. Check
       ▼
┌─────────────────┐
│ Rust Sidecar    │
│ (Timing Attack  │
│  Protection)    │
└──────┬──────────┘
       │ 4. Token
       ▼
┌─────────────────┐
│   Supabase      │
│   Auth System   │
└──────┬──────────┘
       │ 5. Session
       ▼
┌─────────────────┐
│   Frontend      │
│   App.tsx       │
└─────────────────┘
```

---

## 🔒 FLUJO DE PRIVACIDAD Y GDPR

```
┌──────────────┐
│    User      │
└──────┬───────┘
       │ 1. Request Data
       ▼
┌────────────────────┐
│ DownloadMyDataButton│
└────────┬───────────┘
         │ 2. Verify
         ▼
┌─────────────────┐
│   Supabase      │
│   consents      │
└──────┬──────────┘
       │ 3. Export
       ▼
┌─────────────────┐
│   API Endpoint  │
│   /export-data  │
└────────┬────────┘
         │ 4. Response
         ▼
┌─────────────────┐
│   User Data     │
│   (JSON)        │
└─────────────────┘
```

---

## 📱 FLUJO DE DISPOSITIVOS Y ENFORCEMENT

```
┌──────────────┐
│   Device     │
└──────┬───────┘
       │ 1. Report
       ▼
┌─────────────────┐
│  Rust Agent     │
│  (Local)        │
└────────┬────────┘
         │ 2. Encrypt
         ▼
┌─────────────────┐
│   Rust Sidecar  │
│   (Encryption)  │
└────────┬────────┘
         │ 3. Send
         ▼
┌─────────────────┐
│   Express.js    │
│   /devices/...  │
└────────┬────────┘
         │ 4. Store
         ▼
┌─────────────────┐
│   Supabase      │
│   devices       │
└────────┬────────┘
         │ 5. Check
         ▼
┌─────────────────┐
│   RLS Policy    │
│   (ORG_POLICY)  │
└────────┬────────┘
         │ 6. Enforce
         ▼
┌─────────────────┐
│   Rust Agent    │
│   (Enforce)     │
└─────────────────┘
```

---

## 💰 FLUJO DE PAGOS

```
┌──────────────┐
│    User      │
└──────┬───────┘
       │ 1. Click Pay
       ▼
┌─────────────────┐
│  MercadoPago    │
│  or Stripe      │
└──────┬──────────┘
       │ 2. Redirect
       ▼
┌─────────────────┐
│   Payment       │
│   Gateway       │
└──────┬──────────┘
       │ 3. Webhook
       ▼
┌─────────────────┐
│   API Endpoint  │
│   /webhook      │
└──────┬──────────┘
       │ 4. Update DB
       ▼
┌─────────────────┐
│   Supabase      │
│   subscriptions │
└─────────────────┘
```

---

## 🔄 FLUJO DE ECONOMÍA (Carbon Rewards)

```
┌──────────────┐
│   Behavior   │
│   (Green)    │
└──────┬───────┘
       │ 1. Track
       ▼
┌─────────────────┐
│   Rust Agent    │
│   (Track usage) │
└────────┬────────┘
         │ 2. Calculate
         ▼
┌─────────────────┐
│   Carbon        │
│   Algorithm     │
└──────┬──────────┘
       │ 3. Award
       ▼
┌─────────────────┐
│   Supabase      │
│   carbon_credits│
└──────┬──────────┘
       │ 4. Ledger
       ▼
┌─────────────────┐
│   BbytRewards   │
│   Ledger        │
└─────────────────┘
```

---

## 🧩 RELACIONES ENTRE COMPONENTES

```
Frontend Components:
├── AuthenticationSystem
│   ├── AuthModal
│   └── RequireAuth
│
├── PrivacyCenter
│   ├── GDPRConsentManager
│   ├── GDPRDataPortability
│   └── DownloadMyDataButton
│
├── FamilyDashboard
│   ├── DeviceEnforcementIndicator
│   ├── SwarmDecisionPanel
│   └── BbytRewardsLedger
│
└── CorporateDashboard
    ├── EnterpriseSegmentDashboard
    ├── EsgComplianceExporter
    └── SubscriptionStatus
```

---

## 📊 ESTADO DEL PROYECTO

| Área                | Componentes | Estado |
| ------------------- | ----------- | ------ |
| **Auth**            | 4           | ✅     |
| **Privacidad/GDPR** | 7           | ✅     |
| **Dashboards**      | 5           | ✅     |
| **Pagos**           | 3           | ✅     |
| **Dispositivos**    | 5           | ✅     |
| **Economía**        | 5           | ✅     |
| **Onboarding**      | 5           | ✅     |
| **Simuladores**     | 3           | ✅     |
| **Total**           | **60+**     | **✅** |

---

## 🚀 PRÓXIMAS ÁREAS DE DESARROLLO

```
┌─────────────────────────────────────────────────────────────┐
│                    FUTURE ROADMAP                            │
│                                                              │
│  ┌────────────────┐  ┌────────────────┐  ┌──────────────┐  │
│  │   Mobile Apps  │  │   AI Agents    │  │  Extension   │  │
│  │   (iOS/Android)│  │   Automation   │  │  Platform    │  │
│  └────────────────┘  └────────────────┘  └──────────────┘  │
│                                                              │
│  ┌────────────────┐  ┌────────────────┐  ┌──────────────┐  │
│  │   Advanced     │  │   Real-time    │  │  International│  │
│  │   Analytics    │  │   Collaboration│  │  Expansion    │  │
│  └────────────────┘  └────────────────┘  └──────────────┘  │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

---

**Este mapa te muestra cómo todo se conecta en el sistema. Usa esta visión para entender el flujo de datos y las relaciones entre componentes.**

Última actualización: 4 de Agosto 2026
