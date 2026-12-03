# Verticales Expansion — 16 Nuevos Verticales ByeBut

> Fecha: 2026-12-01
> Objetivo: Crear 16 verticales nuevos (6 de HubSpot + 10 únicos) usando el swarm de agentes.
> Estrategia: Delegación paralela al swarm con auto-reparación vía Gemini/Grok si un agente falla.

---

## 1. Los 16 Verticales

### 1.1 Verticales de HubSpot (los que faltan)

| #   | Vertical          | Equivalente HubSpot | Features Core                                                              | Integraciones Clave                            |
| --- | ----------------- | ------------------- | -------------------------------------------------------------------------- | ---------------------------------------------- |
| 1   | **Marketing Hub** | Marketing Hub       | Email marketing, ads, forms, landing pages, workflows, SEO, lead scoring   | Mailchimp, Google Ads, Meta Ads, HubSpot Forms |
| 2   | **Sales Hub**     | Sales Hub           | CRM de ventas, pipelines, sequences, quotes, meetings, forecasting         | Salesforce, Pipedrive, Gmail, Outlook, Zoom    |
| 3   | **Service Hub**   | Service Hub         | Tickets, knowledge base, feedback, chat, SLA, CSAT                         | Zendesk, Intercom, Freshdesk, Slack            |
| 4   | **Content Hub**   | Content Hub         | CMS multi-tenant, blogs, landing pages, A/B testing, Smart Content         | WordPress, Ghost, Webflow, Contentful          |
| 5   | **Data Hub**      | Data Hub            | Data sync, enrichment, data quality, deduplication, custom objects         | Clearbit, ZoomInfo, Segment, Census            |
| 6   | **Revenue Hub**   | Revenue Hub         | CPQ, invoicing, payments orchestration, subscriptions, usage-based billing | Stripe, Chargebee, Zuora, Recurly              |

### 1.2 Verticales Únicos (que HubSpot no tiene)

| #   | Vertical              | Nicho                | Features Core                                           | Integraciones Clave                              | Conexión ByeBut              |
| --- | --------------------- | -------------------- | ------------------------------------------------------- | ------------------------------------------------ | ---------------------------- |
| 7   | **Logistics Hub**     | Transporte/Logística | Flotas, rutas, última milla, tracking, warehouse        | SAP, Oracle, Samsara, Geotab                     | tv-fleet (device-agent)      |
| 8   | **Manufacturing Hub** | Manufactura          | Plantas, producción, calidad, mantenimiento, OEE        | SAP, Siemens, Rockwell, IoT sensors              | rust-sidecar-core (CO2)      |
| 9   | **Agro Hub**          | Agricultura          | Campo, cosechas, clima, trazabilidad, mercado           | John Deere, Climate FieldView, satellite imagery | Tasación (EnergySystems)     |
| 10  | **Energy Hub**        | Energía              | Plantas, grids, renovables, eficiencia, BEDS            | SCADA, smart meters, weather APIs                | tv-fleet + BEDS strategy     |
| 11  | **Fintech Hub**       | Banca/Fintech        | Scoring crediticio, lending, payments, compliance       | KYC providers, credit bureaus, payment gateways  | Tasación (Finance domain)    |
| 12  | **Legal Hub**         | Legal                | Casos, contratos, compliance, e-discovery               | DocuSign, Westlaw, Clio, court APIs              | FactCheck (legal claims)     |
| 13  | **Real Estate Hub**   | Inmobiliaria         | Propiedades, tasación, CRM inmobiliario, marketing      | MLS, Zillow, Rightmove, property APIs            | Tasación (RealEstate domain) |
| 14  | **Hospitality Hub**   | Turismo/Hotelería    | Reservas, guest experience, revenue management, reviews | Booking.com, Expedia, Airbnb, PMS systems        | Casino (responsible gaming)  |
| 15  | **Nonprofit Hub**     | ONG/Nonprofit        | Donaciones, voluntariado, impacto, grants, transparency | Donorbox, Every.org, Salesforce Nonprofit        | ESG + Carbon tracking        |
| 16  | **Sports Hub**        | Deportes             | Clubes, ligas, fan engagement, tickets, merchandising   | Ticketmaster, FIFA, league APIs, fan CRMs        | Casino (fan engagement)      |

