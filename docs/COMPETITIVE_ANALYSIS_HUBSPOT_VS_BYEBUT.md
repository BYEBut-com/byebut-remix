# Análisis Competitivo: HubSpot vs ByeBut — Estrategia de Producto

> Fecha: 2026-12-01
> Objetivo: Entender cómo vende HubSpot, qué ofrece ByeBut, y derivar una estrategia de producto más innovadora y competitiva.

---

## 1. HubSpot — Anatomía de la Máquina de Ventas

### 1.1 Posicionamiento: "Customer Platform"

HubSpot no vende "un CRM" — vende una **plataforma de clientes unificada** que abarca todo el ciclo de vida:

| Hub                | Función                                              | Equivalente ByeBut                                               |
| ------------------ | ---------------------------------------------------- | ---------------------------------------------------------------- |
| **CRM**            | Base de datos de contactos, empresas, deals, tickets | ✅ Existen orgs/users/supabase pero NO como producto vendible    |
| **Marketing Hub**  | Email, landing pages, forms, workflows, SEO, ads     | ❌ No existe (solo blog estático)                                |
| **Sales Hub**      | Pipelines, sequences, meetings, quotes               | ❌ No existe                                                     |
| **Service Hub**    | Tickets, knowledge base, feedback                    | ❌ No existe                                                     |
| **Content Hub**    | CMS, blogs, landing pages, A/B testing               | ⚠️ Parcial (Next.js landing, sin CMS multi-tenant)               |
| **Data Hub**       | Data sync, enrichment                                | ❌ No existe                                                     |
| **Revenue Hub**    | CPQ, billing, payments                               | ✅ Billing existe (Mercado Pago), pero no como producto separado |
| **Agent Hub**      | Agentes IA (Breeze)                                  | ✅ EXISTE y es superior (swarm de 45 subagentes + Duo Engine)    |
| **Operations Hub** | Workflows, custom objects                            | ⚠️ Parcial (automation, pero no como producto)                   |

**Lección clave**: HubSpot vende el LOCK-IN del CRM. Todo gira alrededor del Smart CRM como fuente única de verdad. ByeBut tiene componentes dispersos sin un "hub central" que los unifique.

---

### 1.2 Modelo de Pricing: Freemium Agresivo con Límites Claros

#### Estructura de tiers

| Tier             | Precio       | Usuarios    | Contactos | Features clave                                                                | Onboarding |
| ---------------- | ------------ | ----------- | --------- | ----------------------------------------------------------------------------- | ---------- |
| **Free**         | $0           | 2 licencias | 1.000     | Marca visible, workflows simples, SEO básico                                  | —          |
| **Starter**      | $7-20/seat   | Ilimitado   | Ilimitado | Sin marca, campos obligatorios, permisos, 500 créditos IA/mes                 | —          |
| **Professional** | $50-100/seat | Ilimitado   | Ilimitado | IA completa, informes custom, hasta 300 workflows, Smart Content, A/B testing | **$1.500** |
| **Enterprise**   | $75-150/seat | Ilimitado   | Ilimitado | Objetos custom, SSO, hasta 1.000 workflows, multisitio                        | **$3.500** |

#### Patrones de pricing que usan

1. **Descuento anual vs mensual** (~10%) — lock-in de compromiso
2. **Onboarding fee explícito** en Pro/Enterprise — filtra clientes serios, financia implementación
3. **Core Seats vs View-Only Seats** — pagan solo por usuarios que editan
4. **Créditos HubSpot** — pay-per-use para IA ($9 por 1.000 créditos anual)
   - Starter: 500 créditos/mes
   - Pro: 3.000 créditos/mes
   - Enterprise: 5.000 créditos/mes
5. **Límites duros**: contactos (Free), páginas (Content Hub), workflows (Sales/Service)

**Lección clave**: HubSpot monetiza por **escala** (contactos, páginas, workflows) y **capacidades premium** (IA, automatización avanzada, personalización). El free tier es una demo funcional con marca visible.

---

### 1.3 Content Hub / CMS — Lo que pediste analizar

#### ¿Qué es un CMS?

Un **Content Management System** (Sistema de Gestión de Contenidos) permite crear, editar y publicar contenido web sin código. HubSpot Content Hub es un CMS **headless + visual**:

- **Visual editor**: drag-and-drop para no-técnicos
- **Temas**: paquetes portables de diseño (como WordPress themes pero más estructurados)
- **Módulos**: componentes reutilizables (hero, testimonial, pricing table)
- **HubL**: lenguaje de plantillas propio (similar a Liquid/Jinja)
- **Headless API**: consumir contenido desde cualquier frontend (Next.js, React, etc.)

#### Pricing Content Hub

| Tier             | Precio                 | Páginas web    | Landing pages  | Blogs             | Dominios                        | Features                                               |
| ---------------- | ---------------------- | -------------- | -------------- | ----------------- | ------------------------------- | ------------------------------------------------------ |
| **Free**         | $0                     | 30 (con marca) | 30 (con marca) | 1 (100 artículos) | 1                               | SEO básico, hosting SSL+CDN                            |
| **Starter**      | $15-20/seat            | 30 (sin marca) | 30             | 1 (10k artículos) | 1 + 1 subdominio                | Plantillas propias, 500 créditos IA                    |
| **Professional** | $450-500/mes (3 seats) | 10.000         | 10.000         | 100               | 1 raíz + subdominios ilimitados | Smart Content, A/B testing, SEO avanzado, workflows    |
| **Enterprise**   | $1.500/mes (5 seats)   | 10.000         | 10.000         | 100               | 10 raíces                       | Multisitio, aprobaciones, personalización CMS completa |

