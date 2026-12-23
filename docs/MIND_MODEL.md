# Mind Model — la capa que modela mentes (humanas y de agentes)

**Estado**: spec · **Fecha**: 2026-12-21
**Origen**: sesión de razonamiento con el usuario — "siempre marcamos individualmente razonar, coherencia, lógica; falta lo que las conecta a un núcleo". El núcleo propuesto: **teoría de la mente operacionalizada con el mismo loop predictivo que ya corre para el sistema**.

## 1. La tesis

Hoy ByeBut verifica propiedades *una por una* (razonar, coherencia, lógica, evidencia, frescura) porque no declara el principio que las genera. Ese principio existe y ya está en el repo: **hipótesis → predicción → evidencia → actualización de creencia**. El prediction engine lo corre sobre métricas del sistema; el Mind Model lo extiende a **estados de creencia de actores** — humanos y agentes.

Toda propiedad "blanda" colapsa en una sola pregunta operativa:

> **¿Qué predice cada actor que va a pasar, y qué evidencia lo confirmaría o refutaría?**

**Alcance**: esta capa es de la **plataforma entera**, no de un vertical — control parental es donde más duele equivocarse, pero el mismo loop corre para marketplace, casino responsable, studio, fintech y el propio código. Y los "actores" incluyen a los agentes que escriben el código: sus razonamientos (capturados vía `last_assistant_message` en el event stream) y las palabras del operador (`prompt` en `UserPromptSubmit`) ya son señales persistidas.

- Coherencia de un dashboard = no contradice lo que el usuario ya aprendió a esperar.
- Lógica de una feature = el flujo coincide con el modelo mental del usuario.
- Evidencia de una decisión del swarm = actualiza el modelo del agente, no solo el estado del código.
- Trust score del IP Trust Layer = el modelo de credibilidad hecho público.

## 2. Los dos actores

### 2.1 Psicología del usuario (mind modeling humano)

No es terapia ni "leer la mente": es **modelar qué cree, qué teme y qué haría** el humano que usa el sistema, con evidencia. ByeBut ya tiene pedazos que son esto aplicado, sin nombre:

| Pieza existente | Qué modela hoy (implícito) |
|---|---|
| `SOCIAL_ENGINEERING_DETECTOR` (`docs/`) | Psicología adversarial: cómo explotan sesgos cognitivos |
| Familia / menores / screen-time / age verification | Psicología del desarrollo |
| `user_consents` + registro verificable | Qué acepta y bajo qué evidencia de identidad |
| Parental control (núcleo del producto) | Modelo del adulto sobre el niño y viceversa |
| Claims audit / three-lenses | Psicología del conocimiento (creer sin base) |
| IP Trust Layer (trust score, buena fe, counter-notice) | Psicología de la confianza entre desconocidos |

### 2.2 Psicología de los agentes (incentivos del swarm)

El swarm toma decisiones reales: qué agente ejecuta, qué se publica, qué se prioriza. Eso es **diseño de incentivos** — la psicología conductual de agentes. Un agente que aprende pero no tiene modelo de qué lo recompensa deriva. Piezas existentes:

| Pieza existente | Qué modela hoy (implícito) |
|---|---|
| Evolution Ledger (`docs/EVOLUTION_LEDGER.md`) | Propuestas → debate duo → decisión humana |
| `swarmDecisionStore`, métricas de ejecución por agente | Qué agente rinde en qué task_type |
| `training_feedback`, `cross_agent_insights`, `unknown_unknowns` | Qué aprendió cada agente y qué le falta |
| Duo traces (`.agents/data/duo/`) | Cuándo un agente propone y otro refuta |
| `agentVc` / glyphs | Credenciales = "identidad" del agente |

### 2.3 Psicología del operador (el actor cero)

El actor más importante que el sistema no modela hoy es **el humano que lo dirige**. `session-direction` y `selection-pressure` asumen que el humano guía al swarm, pero eso es *comando*, no *modelo*. Un Mind Model completo incluye `actor_type='operator'`: qué está optimizando esta semana, qué rechazó antes y por qué, qué le genera duda. El swarm que sabe qué cree su jefe predice mejor qué trabajo vale la pena — y deja de ejecutar tareas que el operador ya descartó mentalmente. Nunca para manipularlo: para servir mejor su intención declarada.

