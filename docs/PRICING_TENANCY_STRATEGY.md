# PRICING & TENANCY STRATEGY — Decisiones de negocio pendientes

> ⚠️ **NOTA DE ARQUITECTURA (2026-11-28)**: este documento puede referenciar Ollama / `byebut-mistral` / `:11434` / llama.cpp local, infraestructura **retirada**. El LLM vigente es `rust-llm-sidecar` en `:8092` con providers remotos gratuitos (Groq `openai/gpt-oss-120b`, Gemini `gemini-3.6-flash`/`flash-lite`, embeddings `gemini-embedding-001`), cache semántico y envs canónicos `BYEBUT_LLM_*`/`BYEBUT_EMBED_URL`. Ver `docs/LLM_ROUTING.md`.

> **Fecha**: 2026-11-29 · **Tipo**: estudio/estrategia (no código)
> **Fuentes de verdad usadas**: `packages/pricing/src/constants.ts` + `types.ts` (SSOT),
> `landing-next/src/lib/pricing-view.ts`, `docs/TENANCY_MODEL.md`, `docs/STATE.md`,
> `docs/COMPETITOR_ANALYSIS_PRICING_2026-10-29.md` (análisis previo del 29-oct).
> Precios de competidores relevados por web el 2026-11-29 (URLs citadas abajo).

---

## 0. TL;DR (resumen ejecutivo)

| Decisión                       | Veredicto                                                                                                                                                                                                                                                                                                                      |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Family pricing**             | **Mantener $6.99 basic / $9.99 premium** (UYU nativo $290/$390). Están dentro de la banda de mercado ($2.40–$13/mes equivalente anual). Subir a $12.99 recién cuando el feature "IA local" esté demo-able a familias.                                                                                                          |
| **Schools**                    | **Mantener $25/alumno/año basic / $35 institucional** + piloto $1000/60d. Queda por debajo del tope del mercado US ($14–72/alumno/año en GoGuardian) y muy por encima del piso LATAM — posición defendible.                                                                                                                    |
| **Enterprise/corporate seats** | $6–10/persona/mes es razonable; agregar tier "mid-market ESG/Carbon API" de **$500–1.000/mes** — hoy hay un hueco enorme entre `DATA_PRICING.apiAccess` ($200/mes, casi regala) y los $50k+/año de Watershed/Persefoni.                                                                                                        |
| **ESG cert + performance**     | Mantener estructura; agregar tier enterprise "a convenir ≥$25k" porque el mercado enterprise paga $37k–250k/año y nosotros no tenemos techo publicado.                                                                                                                                                                         |
| **Smart TV/DOOH**              | $1.5–12.5/pantalla/mes está bien posicionado vs digital signage ($5–20/pantalla).                                                                                                                                                                                                                                              |
| **App factory (Studio)**       | **No productizar todavía**: definir tiers $20–50/mes solo cuando haya producto cobrable (hoy es IDE interno).                                                                                                                                                                                                                  |
| **Cobro primero**              | Ya existe: family-premium fiat vía Mercado Pago + basic/premium vía $BYE. El siguiente cobro con mejor ROI es **Carbon API / ESG pilot B2B por facturación manual** (contact sales), NO una pasarela nueva.                                                                                                                    |
| **Tenancy**                    | **NO converger ahora.** Mantener dual con puente formal (generalizar `ensureOrgForInstitution` + `server/services/tenancy.ts` + vistas `*_unified`). Convergencia real solo cuando: haya >X cuentas productivas y un solo modelo de roles (parent/child/student) mapeado, o antes de una migración mayor de DB. Detalle en §4. |

---

## A) PRICING

### A.1 Contexto: qué se cobra HOY (verificado en disco)

`packages/pricing/src/constants.ts` es el SSOT y es honesto: solo lo que tiene
pasarela está publicado.