#### Developer Experience

- **CLI de HubSpot**: desarrollo local de temas
- **CMS Boilerplate**: código abierto en GitHub
- **Módulos personalizados**: campos configurables, reutilizables
- **Multilingüe built-in**: auto-rewriting de enlaces, hreflang tags
- **Marketplace**: 1.500+ integraciones

**Lección clave**: HubSpot Content Hub monetiza por **volumen de páginas** y **capacidades avanzadas** (A/B testing, Smart Content, multisitio). El free tier es funcional pero con marca visible y límites bajos.

---

### 1.4 ¿Cómo venden? — El Playbook

#### 1. Captación: Free Tools como imán

Ofrecen herramientas gratuitas que resuelven un problema específico:

- **CRM gratis**: captura emails, gestiona contactos
- **Website Grader**: audit SEO gratis
- **Marketing Grader**: audit marketing gratis
- **Sales Grader**: audit ventas gratis

→ El usuario prueba, ve valor, y cuando necesita más → upgrade.

#### 2. Activación: Time-to-Value rápido

- Setup guiado en < 5 minutos
- Templates pre-hechos (emails, landing pages, workflows)
- Integraciones one-click (Gmail, Outlook, Slack, etc.)

#### 3. Expansión: Cross-sell agresivo

- "Ya tenés Marketing Hub → probá Sales Hub"
- "Ya tenés Sales Hub → agregá Service Hub"
- Bundles con descuento (Starter Customer Platform: todos los hubs Starter)

#### 4. Retención: Datos + workflows + IA

- Cuantos más datos en el CRM, más difícil migrar
- Workflows automatizan procesos → dependencia operativa
- IA (Breeze) mejora con el uso → switching cost

#### 5. Enterprise: Onboarding + SLA + custom objects

- Onboarding fee $1.500-$3.500 financia implementación
- Custom objects permiten modelar procesos únicos
- SSO, permisos granulares, auditoría → compliance enterprise

---

## 2. ByeBut — Inventario Completo de Activos

### 2.1 Verticales (Dashboards) — Equivalente a "Hubs"

| Vertical             | Ruta                          | Estado | Equivalente HubSpot             |
| -------------------- | ----------------------------- | ------ | ------------------------------- |
| **General**          | `/dashboard`                  | ✅     | CRM base (contactos, orgs)      |
| **Family**           | `/dashboard/family`           | ✅     | No existe en HubSpot (B2C)      |
| **School**           | `/dashboard/school`           | ✅     | No existe (edtech específico)   |
| **Enterprise**       | `/dashboard/enterprise`       | ✅     | Sales/Service Hub parcial       |
| **Healthcare**       | `/dashboard/healthcare`       | ✅     | No existe (HIPAA vertical)      |
| **Government**       | `/dashboard/government`       | ✅     | No existe (gobierno)            |
| **Retail**           | `/dashboard/retail`           | ✅     | Commerce Hub parcial            |
| **Casino**           | `/dashboard/casino`           | ✅     | No existe (gaming responsable)  |
| **ESG**              | `/dashboard/esg`              | ✅     | No existe (sostenibilidad)      |
| **ESG Certificates** | `/dashboard/esg-certificates` | ✅     | No existe (certificación)       |
| **Wallet**           | `/dashboard/wallet`           | ✅     | No existe (cripto)              |
| **Carbon**           | `/dashboard/carbon`           | ✅     | No existe (CO2 tracking)        |
| **NFT**              | `/dashboard/nft`              | ✅     | No existe (marketplace)         |
| **Marketplace**      | `/dashboard/marketplace`      | ✅     | Commerce Hub parcial            |
| **Billing**          | `/dashboard/billing`          | ✅     | Revenue Hub parcial             |
| **Office**           | `/dashboard/office`           | ✅     | Operations Hub parcial          |
| **Referrals**        | `/dashboard/referrals`        | ✅     | No existe (growth)              |
| **TV Fleet**         | `/dashboard/tv-fleet`         | ✅     | No existe (IoT/energía)         |
| **ZKP**              | `/dashboard/zkp`              | ✅     | No existe (zero-knowledge)      |
| **Video Studio**     | `/dashboard/video-studio`     | ✅     | Content Hub parcial (video gen) |

**Diferenciador masivo**: ByeBut tiene **18 verticales** vs HubSpot que se enfoca en 1 (businesses genéricas). Cada vertical es un mercado específico con necesidades únicas.

---

### 2.2 APIs Públicas B2B — Productos vendibles independientes