### 2.4 El entorno (actores no-humanos externos)

Las señales internas (§3) miden solo lo que pasa *dentro* del ecosistema. El modelo también necesita creencias sobre **el mundo exterior**: competidores, mercado, regulación, contexto local. Eso vive en `env_beliefs` (ver §4.3) alimentado por el catálogo de fuentes externas `docs/EXTERNAL_SIGNALS_SOURCES.md` (109 fuentes en 12 nichos, con tiers de confianza y metodología anti-trucha).

## 3. Inventario de señales (verificado en disco)

### 3.1 Señales internas (ya persistidas)

| Señal | Dónde vive | Qué infiere |
|---|---|---|
| Navegación y clicks en landing | `landing_navigation_events` + `POST /api/v1/landing/intelligence/track` | Atención, interés, fricción, abandono |
| Conversión / funnel | `revenue_conversion_events`, `public.leads` | Qué mensaje/vertical convence |
| Churn | `churn_predictions` | Riesgo de abandono por usuario/org |
| Comportamiento de dispositivos | `device_telemetry`, `device_telemetry_samples` | Rutinas, horarios, anomalías familiares |
| Feedback de tareas | `learning_feedback`, `training_feedback` | Satisfacción/calidad percibida |
| Consentimientos | `user_consents` (+hash de documento) | Qué acepta y con qué convicción |
| Outcomes del swarm | trazas duo, task results, evolution proposals | Performance real por agente/task_type |
| Social guard | `server/routes/socialGuard.ts` | Intento de manipulación en curso |
| Reportes de PI / strikes | `ip_reports`, `ip_strikes` (IP Trust Layer) | Confianza del actor en el ecosistema |
| Dirección de sesión | `.agents/rules/session-direction.md`, turns del agente | Qué está priorizando el operador ahora |
| **Razonamiento del agente** | `event_stream` → `last_assistant_message` (hook `Stop`, ingest.mjs) | Hipótesis, decisiones, dudas del agente que trabaja en el código — cognition signal, no solo métrica |
| **Palabras del operador** | `event_stream` → `prompt` (hook `UserPromptSubmit`) | Intención declarada del humano — materia prima de `actor_type='operator'` |

### 3.2 Señales externas (mundo fuera de las paredes)

Catálogo completo con tiers de verificación en `docs/EXTERNAL_SIGNALS_SOURCES.md`. Resumen por nicho:

| Nicho | Qué enseña | Ejemplo de belief |
|---|---|---|
| Marketplaces (12 fuentes) | Trust & safety, notice&takedown, protección de compra | "Temu separa reporte de PI de reporte de fraude — ByeBut también debe" |
| Parental control (10) | Qué monitorea cada incumbente, pricing, límites éticos | "Qustodio vende alertas filtradas por severidad — nuestro social-guard debe igual" |
| EdTech (8) | Qué ven los padres, FERPA/COPPA, incentivos en aula | "ClassDojo usa economía de incentivos — aplica a gamificación familiar" |
| ESG/carbono (10) | Cómo se *califica* un crédito de carbono de verdad | "Sylvera ratea créditos con datos satelitales — nuestro CO2 tracker puede aspirar a eso" |
| Gaming responsable (8) | Auto-exclusión, blocking, regulación UK/UY | "BetBlocker es gratis y estándar — nuestro casino necesita equivalente" |
| Swarm/agentes IA (12) | Cómo otros orquestan agentes, evals, observabilidad | "LangSmith mide calidad de agente con traces — benchmark para nuestro swarm" |
| Predicción/incertidumbre (8) | Scoring rules, calibración, superforecasting | "Metaculus puntúa con log-score — nuestro prediction engine debería adoptar" |
| Creadores/video (10) | Modelos de créditos, pricing, políticas de monetización | "Runway cobra por segundo generado — referencia para ByeBut Studio" |
| Pagos/fintech LatAm (10) | Mercado Pago, DGI, BCU, PCI DSS — regulación y fees reales | "MP UY cobra X% por cobro — input directo para pricing del carbon marketplace" |
| App stores (7) | Reglas de Apple/Play, distribución alternativa | "Apple exige account deletion — requisito para nuestro submit" |
| Diseño/UX (8) | Investigación basada en evidencia, patrones de conversión | "Baymard: el 70% del abandono es por UX de checkout — priorizar" |
| Legal/compliance (7) | DMCA, GDPR, Ley 18.331, OWASP, SOC2 | "Uruguay exige registro de base de datos en Agesic — checklist de compliance" |