| Vertical                               | Planes cobrables hoy                                                                                           | Pasarela real                                                                                                                         |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Family                                 | free / basic $6.99 (UYU 290) / premium $9.99 (UYU 390), anual −17%                                             | MP: `POST /api/payments/family-subscription` (solo `family-premium`); $BYE L2: `POST /api/v1/layer2/subscription/pay` (basic+premium) |
| Schools                                | pilot $1000/60d, basic $25/alumno/año (mín $1250), institutional $35 (checkoutEnabled:false), onPremise custom | Manual/contacto — `checkoutEnabled:false` en 2 de 4 planes                                                                            |
| Corporate seats                        | Starter $10 → Custom, por persona/mes, −20% anual                                                              | No hay checkout — es pricing de propuesta                                                                                             |
| Hybrid (enterprise/schools/healthcare) | base + $/unidad + share de ahorro                                                                              | Propuesta manual                                                                                                                      |
| Performance (casino/gov/retail)        | setup $2–5k + base + $/kWh o $/ton CO₂                                                                         | Propuesta manual                                                                                                                      |
| ESG cert                               | $500/$1000/$5000 + 20–30% del ahorro + renovación                                                              | Propuesta manual                                                                                                                      |
| Data/API                               | `apiAccess` $200/mes + 10k calls + $0.01 overage                                                               | Cobro interno (`dataAnalyticsService`)                                                                                                |
| TV screen                              | $1.5–12.5/pantalla/mes + gain-share 30/50% + OEM $35/año                                                       | `smartTvService.ts`                                                                                                                   |

**Nota de cambio vs auditoría**: el problema planteaba "$19/$35/$75 aspiracionales
eliminados" — confirmado en código: `FAMILY_PRICING_MULTI` ya no existe;
`constants.ts` líneas 30-36 lo documenta explícitamente. La landing
(`pricing-view.ts` líneas 132-216) solo renderiza free/basic/premium cobrables.
No hay drift marketing↔cobro en families. **Sí hay drift potencial en B2B**:
la landing publica seat tiers, performance y ESG como si fueran precio final,
pero ninguno tiene checkout — son "precios de lista de propuesta". Aceptable
mientras el CTA sea "Cotizar", pero hay que tenerlo presente al escalar ventas.

### A.2 Tabla comparativa de competidores (precios relevados 2026-11-29)

#### Control parental / familias (B2C)

| Competidor                                   | Precio            | Equiv. mensual     | Notas                                                                                                        | Fuente                                                                                                      |
| -------------------------------------------- | ----------------- | ------------------ | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Microsoft Family Safety / Google Family Link | **Gratis**        | $0                 | El piso del mercado: time limits + ubicación gratis. Mata el "básico de filtro" como producto pago en LATAM. | conocido, sin SKU pago                                                                                      |
| FamilyTime MyFamily                          | $29/año           | **$2.41/mes**      | 1 dispositivo; MyFamily5 $5.75/mes                                                                           | https://techyorker.com/compare/canopy-vs-bark-vs-familytime/                                                |
| Mobicip Lite/Standard/Premium                | $35.88–95.88/año  | $2.99–7.99/mes     | 5–20 dispositivos                                                                                            | docs/COMPETITOR_ANALYSIS_PRICING_2026-10-29.md §1.1                                                         |
| Bark                                         | ~$5–14/mes        | $5+/mes            | Monitoring de contenido social (30+ apps)                                                                    | https://www.safewise.com/kids-safety/parental-control-apps/                                                 |
| **Qustodio**                                 | $59.95–104.95/año | **$5.00–8.75/mes** | Free 1 dispositivo; Basic 5 dev; Complete ilimitado                                                          | https://www.qustodio.com/en/premium/ · https://www.safewise.com/kids-safety/parental-control-apps/qustodio/ |
| Canopy                                       | $99.99–149.99/año | $8.33–12.50/mes    | Por cantidad de dispositivos protegidos                                                                      | https://support.canopy.us/portal/en/kb/articles/how-much-does-canopy-cost-can-i-try-it-for-free             |
| Aura Kids                                    | $10/mes (anual)   | $10/mes            | Parental controls + security bundle                                                                          | https://www.aura.com/parental-controls                                                                      |

**Lectura**: el mercado B2C pagable se concentra en **$5–9/mes equivalente anual**
por familia. Qustodio Complete ($8.75/mes, ilimitado) es el techo "serio"; Aura
($10–32) es techo "bundle seguridad+identidad". Los $2–4/mes (FamilyTime,
Mobicip) compiten por volumen con features pobres.

#### Screen time / gestión de dispositivos escolar (B2B edu)