| API                     | Ruta                           | Estado          | Pricing                                                                         | Diferenciador                                                                 |
| ----------------------- | ------------------------------ | --------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| **Motor de Tasación**   | `/api/v1/tasacion`             | ✅ Live (F1-F4) | Free 1K/mes, $200/mes 10K calls, Enterprise custom                              | Accuracy medido publicado (incluye negativos), 79 dominios, ensemble learning |
| **FactCheck**           | `/api/v1/factcheck`            | ✅ Live         | Free 10/día, Pro $49/mes 1K/día, Business $299/mes 10K/día, Credits pay-per-use | 110 países, fuentes oficiales sin Google, ClaimReview JSON-LD, wallet prepago |
| **Research**            | `/api/v1/predictions/research` | ✅ Live         | Free 30/día, Pro 500/día, Enterprise ilimitado                                  | 19 proveedores en paralelo, corroboración cruzada, sin API keys obligatorias  |
| **Neural Media Studio** | `/api/v1/media`                | ✅ Live         | No pricing aún                                                                  | Generación imagen/video, postprocess, carbon tracking                         |
| **Game Dev**            | `/api/v1/game-dev`             | ✅ Live         | No pricing aún                                                                  | Casino games, asset gen, plugins Godot/Unity, learning engine                 |
| **ByeBut Studio**       | `/api/v1/studio`               | ✅ MVP interno  | No pricing aún                                                                  | Generador de apps full-stack por lenguaje natural                             |

**Diferenciador**: ByeBut tiene **6 APIs públicas** con capacidades únicas vs HubSpot que no tiene APIs de este tipo (solo CRM API + CMS headless).

---

### 2.3 Sidecars Rust — Infraestructura de agentes

| Sidecar                     | Puerto | Función                                                              | Estado |
| --------------------------- | ------ | -------------------------------------------------------------------- | ------ |
| **rust-sidecar-core**       | :8091  | 5 Superpoderes (NLP, Crypto, Rule Engine, CO2, Security) + DRP + ESG | ✅     |
| **rust-media-sidecar**      | :8083  | Neural Media Studio (imagen/video gen + postprocess)                 | ✅     |
| **rust-autonomous-sidecar** | :8084  | Orquestador de 45 subagentes + Duo Engine + PredictionBridge         | ✅     |
| **rust-prediction-sidecar** | :8087  | Prediction Engine + Learning + Research + FactCheck + Oráculos       | ✅     |
| **rust-llm-sidecar**        | :8092  | LLM engine (Groq, Gemini, cache semántico)                           | ✅     |
| **rust-game-dev-sidecar**   | :8090  | Casino games, asset gen, plugins Godot/Unity                         | ✅     |
| **rust-device-agent**       | —      | Device agent (Python/Rust)                                           | ✅     |
| **rust-dev-core-gateway**   | :4040  | Gateway dev                                                          | ✅     |

**Diferenciador**: ByeBut tiene **8 sidecars especializados** con learning loops, oráculos con ground truth, y un swarm de 45 agentes. HubSpot tiene "Breeze" (agentes IA) pero sin la profundidad de ByeBut.

---

### 2.4 Servicios de Billing y Pagos

| Servicio               | Estado | Notas                                        |
| ---------------------- | ------ | -------------------------------------------- |
| **Mercado Pago**       | ✅     | Preapproval subscriptions, checkout, webhook |
| **Billing dashboard**  | ✅     | `/dashboard/billing`                         |
| **API keys con quota** | ✅     | `api_keys` table, monthly_request_limit      |
| **Usage tracking**     | ✅     | `trackAPIUsage`, `api_calls_used`            |
| **Wallet**             | ✅     | `/dashboard/wallet` (cripto)                 |

**Gap vs HubSpot**: ByeBut tiene billing pero **no tiene Revenue Hub** (CPQ, invoicing, payments orchestration). Es funcional pero no empaquetado como producto.

---

### 2.5 Contenido y Marketing

| Activo             | Estado | Notas                       |
| ------------------ | ------ | --------------------------- |
| **Blog**           | ✅     | `/blog`, `/blog/[slug]`     |
| **FAQ**            | ✅     | `/faq`, `/faq/families`     |
| **About**          | ✅     | `/about`                    |
| **Contact**        | ✅     | `/contact`                  |
| **Brand**          | ✅     | `/brand`                    |
| **Communications** | ✅     | `/communications`           |
| **Community**      | ✅     | `/community`                |
| **Developers**     | ✅     | `/developers` (doc pública) |

**Gap vs HubSpot**: ByeBut tiene blog estático pero **no tiene CMS multi-tenant** (Content Hub). No puede vender "gestión de contenido" como HubSpot.

---

## 3. Comparación Directa: Fortalezas y Debilidades

### 3.1 Donde ByeBut es SUPERIOR a HubSpot

| Área                               | ByeBut                                                                           | HubSpot                              | Ventaja                                                       |
| ---------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------- |
| **Verticalización**                | 18 verticales (familias, escuelas, healthcare, gobierno, casino, ESG)            | 1 vertical (businesses genéricas)    | ByeBut puede atacar nichos que HubSpot ignora                 |
| **Predicción con accuracy medido** | Tasación: 79 dominios, accuracy publicado (incluso negativos), ensemble learning | No existe                            | Diferenciador único — nadie más publica accuracy honesto      |
| **Fact-checking multi-país**       | FactCheck: 110 países, fuentes oficiales sin Google, ClaimReview JSON-LD         | No existe                            | Crítico para medios, compliance, desinformación               |
| **Research multi-fuente**          | Research: 19 proveedores en paralelo, corroboración cruzada                      | No existe                            | Alternativa a Perplexity/Google sin dependencia de APIs pagas |
| **Generación de media**            | Neural Media Studio: imagen/video + postprocess + carbon tracking                | Content Hub solo texto/imagen básica | ByeBut tiene video gen + postprocess + sustainability         |
| **Game dev**                       | Game Dev Sidecar: casino games, assets, plugins Godot/Unity, learning            | No existe                            | ByeBut puede vender a game studios                            |
| **Generación de apps**             | ByeBut Studio: full-stack por lenguaje natural                                   | No existe                            | ByeBut puede vender a no-code/low-code                        |
| **Swarm de agentes**               | 45 subagentes + Duo Engine + learning loops + oráculos con ground truth          | Breeze (agentes IA básicos)          | ByeBut tiene mayor profundidad y autonomía                    |
| **Blockchain/L1**                  | Crypto Envelope, wallet, NFT, ZKP, ESG certificates                              | No existe                            | ByeBut puede vender a web3/ESG                                |
| **Carbon/ESG tracking**            | CO2 Tracker, ESG dashboards, certificates                                        | No existe                            | ByeBut puede vender a sustainability                          |
| **TV Fleet/BEDS**                  | Energía Smart TV, device agent                                                   | No existe                            | ByeBut puede vender a manufacturers/energy                    |