**Regla de ingesta**: una señal externa solo se convierte en `env_belief` si pasa la metodología anti-trucha del catálogo §0 — fuente T1 (primaria: la propia empresa/regulación/ley) o ≥2 T2 independientes, con `source_urls[]` + `fetched_at` + `falsifier`. El research service (:8087, 19 proveedores corroborados) hace el fetch; el fact-checker verifica claims; el LLM solo resume, nunca afirma sin URL.

## 4. El modelo propuesto

### 4.1 Tabla `actor_beliefs` (borrador de schema)

```sql
actor_beliefs (
  id uuid pk,
  actor_type text check (actor_type in ('user','agent','org','operator','market')),
  actor_key text not null,          -- user_id | agent_name | org_id
  belief_key text not null,         -- 'prefiere_dashboard_agro', 'confia_en_precios', 'rinde_en_duo_patch'…
  belief_value jsonb not null,      -- valor + distribución si aplica
  confidence numeric not null,      -- 0..1 calibrado contra outcomes reales
  evidence_count int not null default 0,
  last_evidence_at timestamptz,
  last_updated_at timestamptz,
  falsifier text,                   -- qué observación refutaría esta creencia
  unique (actor_type, actor_key, belief_key)
)
```

Reglas:

- **Toda creencia declara su falsador**: si no se puede decir qué la refutaría, no es una creencia — es una suposición. Misma regla que "claims" en three-lenses.
- **Confidence calibrada**: se valida contra outcomes reales (¿el usuario volvió? ¿el agente convergió?), no contra intuición del modelo.
- **Append-only de evidencia**: cada actualización referencia el evento que la produjo (mismo principio que `ip_report_events`).

### 4.2 El loop (idéntico al del sistema, otro substrato)

```
señales → hipótesis de creencia → predicción (qué hará el actor)
        → evidencia (qué hizo) → actualización de confidence
        → decisión (qué mostrar / a quién / cuándo / qué agente usar)
```

### 4.3 Tabla `env_beliefs` (creencias sobre el entorno)

Misma estructura que `actor_beliefs` pero con campos extra de procedencia — porque el riesgo aquí no es privacidad sino **calidad del dato**:

```sql
env_beliefs (
  id uuid pk,
  domain text not null,             -- 'competitor.temu' | 'regulation.uy' | 'market.payments_latam'…
  belief_key text not null,         -- 'temu.separa_reporte_ip_de_fraude' | 'mp.uy_fee_cobro'…
  belief_value jsonb not null,
  confidence numeric not null,
  source_urls text[] not null,      -- procedencia verificable — NUNCA vacío
  fetched_at timestamptz not null,  -- cuándo se verificó contra la fuente
  tier_min text not null,           -- tier más débil usado ('T1'|'T2')
  falsifier text not null,          -- qué evento refutaría (ej. 'temu cambia su IP policy')
  last_updated_at timestamptz,
  unique (domain, belief_key)
)
```

Reglas adicionales:

- **Ningún `env_belief` sin `source_urls`**: el claim es la URL fechada, no la opinión del modelo.
- **Freshness dura**: `fetched_at` > 90 días → confidence decae automáticamente (misma regla freshness de three-lenses).
- **Re-verify on event**: si un competidor lanza una feature detectada vía GDELT/news, se re-scrapean sus páginas clave antes de actualizar el belief.
- **Ingesta**: research service (:8087) para fetch multi-fuente corroborado + fact-checker para claims numémicos/nombres. LLM solo resume señales ya verificadas.

## 5. Qué decisiones cambia (mapping a superficies reales)