| Competidor     | Precio                                          | Notas                                                                       | Fuente                                                                                                                                                                                    |
| -------------- | ----------------------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Securly Filter | ~$2.18–2.72/alumno/año (est.)                   | Piso: solo filtrado CIPA                                                    | https://academicaitrends.com/blog/goguardian-vs-securly-vs-gaggle-for-schools/                                                                                                            |
| Gaggle         | ~$3–6/alumno/año típico; distritos grandes $5–9 | Safety monitoring con revisión humana                                       | https://educationintel.com/p/why-districts-are-rewriting-gaggle                                                                                                                           |
| GoGuardian     | $14.40–72/alumno/año según contrato             | Real: $14.40/student/año negociado (Oct-2026); $21.60 lista en ese distrito | https://civiciq.com/public-contract/southeast-island-school-district-ak-goguardian-technology-2026-10-16 · https://academicaitrends.com/blog/goguardian-vs-securly-vs-gaggle-for-schools/ |

**Lectura**: mercado US $2–72/alumno/año, mediana práctica $5–20. ByeBut $25
queda en el tercio alto — justificable si se vende como "device management +
bienestar + medición de ahorro energético" (bundle que nadie más tiene),
NO como "monitor de seguridad escolar" puro (ahí Gaggle/GoGuardian ganan por
marca y por el escándalo de privacidad que juega en contra del monitoreo
intrusivo — ventaja para nosotros, ver abajo).

#### Carbon / ESG enterprise

| Competidor         | Precio                                 | Notas                               | Fuente                                                                                                                                                                           |
| ------------------ | -------------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Persefoni Pro      | **Gratis** (1 usuario)                 | Scope 1/2/3 + CSRD/ISSB/CDP reports | https://dupple.com/learn/best-carbon-accounting-software · https://carbonaccounting.ai/carbon-accounting-platforms                                                               |
| Persefoni Advanced | $55k–260k/año (AWS Marketplace)        | Por banda de revenue                | https://carbonaccounting.ai/carbon-accounting-platforms                                                                                                                          |
| Watershed          | ~$50k–250k+/año; mediana ~$70k (Vendr) | Enterprise premium                  | https://www.rfp.wiki/sustainability-esg/carbon-accounting-and-management-software/watershed/sweep · https://www.erpresearch.com/erp-add-ons/esg-sustainability/watershed/pricing |
| Sweep              | Custom, enterprise/mid-market          | Quote-based                         | https://www.rfp.wiki/sustainability-esg/carbon-accounting-and-management-software/watershed/sweep                                                                                |
| SINAI              | Custom quote, no publica               | Enterprise decarbonization          | https://www.rfp.wiki/sustainability-esg/carbon-accounting-and-management-software/sinai                                                                                          |
| CarbonTool         | desde €2.000/año                       | SMB-friendly, 30d trial             | https://www.itechguides.com/compare/carbontool-vs-sinai-technologies/                                                                                                            |

**Lectura**: mercado bifurcado — free tier generoso (Persefoni Pro) + enterprise
$37k+. **Hueco desatendido: mid-market $200–5.000/mes** para PyMEs que necesitan
Scope 1/2/3 + reporting sin procurement enterprise. `DATA_PRICING.apiAccess`
($200/mes) y ESG cert ($500–5000 one-time) apuntan ahí pero están sub-dimensionados
para un comprador B2B real (un mid-market paga $5–50k/año, no $2.4k/año).

#### App factories / no-code / AI builders

| Competidor  | Precio                    | Notas                    | Fuente                                                                                    |
| ----------- | ------------------------- | ------------------------ | ----------------------------------------------------------------------------------------- |
| Bolt.new    | $20/mes Pro (10M tokens)  | Token-based              | https://www.digitalapplied.com/blog/v0-lovable-bolt-ai-app-builder-comparison             |
| Lovable     | $25/mes Pro, $50 Business | Credits; free 5 msgs/día | https://www.memberstack.com/blog/vibe-coding-platform-pricing---what-will-vibing-cost-you |
| v0 (Vercel) | $10–50/mes por créditos   | UI-focused               | https://www.aicotra.com/replit-vs-bolt-new-vs-lovable-dev-vs-v0/                          |
| FlutterFlow | $29–113/mes (anual)       | + seats                  | https://www.flutterflow.io/pricing                                                        |