---

### 3.2 Donde HubSpot es SUPERIOR a ByeBut

| Área                     | HubSpot                                          | ByeBut                        | Gap                                                   |
| ------------------------ | ------------------------------------------------ | ----------------------------- | ----------------------------------------------------- |
| **CRM unificado**        | Smart CRM como fuente única de verdad            | Org/User/Supabase disperso    | ByeBut necesita un "hub central" de datos de clientes |
| **Marketing Hub**        | Email, workflows, landing pages, forms, SEO, ads | Solo blog estático            | ByeBut no tiene marketing automation                  |
| **Sales Hub**            | Pipelines, sequences, meetings, quotes           | No existe                     | ByeBut no tiene CRM de ventas                         |
| **Service Hub**          | Tickets, knowledge base, feedback                | No existe                     | ByeBut no tiene customer service                      |
| **Content Hub**          | CMS multi-tenant, A/B testing, Smart Content     | Next.js landing estático      | ByeBut no tiene CMS vendible                          |
| **Data Hub**             | Data sync, enrichment, data quality              | No existe                     | ByeBut no tiene data management                       |
| **Revenue Hub**          | CPQ, invoicing, payments orchestration           | Billing básico (Mercado Pago) | ByeBut tiene billing pero no CPQ/invoicing            |
| **Developer Experience** | CLI, boilerplate, marketplace, docs completas    | Docs parciales, sin CLI       | ByeBut necesita mejor DX                              |
| **Onboarding**           | Guiado, templates, time-to-value < 5 min         | No existe formal              | ByeBut necesita onboarding                            |
| **Marketplace**          | 1.500+ integraciones                             | No existe                     | ByeBut no tiene ecosystem                             |
| **Brand recognition**    | Enterprise, Fortune 500                          | Startup/desconocido           | ByeBut necesita marketing                             |

---

## 4. Estrategia de Producto: "ByeBut Platform" — El HubSpot del Sur Global

### 4.1 Visión: De "Multi-Vertical Disperso" a "Plataforma Agéntica Unificada"

**Posicionamiento propuesto**:

> "La plataforma agéntica multi-vertical con IA soberana. Un solo CRM, infinitas verticales, agentes que aprenden y predicen con accuracy medido. Hecha en Latinoamérica, para Latinoamérica y el mundo.

---

### 4.2 Arquitectura de Producto: 5 Hubs

Inspirado en HubSpot pero con diferenciadores únicos:

#### **Hub 1: Customer Hub** (equivalente CRM + Data Hub)

**Qué es**: Base de datos unificada de clientes/organizaciones/contactos.

**Componentes existentes**:

- Supabase (orgs, users, organizations, organization_members)
- API keys con quota
- Subscriptions (Mercado Pago)
- Wallet (cripto)

**Qué falta**:

- Vista unificada de "cliente" (contacto + org + suscripciones + uso)
- Data enrichment (integraciones con Clearbit, etc.)
- Data quality tools (dedup, validación)
- Custom objects (modelar procesos únicos por vertical)

**Pricing propuesto**:

- Free: 1.000 contactos, 2 usuarios, marca visible
- Starter: $15/seat/mes, sin marca, campos custom
- Pro: $75/seat/mes, data enrichment, workflows
- Enterprise: $150/seat/mes, SSO, custom objects, SLA

---

#### **Hub 2: Agent Hub** (equivalente Agent Hub + Operations Hub)

**Qué es**: Swarm de agentes IA que automatizan tareas, predicen, verifican y aprenden.

**Componentes existentes**:

- 45 subagentes (rust-autonomous-sidecar)
- Duo Engine (proposer↔verifier)
- PredictionBridge (predictions con accuracy medido)
- Learning loops (canonical battery, self_generated)
- Oráculos con ground truth (energy_solar_cf, finance/binance)

**Qué falta**:

- UI para configurar agentes (hoy es admin/internal)
- Marketplace de agentes (agentes pre-hechos por vertical)
- Agent analytics (accuracy, usage, cost)
- Agent marketplace (vender agentes a terceros)

**Pricing propuesto**:

- Free: 10 agent executions/día, agentes básicos
- Starter: $49/mes, 1.000 executions/mes, agentes pre-hechos
- Pro: $199/mes, 10.000 executions/mes, agentes custom, Duo Engine
- Enterprise: $499/mes, ilimitado, SLA, agentes dedicados