---

## 2. Estructura de Cada Vertical

Cada vertical sigue el patrón de los existentes (`/dashboard/family`, `/dashboard/school`, etc.):

```
landing-next/src/app/dashboard/{vertical}/
  page.tsx                    # Dashboard principal
  {feature-1}/page.tsx        # Feature 1
  {feature-2}/page.tsx        # Feature 2
  {feature-3}/page.tsx        # Feature 3

landing-next/src/components/{vertical}/
  {Component1}.tsx
  {Component2}.tsx
  {Component3}.tsx

server/routes/{vertical}.ts   # API routes específicas
supabase/migrations/{vertical}_*.sql  # Tablas específicas
```

**Mínimo viable por vertical**:

- 1 página principal con KPIs
- 3-5 sub-páginas de features
- 3-5 componentes reutilizables
- 1 route file Express con endpoints CRUD
- 1-2 migraciones SQL
- Integración con billing (Mercado Pago)
- Auth y org-scoping (patrón existente)

---

## 3. Estrategia de Delegación al Swarm

### 3.1 Fases de Delegación

**Fase 1: Especificación (esta sesión)**

- Crear este documento con los 16 verticales
- Definir features, integraciones, conexiones

**Fase 2: Generación de Código (próxima sesión)**

- Delegar cada vertical al swarm usando `POST /api/v1/subagents/execute`
- Usar `CodeGenerationAgent` para generar páginas/componentes
- Usar `PlanningAgent` para descomponer en tasks
- Usar `PatchAgent` para aplicar cambios

**Fase 3: Verificación y Auto-Reparación**

- Usar `UnitTestAgent`, `E2ETestAgent`, `CompilerFixAgent` para verificar
- Si falla, consultar a Gemini/Grok vía `WebSearchAgent` o LLM directo
- Auto-reparar y reintentar

### 3.2 Endpoints del Swarm

```bash
# Ejecutar tarea síncrona
POST http://127.0.0.1:8084/api/v1/subagents/execute
Headers: X-Sidecar-Key: <key>
Body: {
  "task_type": "code_generation",
  "agent_name": "CodeGenerationAgent",
  "parameters": {
    "instruction": "...",
    "files": [...],
    "context": {...}
  },
  "background": false
}

# Ejecutar tarea asíncrona (background)
POST http://127.0.0.1:8084/api/v1/subagents/tasks
Body: { "task_type": "...", "agent_name": "...", "parameters": {...} }

# Poll resultado
GET http://127.0.0.1:8084/api/v1/subagents/tasks/{task_id}
```

### 3.3 Auto-Reparación con Gemini/Grok

Si un agente falla:

1. Capturar el error
2. Consultar a Gemini/Grok vía `WebSearchAgent` o LLM sidecar (:8092)
3. Generar fix sugerido
4. Aplicar con `PatchAgent`
5. Reintentar

**Agentes de apoyo**:

- `WebSearchAgent` — búsqueda web para contexto
- `CompilerFixAgent` — arregla errores de compilación
- `PatchAgent` — aplica parches de código
- `UnitTestAgent` — genera tests
- `E2ETestAgent` — tests end-to-end
- `DocumentationAgent` — genera docs

---

## 4. Priorización (Orden de Implementación)

### Tier 1 — Máximo impacto, conexión directa con activos existentes

1. **Real Estate Hub** — conecta con Tasación (RealEstate domain)
2. **Fintech Hub** — conecta con Tasación (Finance domain) + FactCheck
3. **Energy Hub** — conecta con tv-fleet + BEDS strategy
4. **Logistics Hub** — conecta con tv-fleet (device-agent)

### Tier 2 — Alto impacto, mercado grande