**Lectura**: $20–30/mes es el estándar de entrada. ByeBut Studio hoy es IDE
**interno** (regla AGENTS §1.1) — no exponer ni cobrar hasta que exista producto.

### A.3 Posicionamiento y elasticidad

**Family — ARPU y región.** Tipo de cambio implícito del SSOT: $6.99 ≈ $290 UYU
→ ~41.5 UYU/USD; $9.99 ≈ $390 UYU → ~~39 UYU/USD. Los precios UYU nativos son
coherentes (~~$7/$9.7 USD-equivalente) — **bien hecho, mantenerlos**.

- UY/LATAM: el disposable income familiar para "bienestar digital" es bajo;
  $290 UYU/mes ≈ precio de 2 cafés. $9.99 USD directo sería ~$415 UYU y se siente
  caro — por eso el precio UYU nativo es correcto.
- Competencia gratis (Family Link, Family Safety) significa que **el free tier de
  ByeBut debe ser genuinamente útil** (1 dispositivo + bedtime es OK) y el salto
  a pago tiene que vender IA local + multi-dispositivo + reportes, no "filtro".
- Diferenciador defendible: **"los datos de tus hijos no salen del dispositivo /
  no van a un LLM en la nube"** — post-LGPD (UY) y con el escándalo de privacidad
  de GoGuardian/Gaggle en escuelas US, "IA local" es un argumento de venta real,
  no marketing vacío. Esto soporta el techo $9.99 e incluso un futuro $12.99.
- Elasticidad estimada: subir basic $6.99→$8.99 probablemente −15–25% conversión
  en LATAM sin ganancia clara; premium $9.99→$12.99 es testeable post-launch.
  **Recomendación: no tocar precios ahora; instrumentar conversión free→paid
  primero.**

**Schools — por alumno/año.** $25 está entre Gaggle ($6) y GoGuardian alto ($72).
El comprador real es la Dirección/DMO, no el docente: el pitch correcto es
"bundle device mgmt + bienestar + ahorro energético medible" (nadie más lo tiene).
En UY/AR/CL un colegio privado paga ~$25–40/alumno/año por seguro/escolares —
$25 USD es ~$1.000 UYU/año por alumno: defendible para colegios privados,
caro para públicos (ahí va el piloto $1000 o el on-premise/custom).
Mantener. Considerar **piloto a $500/60d** si la conversión piloto→contrato es baja
(ROI: un piloto más barato duplica el top-of-funnel).

**Enterprise/corporate.** $6–10/persona/mes compite con MDM/wellness genéricos;
para 100 personas = $600–1.000/mes = $7–12k/año — eso ya es un deal mid-market.
OK. El problema no es el seat price: es que **no hay self-serve checkout B2B**.
Recomendación: no construir pasarela B2B aún; usar "cotizar" + contrato manual
hasta tener 3–5 clientes piloto que validen disposición a pagar.

**ESG/Carbon — el mayor hueco de revenue.** Mercado: free (Persefoni Pro) →
$37k+ enterprise. ByeBut tiene `ESG_PRICING` ($500–5k cert) y `apiAccess` ($200/mes)
pero nada entre $200/mes y "enterprise custom". **Recomendación: agregar tier
mid-market explícito**: "Carbon Platform" $500–1.500/mes (o $5–15k/año) con
Scope 1/2/3 + reportes ESRS + API incluida — sigue siendo 5–10× más barato que
Watershed y ataca el segmento que hoy no puede comprar Watershed ni contentarse
con Persefoni free. Esto es pricing de **lista para propuesta**, no requiere
pasarela nueva.

**Performance/hybrid**: estructuras pay-per-result son correctas para este
mercado (alinean incentivo); mantener.

**TV screen**: $1.5–12.5/pantalla/mes vs digital signage SaaS típico $5–20 —
en la banda baja, correcto para entrar (especialmente school $1.5 como wedge).
Gain-share 30/50% es el diferenciador real; mantener.

**App factory**: diferir. Cuando se productice, tiers sugeridos $20/$50/$150
mensuales alineados a Bolt/Lovable/v0 — pero hoy viola la regla "IDE es interno".

### A.4 Feature gates recomendados (families, concreto)