**Diferenciador único**: Los agentes de ByeBut tienen **accuracy medido publicado** y **aprenden de ground truth real** (oráculos). HubSpot Breeze no tiene esto.

---

#### **Hub 3: Intelligence Hub** (NUEVO — no existe en HubSpot)

**Qué es**: APIs de inteligencia artificial soberana (predicción, fact-checking, research).

**Componentes existentes**:

- **Motor de Tasación**: 79 dominios, accuracy medido, ensemble learning
- **FactCheck**: 110 países, fuentes oficiales, ClaimReview JSON-LD
- **Research**: 19 proveedores en paralelo, corroboración cruzada

**Qué falta**:

- Unificar en una sola API con credits compartidos
- Más dominios de predicción (hoy 79, expandir a 200+)
- Más fuentes de fact-checking (hoy 110 países, expandir global)
- Research API con más proveedores (hoy 19, agregar más)

**Pricing propuesto**:

- Free: 1.000 requests/mes (compartido entre las 3 APIs)
- Starter: $49/mes, 10.000 requests/mes
- Pro: $199/mes, 100.000 requests/mes, priority queue
- Enterprise: $999/mes, ilimitado, SLA, dedicated instances

**Diferenciador único**: HubSpot NO tiene APIs de predicción con accuracy medido, fact-checking multi-país, ni research multi-fuente. Esto es un mercado nuevo.

---

#### **Hub 4: Creation Hub** (equivalente Content Hub + Commerce Hub)

**Qué es**: Generación de contenido, media, apps y commerce.

**Componentes existentes**:

- Neural Media Studio (imagen/video gen)
- Video Studio (dashboard)
- ByeBut Studio (generador de apps full-stack)
- Game Dev Sidecar (assets, plugins Godot/Unity)
- Marketplace (NFT, digital goods)
- Wallet (cripto)

**Qué falta**:

- CMS multi-tenant (hoy solo landing estático)
- A/B testing (hoy no existe)
- Smart Content (personalización por segmento)
- Commerce Hub (carrito, checkout, inventory)

**Pricing propuesto**:

- Free: 10 generaciones/mes, marca visible
- Starter: $29/mes, 100 generaciones/mes, sin marca
- Pro: $99/mes, 1.000 generaciones/mes, A/B testing, Smart Content
- Enterprise: $299/mes, ilimitado, multisitio, custom branding

**Diferenciador único**: ByeBut puede generar **video**, **apps full-stack**, **game assets**, y **NFTs** — HubSpot Content Hub solo hace texto/imagen básica.

---

#### **Hub 5: Vertical Hub** (NUEVO — no existe en HubSpot)

**Qué es**: Dashboards y herramientas específicas por industria.

**Componentes existentes**:

- Family, School, Enterprise, Healthcare, Government, Retail, Casino, ESG, Carbon, TV Fleet, ZKP

**Qué falta**:

- Empaquetar cada vertical como producto vendible independiente
- Templates y onboarding por vertical
- Integraciones específicas por industria

**Pricing propuesto** (por vertical):

- Free: dashboard básico, 1 usuario
- Starter: $29/mes/vertical, 5 usuarios, features core
- Pro: $99/mes/vertical, 20 usuarios, features avanzadas
- Enterprise: $299/mes/vertical, ilimitado, custom integrations, SLA

**Diferenciador único**: HubSpot es horizontal (businesses genéricas). ByeBut puede ser **vertical-first** — atacar nichos que HubSpot ignora (healthcare con HIPAA, gobierno, casino responsable, ESG, etc.).

---

### 4.3 Estrategia de Go-to-Market: "Land and Expand"

#### Fase 1: Launch Intelligence Hub (Q1 2026)

**Objetivo**: Validar demanda de APIs de inteligencia artificial soberana.

**Acciones**:

1. Unificar Tasación + FactCheck + Research en una sola landing (`/intelligence`)
2. Implementar credits compartidos (1 credit = 1 request, cualquier API)
3. Pricing: Free 1K/mes, Starter $49, Pro $199, Enterprise $999
4. Developer docs completas (OpenAPI, SDKs, ejemplos)
5. Blog posts: "Accuracy medido vs caja negra", "Fact-checking sin Google", "Research multi-fuente"

**Target**: Devs, data scientists, compliance teams, journalists, researchers.

**Métrica de éxito**: 100 usuarios free, 10 paying customers en 3 meses.

---

#### Fase 2: Launch Agent Hub (Q2 2026)

**Objetivo**: Monetizar el swarm de agentes.

**Acciones**:

1. UI pública para configurar agentes (hoy es admin/internal)
2. Marketplace de agentes pre-hechos (por vertical: healthcare, finance, etc.)
3. Agent analytics (accuracy, usage, cost, ROI)
4. Pricing: Free 10 executions/día, Starter $49, Pro $199, Enterprise $499
5. Integraciones: Slack, Discord, WhatsApp, API

**Target**: Operations teams, marketers, sales teams, customer support.

**Métrica de éxito**: 50 usuarios free, 5 paying customers en 3 meses.

---

#### Fase 3: Launch Vertical Hubs (Q3 2026)

**Objetivo**: Atacar nichos específicos con dashboards dedicados.

**Acciones**:

1. Empezar con verticales de mayor tracción:
   - **Healthcare** (HIPAA, telemedicine, patient engagement)
   - **ESG/Carbon** (sustainability reporting, carbon credits)
   - **Education** (schools, universities, online learning)
2. Templates y onboarding por vertical
3. Integraciones específicas (EHR para healthcare, LMS para education, etc.)
4. Pricing: Free dashboard, Starter $29, Pro $99, Enterprise $299 por vertical

**Target**: Healthcare providers, sustainability officers, educators.

**Métrica de éxito**: 1 vertical con 20 paying customers en 6 meses.

---

#### Fase 4: Launch Creation Hub (Q4 2026)

**Objetivo**: Monetizar generación de contenido/media/apps.

**Acciones**:

1. CMS multi-tenant (headless, API-first)
2. A/B testing y Smart Content
3. Integraciones con Intelligence Hub (generar contenido basado en research)
4. Pricing: Free 10 generaciones/mes, Starter $29, Pro $99, Enterprise $299
5. Marketplace de templates y agentes de generación

**Target**: Marketers, content creators, developers, game studios.

**Métrica de éxito**: 100 usuarios free, 20 paying customers en 6 meses.

---

### 4.4 Diferenciadores Competitivos Clave

| Diferenciador                 | HubSpot             | ByeBut                                        | Ventaja                                 |
| ----------------------------- | ------------------- | --------------------------------------------- | --------------------------------------- |
| **Accuracy medido publicado** | No existe           | Tasación publica accuracy (incluso negativos) | Transparencia radical — confianza       |
| **Fact-checking multi-país**  | No existe           | FactCheck: 110 países, fuentes oficiales      | Crítico para compliance/desinformación  |
| **Research multi-fuente**     | No existe           | Research: 19 proveedores, corroboración       | Alternativa a Perplexity sin APIs pagas |
| **Agentes con ground truth**  | Breeze (básico)     | Oráculos con APIs reales (energy, finance)    | Agentes que aprenden de datos reales    |
| **Multi-vertical nativo**     | Horizontal          | 18 verticales con dashboards dedicados        | Nichos que HubSpot ignora               |
| **Generación de media**       | Texto/imagen básica | Imagen/video + postprocess + carbon tracking  | Más completo                            |
| **Game dev**                  | No existe           | Casino games, assets, plugins Godot/Unity     | Nuevo mercado                           |
| **Generación de apps**        | No existe           | Full-stack por lenguaje natural               | No-code/low-code superior               |
| **Blockchain/ESG**            | No existe           | Wallet, NFT, ZKP, ESG certificates            | Web3 + sustainability                   |
| **Local-first**               | Cloud-only          | Local-first + cloud (sidecars Rust)           | Privacidad, soberanía, compliance       |

---

## 5. Pricing Strategy: How to Beat HubSpot

### 5.1 Principios de Pricing

1. **Freemium funcional** — Free tier debe resolver un problema real, no ser demo vacía
2. **Límites claros** — requests/mes, usuarios, features (como HubSpot)
3. **Upgrade paths obvios** — Free → Starter → Pro → Enterprise
4. **Value-based** — cobrar por valor entregado (requests, generations, executions)
5. **Annual discount** — 10-20% descuento por pago anual (lock-in)
6. **No onboarding fee** — ByeBut es self-service (vs HubSpot $1.500-$3.500)

---

### 5.2 Pricing Propuesto por Hub

#### Customer Hub (CRM base)

| Tier           | Precio        | Usuarios  | Contactos | Features                                    |
| -------------- | ------------- | --------- | --------- | ------------------------------------------- |
| **Free**       | $0            | 2         | 1.000     | Marca visible, campos básicos               |
| **Starter**    | $15/seat/mes  | Ilimitado | Ilimitado | Sin marca, campos custom, permisos          |
| **Pro**        | $75/seat/mes  | Ilimitado | Ilimitado | Data enrichment, workflows, reports         |
| **Enterprise** | $150/seat/mes | Ilimitado | Ilimitado | SSO, custom objects, SLA, dedicated support |

**vs HubSpot**: Mismo precio, pero ByeBut incluye Intelligence Hub credits (1.000 requests/mes gratis).

---

#### Agent Hub

| Tier           | Precio   | Executions/mes | Agentes            | Features                      |
| -------------- | -------- | -------------- | ------------------ | ----------------------------- |
| **Free**       | $0       | 300 (10/día)   | 5 básicos          | Accuracy medido, logs         |
| **Starter**    | $49/mes  | 1.000          | 20 pre-hechos      | Duo Engine, analytics         |
| **Pro**        | $199/mes | 10.000         | 45 todos           | Custom agents, priority queue |
| **Enterprise** | $499/mes | Ilimitado      | Custom + dedicated | SLA, on-premise option        |

**vs HubSpot Agent Hub**: HubSpot cobra por seat + créditos. ByeBut cobra por executions (más justo — pagás por uso real).

---

#### Intelligence Hub

| Tier           | Precio   | Requests/mes | APIs             | Features                           |
| -------------- | -------- | ------------ | ---------------- | ---------------------------------- |
| **Free**       | $0       | 1.000        | Todas            | Accuracy medido, rate limit 60/min |
| **Starter**    | $49/mes  | 10.000       | Todas            | Priority queue, no cold start      |
| **Pro**        | $199/mes | 100.000      | Todas            | Dedicated instances, SLA           |
| **Enterprise** | $999/mes | Ilimitado    | Custom endpoints | On-premise, custom models          |