| Decisión hoy | Con Mind Model |
|---|---|
| Qué sección mostrar en landing | La que el segmento predice que resuelve su miedo actual (confianza, precio, soporte) |
| A quién enviar a qué dashboard | Routing por perfil de creencias, no solo por rol |
| Qué agente del swarm toma una task | Routing por `belief` de performance por task_type (ya existe la materia prima en métricas) |
| Cuándo notificar | Solo cuando la creencia "le importa ahora" cruza un umbral — anti-fatiga |
| Pricing/upsell | Basado en valor percibido inferido, no en features listadas |
| IP Trust / marketplace | Trust score alimenta matching y defaults de visibilidad |
| Menores/familia | Detección de cambios de estado (frustración, evasión, fatiga) → sugerir a padres |

## 6. Límites (innegociables)

- **Privacidad por diseño**: el modelo corre sobre datos que el usuario ya consintió (`user_consents`); nunca se infiere estado mental de menores sin flujo parental explícito — ByeBut es *control parental*, la confianza es el producto.
- **No manipulación oscura**: el Mind Model optimiza *servir mejor*, no explotar sesgos. Si una decisión solo funciona porque engaña al usuario, está prohibida — mismo estándar que `claims` audit.
- **Explicable**: toda decisión derivada del modelo debe poder responder "¿por qué me mostrás esto?" con las creencias y evidencias que la produjeron.
- **Opt-out**: el usuario puede ver y borrar sus `actor_beliefs` (derecho de acceso/rectificación).

## 7. Fases

- **Fase 0 (esta spec)**: inventario de señales + schema propuesto + límites. ✅
- **Fase 1 — Agentes primero** (más barato, datos ya existen): consolidar métricas de ejecución por agente/task_type en `actor_beliefs` con `actor_type='agent'`; usarlo para routing del swarm y priorización del Evolution Ledger. Sin datos nuevos — solo re-empaquetar lo que ya se mide.
- **Fase 1.5 — Operador**: `actor_type='operator'` — consolidar `session-direction`, turnos del agente y decisiones descartadas en beliefs sobre qué prioriza el humano. Barato (datos ya existen) y alto impacto: el swarm deja de ejecutar lo ya descartado.
- **Fase 1.6 — Entorno** ✅ (pipeline live 2026-12-21): `env_beliefs` + `external_signal_snapshots` migradas; `server/services/envSignals.ts` + rutas `/api/v1/env-signals/*`; catálogo `docs/EXTERNAL_SIGNALS_SOURCES.md` (109 fuentes) → registro `.harness/external-sources.json` (`npm run signals:registry`). Pipeline verificado E2E: fetch → snapshot hasheado → extracción LLM (:8092 `/api/chat`) → validación anti-alucinación → upsert. Las señales externas no necesitan PII ni consentimiento — son públicas por definición; el riesgo es de *calidad del dato*, no de privacidad, y lo cubre la metodología anti-trucha (tiers T1/T2/T3).
- **Fase 2 — Usuarios anónimos/agregados**: beliefs a nivel segmento/cohorte desde `landing_navigation_events` + `revenue_conversion_events` (sin PII) → mejora de conversión y contenido.
- **Fase 3 — Usuarios identificados**: beliefs por user_id/org con consentimiento explícito → personalización de dashboards, notificaciones, upsell honesto.
- **Fase 4 — Menores (con custodia)**: solo vía flujo parental, modelo del *niño* como actor separado con permisos del padre.

## 8. Cómo se verifica (three lenses)

- **Wiring**: ¿las señales declaradas tienen tabla/ruta real? (inventario §3 ya verificado en disco)
- **Freshness**: cada belief lleva `last_evidence_at` + fuente — creencias viejas se degradan, no se eternizan.
- **Claims**: ninguna decisión del modelo se presenta como certeza — siempre "basado en N evidencias, confidence X%".

## 9. Relación con otras specs

- `docs/PRODUCT_VISION.md` — el ciclo idea→hipótesis→evidencia ES este loop; Mind Model le agrega el actor humano/agente como objeto de predicción.
- `docs/KEEP_HONEST.md` + three-lenses — el framework de verificación se aplica también a las creencias (frescura, claims).
- `docs/IP_TRUST_LAYER.md` — el trust score es la primera `belief` pública del ecosistema.
- Prediction sidecar (`rust-prediction-sidecar`) — candidato natural a hospedar el motor de beliefs (ya hace learning por dominio + calibration).