| Feature                                | Free                      | Basic $6.99 | Premium $9.99                         |
| -------------------------------------- | ------------------------- | ----------- | ------------------------------------- |
| Dispositivos                           | 1                         | 10          | 20                                    |
| Bedtime/screen-time básico             | ✓                         | ✓           | ✓                                     |
| Reportes                               | semanal, 7 días historial | semanal     | diario + historial ∞                  |
| IA local (sugerencias/NLP on-device)   | —                         | —           | ✓ (gate premium: es el diferenciador) |
| Content filter avanzado                | básico                    | ✓           | ✓                                     |
| Multi-perfil familiar / child profiles | 1                         | ✓           | ✓                                     |
| Export/reportes PDF                    | —                         | —           | ✓                                     |
| Soporte                                | community                 | email       | prioritario                           |

Regla: **todo lo que use el sidecar Rust / Ollama local se gatea en Premium** —
es lo que justifica $9.99 vs el free de Google.

### A.5 Roadmap de implementación (ordenado por ROI/riesgo)

1. **[Hecho] Family premium fiat MP + $BYE basic/premium** — ya existe, no tocar.
2. **[Próximo, bajo riesgo] B2B "cotizar" formalizado**: landing ya muestra
   precios; agregar PDF/one-pager de propuesta + `checkoutEnabled:false` es
   honesto. Costo: ~0. ROI: habilita cerrar el primer piloto school/enterprise.
3. **[Alto ROI] Piloto school paid**: usar `SCHOOL_PRICING.pilot` ($1000/60d)
   con onboarding manual — el bridge `ensureOrgForInstitution` ya provisiona
   el tenant carbon. Objetivo: 1 colegio pagando en 90 días.
4. **[Medio] Carbon API mid-market tier**: subir/segmentar `DATA_PRICING` —
   ej. `carbonPlatform` $750/mes con quotas más altas; `apiAccess` $200 queda
   como tier "developer". Solo SSOT + landing, sin pasarela (facturación manual).
5. **[Después] Pasarela B2B recurrente**: solo cuando haya ≥3 clientes B2B
   activos. Evaluar MP suscripciones para orgs vs factura/contrato.
6. **[Lejos] Studio/App factory pricing**: producto primero, precio después.
7. **Instrumentación previa a cualquier cambio de precio family**: embudo
   free→basic→premium + churn. Sin datos, no subir.

---

## B) TENANCY — converger vs mantener dual

### B.1 Estado verificado (docs/TENANCY_MODEL.md, STATE.md §Tenancy)

- `accounts`+`account_members`: ~25 call-sites; roles ricos
  (owner/admin/**parent/child**/employee/manager/**teacher/student**/staff);
  `account_type` ∈ individual/family/enterprise/school/government.
- `organizations`+`organization_members`: ~63 archivos consumidores, ~439
  matches `organization_id|org_id`; `org_role` solo owner/admin/member;
  schema prod más rico (11 columnas de drift no reflejadas en migraciones).
- Bridge existente: `ensureOrgForInstitution` en `server/routes/schools.ts`
  (líneas 96-160) — org espejo idempotente para schools, ya en prod y verificado.
- Ya existe capa de unificación NO destructiva: vistas `tenants_unified` /
  `tenant_memberships_unified` (migración `20261128000001`, **no aplicada**)
  - `server/services/tenancy.ts` (`listUserTenants`, `resolveTenant`,
    `assertTenantAccess`).
- Caveat conocido: `extractTenantId` tiene la verificación de membresía
  **comentada** (TODO) — multi-tenant hoy no valida membresía en ese middleware.

### B.2 Veredicto: **mantener dual con puente formal — NO converger ahora**

Razones duras:

1. **Los modelos no son redundantes, son complementarios por diseño**:
   `account_members` modela relaciones intra-familia/intra-escuela
   (parent/child/teacher/student) que `org_role` no puede expresar. Fusionar
   exige extender `org_role` (migración enum + RLS + todos los asserts
   `assertOrgAccess` de GraphQL) — eso solo, ya es un proyecto.
2. **Asimetría de superficie**: repunte de FKs consumer `account_id→organization_id`
   toca ~25 archivos; pero el reporting B2B ya vive en organizations — la
   dirección natural de convergencia sería org-espejo-para-todo, que duplica
   el problema en vez de resolverlo (toda account consumer necesitaría org
   espejo solo para reporting carbon → infla organizations con tenants
   "fake").