**vs HubSpot**: HubSpot NO tiene esto. Es un mercado nuevo.

---

#### Creation Hub

| Tier           | Precio   | Generations/mes | Features                                |
| -------------- | -------- | --------------- | --------------------------------------- |
| **Free**       | $0       | 10              | Marca visible, calidad estándar         |
| **Starter**    | $29/mes  | 100             | Sin marca, calidad alta, postprocess    |
| **Pro**        | $99/mes  | 1.000           | A/B testing, Smart Content, video gen   |
| **Enterprise** | $299/mes | Ilimitado       | Multisitio, custom branding, API access |

**vs HubSpot Content Hub**: HubSpot cobra $450-1.500/mes por Pro/Enterprise. ByeBut puede ser más barato y ofrecer video gen + apps.

---

#### Vertical Hub (por vertical)

| Tier           | Precio/vertical | Usuarios  | Features                             |
| -------------- | --------------- | --------- | ------------------------------------ |
| **Free**       | $0              | 1         | Dashboard básico, datos de ejemplo   |
| **Starter**    | $29/mes         | 5         | Features core, reportes              |
| **Pro**        | $99/mes         | 20        | Features avanzadas, integraciones    |
| **Enterprise** | $299/mes        | Ilimitado | Custom integrations, SLA, onboarding |

**vs HubSpot**: HubSpot no tiene verticales dedicados. ByeBut puede atacar nichos.

---

### 5.3 Bundles y Cross-Sell

#### Bundle 1: "Starter Platform" — $99/mes

- Customer Hub Starter (1 seat)
- Agent Hub Starter (1.000 executions)
- Intelligence Hub Starter (10.000 requests)
- Creation Hub Starter (100 generations)

**Ahorro**: 20% vs comprar por separado.

---

#### Bundle 2: "Pro Platform" — $299/mes

- Customer Hub Pro (3 seats)
- Agent Hub Pro (10.000 executions)
- Intelligence Hub Pro (100.000 requests)
- Creation Hub Pro (1.000 generations)
- 1 Vertical Hub Starter

**Ahorro**: 25% vs comprar por separado.

---

#### Bundle 3: "Enterprise Platform" — $999/mes

- Customer Hub Enterprise (ilimitado)
- Agent Hub Enterprise (ilimitado)
- Intelligence Hub Enterprise (ilimitado)
- Creation Hub Enterprise (ilimitado)
- 3 Vertical Hubs Enterprise
- SLA, dedicated support, onboarding

**Ahorro**: 30% vs comprar por separado.

---

## 6. Roadmap de Implementación

### Q1 2026: Intelligence Hub Launch

- [ ] Unificar APIs en una sola landing (`/intelligence`)
- [ ] Implementar credits compartidos (tabla `credits`, `credit_transactions`)
- [ ] Pricing page con 4 tiers
- [ ] Developer docs (OpenAPI, SDKs, ejemplos)
- [ ] Blog posts de lanzamiento
- [ ] Integración con Customer Hub (auth, orgs, subscriptions)

**Entregable**: Intelligence Hub vendible con pricing self-service.

---

### Q2 2026: Agent Hub Launch

- [ ] UI pública para configurar agentes (`/agents`)
- [ ] Agent marketplace (agentes pre-hechos por vertical)
- [ ] Agent analytics dashboard (`/dashboard/agents`)
- [ ] Pricing: Free/Starter/Pro/Enterprise
- [ ] Integraciones: Slack, Discord, WhatsApp, API
- [ ] Docs de agentes (contratos, inputs/outputs, examples)

**Entregable**: Agent Hub vendible con marketplace.

---

### Q3 2026: Vertical Hubs Launch (Healthcare + ESG)

- [ ] Empaquetar Healthcare vertical como producto (`/healthcare`)
- [ ] Empaquetar ESG vertical como producto (`/esg`)
- [ ] Templates y onboarding por vertical
- [ ] Integraciones específicas (EHR mock, sustainability frameworks)
- [ ] Pricing por vertical
- [ ] Case studies y testimonials

**Entregable**: 2 verticales vendibles con traction.

---

### Q4 2026: Creation Hub Launch

- [ ] CMS multi-tenant (headless API + visual editor)
- [ ] A/B testing y Smart Content
- [ ] Integración con Intelligence Hub (generar contenido basado en research)
- [ ] Pricing: Free/Starter/Pro/Enterprise
- [ ] Marketplace de templates
- [ ] Video gen avanzado (Neural Media Studio)

**Entregable**: Creation Hub vendible compitiendo con HubSpot Content Hub.

---

### 2027: Customer Hub + Bundles

- [ ] Customer Hub completo (data enrichment, workflows, custom objects)
- [ ] Bundles (Starter/Pro/Enterprise Platform)
- [ ] Cross-sell automation ("Ya tenés Intelligence → probá Agent Hub")
- [ ] Enterprise onboarding ($1.500 fee, como HubSpot)
- [ ] Marketplace de integraciones

**Entregable**: Plataforma completa compitiendo con HubSpot.

---

## 7. Métricas de Éxito

### North Star Metric

**Monthly Recurring Revenue (MRR)** — objetivo: $100K MRR en 12 meses.

### Leading Indicators