5. **Marketing Hub** — equivalente HubSpot, mercado masivo
6. **Sales Hub** — equivalente HubSpot, mercado masivo
7. **Service Hub** — equivalente HubSpot, mercado masivo
8. **Agro Hub** — conecta con Tasación (EnergySystems) + clima

### Tier 3 — Nichos especializados

9. **Manufacturing Hub** — industria, alto ticket
10. **Legal Hub** — conecta con FactCheck (legal claims)
11. **Hospitality Hub** — turismo, estacional
12. **Nonprofit Hub** — conecta con ESG + Carbon

### Tier 4 — Innovación / diferenciación

13. **Content Hub** — CMS multi-tenant (compite con HubSpot)
14. **Data Hub** — data sync/enrichment (compite con HubSpot)
15. **Revenue Hub** — CPQ/invoicing (compite con HubSpot)
16. **Sports Hub** — fan engagement, nicho nuevo

---

## 5. Criterios de Éxito por Vertical

Cada vertical se considera "completo" cuando:

- [ ] Página principal con KPIs y datos de ejemplo
- [ ] 3-5 sub-páginas de features funcionales
- [ ] 3-5 componentes reutilizables
- [ ] API routes Express con CRUD básico
- [ ] Migraciones SQL aplicadas
- [ ] Auth y org-scoping funcionando
- [ ] Integración con billing (Mercado Pago) — checkout funciona
- [ ] Tests unitarios pasando (mínimo 5 tests)
- [ ] Documentación básica (README o docs)
- [ ] Responsive design (mobile-friendly)

## Estado de conexión al backend

Las pantallas de real-estate, fintech, energy, logistics, sales, service, agro, manufacturing, legal, hospitality, nonprofit y revenue usan un panel CRUD compartido contra sus tablas `*_items`, con organización explícita y exportación CSV. Sports usa su API protegida por organización; Marketing consume campañas y cola reales (la cola no publica por sí sola); Content lee publicaciones publicadas del CMS. Data solo ofrece la solicitud de exportación de datos personales: no hay backend conectado de sincronización/enrichment para un Data Hub. El contrato de fuentes y sincronización está en `docs/DATA_HUB_SOURCES_SYNC_CONTRACT.md`.

Esto deja las 16 pantallas conectadas a servicios existentes o a CRUD persistido, pero no satisface todos los criterios de éxito de este plan. Las 13 migraciones de tablas verticales ya están aplicadas y se verificaron en el proyecto remoto (tablas, RLS y políticas por membresía). Siguen pendientes los workflows de dominio e integraciones externas, la implementación de Data Hub, pruebas por vertical y precios/checkout Mercado Pago aprobados. No se conectan cobros sin contratos y precios validados.

---

## 6. Auto-Reparación: Protocolo de Falla

Cuando un agente falla al generar un vertical:

1. **Capturar error**: Guardar `task_id`, `agent_name`, `error`, `parameters`
2. **Consultar LLM**: Usar `WebSearchAgent` o LLM sidecar para obtener sugerencia de fix
3. **Aplicar fix**: Usar `PatchAgent` para aplicar el fix sugerido
4. **Reintentar**: Volver a ejecutar la tarea original
5. **Escalar**: Si falla 3 veces, marcar como `blocked` y notificar

**Prompt de auto-reparación**:

```
El agente {agent_name} falló al ejecutar la tarea {task_type}.
Error: {error}
Contexto: {parameters}

Por favor, sugiere un fix concreto para que la tarea pueda completarse.
Si el problema es de código, proporciona el diff exacto.
Si el problema es de configuración, proporciona los pasos a seguir.
```

---

## 7. Próximos Pasos

1. **Revisar este documento** con el usuario
2. **Crear script de delegación** (`scripts/delegate-verticals.mjs`)
3. **Ejecutar Fase 2**: Delegar Tier 1 (4 verticales) al swarm
4. **Monitorear**: Verificar resultados, auto-reparar fallos
5. **Iterar**: Completar Tier 1, luego Tier 2, etc.

**Timeline estimado**: 2-3 semanas por tier (dependiendo de capacidad del swarm).