3. **Riesgo vs usuarios**: con tracción temprana (pre-launch masivo), una
   migración destructiva de tenants es el tipo de bug que quema la marca.
   El costo de la dualidad hoy es bajo: un bridge que ya funciona.
4. **La deuda ya está contenida**: `TENANCY_MODEL.md` define frontera canónica,
   vistas unificadas existen, helper de resolución existe. Lo que falta es
   formalizar el puente y cerrar el agujero de seguridad.

### B.3 Plan de fases (si algún día se converge)

- **Fase 0 (ahora, barato)**: aplicar migración de vistas + formalizar regla
  "org espejo" generalizando `ensureOrgForInstitution` a cualquier account
  que toque dominio B2B (carbon, ESG, API keys) — espejo con
  `settings.account_id`, patrón ya probado en schools.
- **Fase 1**: dual-write/sync solo si aparece un consumidor que necesite leer
  ambas tablas en tiempo real (hoy `tenants_unified` cubre lecturas).
- **Fase 2**: extender `org_role` con roles de menores O adoptar "member +
  role_tag" en `organization_members` — requisito previo a cualquier merge.
- **Fase 3**: repunte de FKs consumer + deprecación de accounts. **Trigger de
  revisión**: hacerlo solo si (a) hay >1 modelo de tenant generando bugs
  reales en prod, o (b) una migración mayor de DB lo hace barato de todas
  formas. Si no, la dualidad documentada es el estado estable correcto.

**Acción inmediata recomendada (no destructiva)**: fix del TODO en
`extractTenantId` (validar membresía) — es un agujero de seguridad
multi-tenant activo, independiente de la decisión de convergencia.

---

## C) Drift factual detectado (para corregir docs, no código)

- `docs/TENANCY_MODEL.md` dice migración `20261128000001` "NO aplicada" —
  re-verificar contra prod antes de citarla como pendiente; si ya se aplicó,
  actualizar el header del doc.
- `docs/ESTRATEGIA_PRICING.md` (viejo) propone family premium **$4.99/mes** —
  contradice el SSOT vigente ($9.99). Es un doc histórico; conviene marcarlo
  como superseded para que nadie lo tome como precio actual.
- `pricing-view.ts` JSDoc línea 36 menciona precio "ej. $19" — cosmético,
  no afecta render (los valores vienen del SSOT). Opcionalmente corregir.

## D) Fuentes

- Qustodio: https://www.qustodio.com/en/premium/ · https://www.safewise.com/kids-safety/parental-control-apps/qustodio/
- Canopy: https://support.canopy.us/portal/en/kb/articles/how-much-does-canopy-cost-can-i-try-it-for-free
- Aura: https://www.aura.com/parental-controls · https://www.aura.com/learn/aura-vs-bark
- Bark/FamilyTime/Canopy comparativa: https://techyorker.com/compare/canopy-vs-bark-vs-familytime/ · https://www.safewise.com/kids-safety/parental-control-apps/
- GoGuardian/Gaggle/Securly: https://academicaitrends.com/blog/goguardian-vs-securly-vs-gaggle-for-schools/ · https://educationintel.com/p/why-districts-are-rewriting-gaggle · https://civiciq.com/public-contract/southeast-island-school-district-ak-goguardian-technology-2026-10-16 · https://www.goguardian.com/pricing
- Carbon enterprise: https://dupple.com/learn/best-carbon-accounting-software · https://carbonaccounting.ai/carbon-accounting-platforms · https://www.rfp.wiki/sustainability-esg/carbon-accounting-and-management-software/watershed/sweep · https://www.erpresearch.com/erp-add-ons/esg-sustainability/watershed/pricing · https://www.rfp.wiki/sustainability-esg/carbon-accounting-and-management-software/sinai · https://www.itechguides.com/compare/carbontool-vs-sinai-technologies/
- App builders: https://www.digitalapplied.com/blog/v0-lovable-bolt-ai-app-builder-comparison · https://www.memberstack.com/blog/vibe-coding-platform-pricing---what-will-vibing-cost-you · https://www.flutterflow.io/pricing · https://www.aicotra.com/replit-vs-bolt-new-vs-lovable-dev-vs-v0/