| Métrica                  | Target Q1 | Target Q2 | Target Q3 | Target Q4 |
| ------------------------ | --------- | --------- | --------- | --------- |
| **Free users**           | 500       | 2.000     | 5.000     | 10.000    |
| **Paying customers**     | 10        | 50        | 150       | 500       |
| **MRR**                  | $5K       | $25K      | $75K      | $100K     |
| **API requests/mes**     | 100K      | 1M        | 10M       | 50M       |
| **Agent executions/mes** | 10K       | 100K      | 1M        | 5M        |
| **Generations/mes**      | 1K        | 10K       | 100K      | 500K      |
| **Vertical customers**   | 0         | 5         | 20        | 50        |

### Retention Metrics

- **Activation rate**: % de free users que hacen su primera request/generation/execution en < 24h
- **Conversion rate**: % de free users que pagan en < 30 días
- **Churn rate**: % de paying customers que cancelan en < 90 días
- **Expansion rate**: % de customers que upgrade de tier en < 6 meses
- **NPS**: Net Promoter Score (target > 50)

---

## 8. Riesgos y Mitigaciones

| Riesgo                                          | Probabilidad | Impacto | Mitigación                                                                     |
| ----------------------------------------------- | ------------ | ------- | ------------------------------------------------------------------------------ |
| **Mercado no valida demanda de APIs soberanas** | Media        | Alto    | Empezar con Intelligence Hub (Q1), validar con 100 users antes de escalar      |
| **Agentes no son lo suficientemente buenos**    | Media        | Alto    | Accuracy medido publicado + ground truth oráculos = diferenciador real         |
| **Verticales no tienen traction**               | Alta         | Medio   | Empezar con Healthcare/ESG (mayor demanda), validar antes de escalar           |
| **Competencia de HubSpot (copian features)**    | Baja         | Alto    | ByeBut tiene 18 verticales + APIs soberanas que HubSpot no puede copiar rápido |
| **Costos de infraestructura (sidecars, LLM)**   | Media        | Medio   | Local-first + providers gratuitos (Groq, Gemini) = costos bajos                |
| **Onboarding complejo**                         | Media        | Medio   | Self-service + docs + templates = time-to-value < 5 min                        |

---

## 9. Conclusión: Por qué ByeBut puede Ganar

### 9.1 Lo que HubSpot hace bien (y debemos copiar)

1. **Freemium funcional** — Free tier resuelve problema real
2. **Límites claros** — requests/mes, usuarios, features
3. **Upgrade paths obvios** — Free → Starter → Pro → Enterprise
4. **Bundles con descuento** — incentiva cross-sell
5. **Developer docs** — facilita adopción
6. **Onboarding guiado** — time-to-value < 5 min

### 9.2 Lo que ByeBut hace mejor (y debemos explotar)

1. **Accuracy medido publicado** — transparencia radical (HubSpot no tiene)
2. **Multi-vertical nativo** — 18 verticales vs 1 horizontal (HubSpot no puede escalar a nichos)
3. **APIs soberanas** — predicción, fact-checking, research (HubSpot no tiene)
4. **Agentes con ground truth** — oráculos con APIs reales (HubSpot Breeze es básico)
5. **Generación de media** — video, apps, game assets (HubSpot solo texto/imagen)
6. **Local-first** — privacidad, soberanía, compliance (HubSpot es cloud-only)
7. **Blockchain/ESG** — wallet, NFT, ZKP, certificates (HubSpot no tiene)

### 9.3 La jugada maestra

**Posicionamiento**: "El HubSpot del Sur Global — plataforma agéntica multi-vertical con IA soberana, accuracy medido y pricing justo."

**Estrategia**:

1. **Q1**: Launch Intelligence Hub (validar demanda de APIs soberanas)
2. **Q2**: Launch Agent Hub (monetizar swarm de agentes)
3. **Q3**: Launch 2 Vertical Hubs (Healthcare + ESG, validar nichos)
4. **Q4**: Launch Creation Hub (competer con Content Hub)
5. **2027**: Customer Hub + Bundles (plataforma completa)

**Diferenciador final**: ByeBut no compite con HubSpot en "CRM + marketing". ByeBut compite en **"inteligencia artificial soberana + multi-vertical + accuracy medido"** — un mercado que HubSpot no puede atacar sin cannibalizarse.

---

## 10. Próximos Pasos Inmediatos

1. **Validar demanda**: Hablar con 20 potential customers (devs, data scientists, compliance teams) sobre Intelligence Hub
2. **Implementar credits**: Tabla `credits`, `credit_transactions`, API de compra
3. **Unificar landing**: Crear `/intelligence` con las 3 APIs (Tasación, FactCheck, Research)
4. **Pricing page**: Free/Starter/Pro/Enterprise con credits compartidos
5. **Developer docs**: OpenAPI spec, SDKs (JS, Python), ejemplos
6. **Blog launch**: "Accuracy medido vs caja negra", "Fact-checking sin Google", "Research multi-fuente"

**Timeline**: 4 semanas para tener Intelligence Hub vendible.

---

> **Nota**: Este análisis asume que ByeBut tiene capacidad de ejecución (sidecars, agentes, APIs) y que el mercado valida la demanda de "IA soberana" (privacidad, accuracy medido, multi-país). Si la demanda no se valida, pivotar a verticales específicos (Healthcare, ESG) antes de escalar Intelligence Hub.
