# Loop de Destilación Masivo — Todo el Ecosistema Técnico → Battery Canónica → Oráculo → Predictor → Agentes → Verticales

**Fecha**: 2026-12-25
**Objetivo**: Escalar el loop de destilación a "absolutamente todo": código, innovación, fusión de herramientas, nuevas IP propias, estilo ByeBut, alimentando oráculo, predictor, agentes, verticales, velocidad, autonomía, aprendizaje, actualizaciones automáticas, APIs, data, patrones de máxima excelencia.

---

## Visión General

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ FUENTES EXTERNAS (Automatizadas)                                            │
│ ┌─────────────────────────────────────────────────────────────────────────┐ │
│ │ GitHub repos (trending, stars, topics)                                  │ │
│ │ Stack Overflow (high-score answers, tags)                               │ │
│ │ Reddit (r/rust, r/nextjs, r/gamedev, r/devops)                            │ │
│ │ Papers de investigación (arXiv, IEEE, ACM)                               │ │
│ │ Documentación oficial (Next.js, Rust, Supabase, etc.)                    │ │
│ │ Benchmarks & case studies                                                 │ │
│ │ APIs de datos (GitHub trends, npm stats, HN, etc.)                       │ │
│ │ Blogs técnicos (Vercel, Supabase, Railway, etc.)                         │ │
│ └─────────────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────┬──────────────────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ HARVEST AUTOMATIZADO (Cronjobs / Webhooks)                                  │
│ ┌─────────────────────────────────────────────────────────────────────────┐ │
│ │ GitHub Trending API → repos relevantes por tecnología                     │ │
│ │ Stack Exchange API → answers high-score por tags                        │ │
│ │ Reddit API → posts r/technology con upvotes                             │ │
│ │ arXiv API → papers relevantes por keywords                              │ │
│ │ RSS feeds → blogs técnicos oficiales                                     │ │
│ │ Custom scrapers → sitios específicos                                    │ │
│ └─────────────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────┬──────────────────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ FILTRO DE CALIDAD (Gate Crítico)                                           │
│ ┌─────────────────────────────────────────────────────────────────────────┐ │
│ │ Relevancia para ByeBut (tech stack, verticales, arquitectura)             │ │
│ │ Puntaje del autor/credibilidad (stars, upvotes, citations)               │ │
│ │ Recencia (últimos 6-12 meses)                                           │ │
│ │ Densidad técnica (no marketing fluff)                                     │ │
│ │ Verificabilidad (código, benchmarks, evidencia)                           │ │
│ │ Duplicación (dedup por fingerprint de contenido)                         │ │
│ └─────────────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────┬──────────────────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ DESTILACIÓN AUTOMATIZADA (LLM + Reglas)                                     │
│ ┌─────────────────────────────────────────────────────────────────────────┐ │
│ │ Extract patterns (flows, APIs, data structures, security, math)         │ │
│ │ Extract ByeBut-specific relevance (cómo aplicar a nuestro stack)        │ │
│ │ Extract innovation signals (qué se puede mejorar/fusionar)                │ │
│ │ Extract IP opportunities (patrones únicos que podemos reclamar)          │ │
│ │ Style: summaries densos, números concretos, paths reales                 │ │
│ └─────────────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────┬──────────────────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ BATTERY CANÓNICA (Multi-Dominio)                                            │
│ ┌─────────────────────────────────────────────────────────────────────────┐ │
│ │ `codebase/` → patrones de arquitectura, refactors, migrations            │ │
│ │ `frontend/` → UI patterns, UX frameworks, state management                │ │
│ │ `gamedev/` → game engines, physics, rendering, networking              │ │
│ │ `infrastructure/` → deploy, monitoring, security, CI/CD                   │ │
│ │ `ai_ml/` → LLM patterns, RAG, fine-tuning, inference triad             │ │
│ │ `vertical_families/` → parental controls, dashboards                     │ │
│ │ `vertical_enterprise/` → SaaS, billing, auth, RBAC                      │ │
│ │ `vertical_schools/` → education, attendance, grading                     │ │
│ │ `vertical_healthcare/` → HIPAA, EMR, audit logging                       │ │
│ │ `vertical_carbon/` → ESG, carbon accounting, MACC curves                  │ │
│ │ `vertical_casino/` → provably fair RNG, game math                         │ │
│ │ `vertical_marketing/` → social connectors, content generation            │ │
│ │ `vertical_norms/` → ISO 17025, QMS, compliance                           │ │
│ │ `innovations/` → fusion de herramientas, nuevas IP                        │ │
│ │ `style_byebut/` → nuestros patrones únicos, arquitectura signature        │ │
│ └─────────────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────┬──────────────────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ CONSUMO POR EL STACK                                                           │
│ ┌─────────────────────────────────────────────────────────────────────────┐ │
│ │ Oráculo (:8087) → predictions/strategic (portfolio, opportunities)        │ │
│ │ Predictor (:8087) → prediction feedback (ground truth learning)          │ │
│ │ Agentes (:8084) → RAG en prompts (todos los agentes vía canonical_rag)  │ │
│ │ Verticales → domain-specific learning (gamedev, healthcare, etc.)        │ │
│ │ Battery hook → cada ejecución exitosa graba a battery_inbox.jsonl         │ │
│ │ → Battery regulator → auto-harvest de dominios bajos                      │ │
│ └─────────────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Fuentes Externas Automatizadas

### 1. GitHub Trending API
**Objetivo**: Repos relevantes por tecnología, trending, stars.

**Cronjob**: Cada 6 horas.

**Query**:
- `topic:nextjs` → trending repos
- `topic:rust` → trending repos
- `topic:typescript` → trending repos
- `topic:supabase` → trending repos
- `topic:react` → trending repos
- `topic:postgresql` → trending repos
- `topic:game-development` → trending repos
- `topic:web3` → trending repos

**Output**: Lista de repos → harvest READMEs, docs, key files.

### 2. Stack Exchange API
**Objetivo**: Answers high-score por tags relevantes.

**Cronjob**: Cada 12 horas.

**Tags**:
- `next.js`, `react`, `rust`, `typescript`, `postgresql`, `supabase`, `redis`, `prisma`, `docker`, `kubernetes`, `ci-cd`, `testing`, `security`, `performance`, `algorithms`, `game-development`, `gamedev`, `procedural-generation`, `game-physics`, `rendering`, `shaders`, `ml`, `ai`, `llm`, `rag`, `hipaa`, `compliance`, `esg`, `carbon-accounting`, `provably-fair`, `oauth`, `social-api`

**Output**: Answers con score > 10 → destilación.

### 3. Reddit API
**Objetivo**: Posts relevantes en subreddits técnicos.

**Cronjob**: Cada 12 horas.

**Subreddits**:
- `r/rust`, `r/nextjs`, `r/reactjs`, `r/typescript`, `r/golang`, `r/python`, `r/devops`, `r/sre`, `r/webdev`, `r/gamedev`, `r/gameengineering`, `r/programming`, `r/MachineLearning`, `r/artificial`, `r/PrivacyEngineering`, `r/NetSec`, `r/cryptocurrency`, `r/blockchain`, `r/esg`, `r/compliance`

**Output**: Posts con upvotes > 20 → destilación.

### 4. arXiv API
**Objetivo**: Papers de investigación relevantes.

**Cronjob**: Semanal.

**Categories**:
- `cs.AI`, `cs.LG`, `cs.CL`, `cs.CR`, `cs.SE`, `cs.PL`, `cs.GT`, `cs.DB`, `cs.DC`, `cs.DS`, `cs.NI`, `cs.RO`, `cs.SY`, `cs.MM`, `cs.GR`, `stat.ML`

**Keywords**: "RLHF", "RAG", "fine-tuning", "LLM", "agents", "multi-agent", "reinforcement learning", "game AI", "procedural generation", "physics simulation", "provably fair", "cryptography", "privacy", "HIPAA", "ESG", "carbon accounting", "blockchain", "smart contracts"

**Output**: Papers con > 10 citations → destilación.

### 5. Documentación Oficial (RSS)
**Objetivo**: Actualizaciones de frameworks/librerías oficiales.

**Cronjob**: Diario.

**RSS Feeds**:
- Next.js blog (nextjs.org/blog)
- Rust blog (blog.rust-lang.org)
- Supabase blog (supabase.com/blog)
- Vercel blog (vercel.com/blog)
- Railway blog (railway.app/blog)
- Prisma blog (prisma.io/blog)
- Tailwind CSS blog (tailwindcss.com/blog)
- Docker blog (docker.com/blog)
- Kubernetes blog (kubernetes.io/blog)

**Output**: Posts técnicos → destilación.

### 6. APIs de Datos
**Objetivo**: Tendencias, stats, market data.

**Cronjob**: Diario.

**APIs**:
- GitHub Trending API (ya arriba)
- npm stats (api.npmjs.org)
- HN Algolia API (hn.algolia.com/api)
- Google Trends API (trends.google.com)

**Output**: Data points → `data/` directory → patrones de mercado.

---

## Filtro de Calidad (Gate Crítico)

### Criterios de Relevancia
- **Tech stack alignment**: coincide con Rust, Next.js, TypeScript, Supabase, PostgreSQL, Redis, Docker, etc.
- **Vertical alignment**: coincide con nuestras verticales (families, enterprise, schools, healthcare, carbon, casino, marketing, norms)
- **Arquitectura alignment**: patterns de microservicios, sidecars, RAG, agents, oráculo, predictor

### Criterios de Credibilidad
- **Puntaje del autor**:
  - GitHub: stars > 50
  - Stack Overflow: answer score > 10
  - Reddit: upvotes > 20
  - arXiv: citations > 10
- **Recencia**: contenido de últimos 6-12 meses (no legacy de >2 años excepto clásicos)
- **Densidad técnica**: ratio código/marca > 0.7 (no marketing fluff)
- **Verificabilidad**: incluye código, benchmarks, evidencia medible

### Deduplicación
- **Fingerprint de contenido**: hash del texto + dominio + source
- **Dedup por query**: misma pregunta en research_learnings.jsonl
- **Dedup por summary**: summary similar (Levenshtein distance < 0.3)

---

## Destilación Automatizada (LLM + Reglas)

### Prompt Template
```
Extrae patrones técnicos relevantes para ByeByt (stack: Rust, Next.js, TypeScript, Supabase, PostgreSQL, Redis, Docker).

Contexto:
- Fuente: {source}
- Título: {title}
- Contenido: {content}

Instrucciones:
1. Extrae patrones de arquitectura, APIs, data structures, security, math, flows.
2. Identifica cómo aplicar a nuestro stack específico (archivos, sidecars, servicios).
3. Identifica oportunidades de innovación/fusión de herramientas.
4. Identifica patrones únicos que podemos reclamar como IP propia.
5. Output: summary denso (~800 chars), números concretos, paths reales, verificación.

Output JSON:
{
  "domain": "{domain}",
  "query": "{pregunta que otro agente haría}",
  "summary": "{resumen técnico}",
  "files": "{paths relevantes}",
  "verification": "{cómo verificar}",
  "confidence": 0.8
}
```

### Reglas de Dominio
| Source Type | Dominio Default |
|-------------|-----------------|
| GitHub repos (code) | `codebase:*` |
| Stack Overflow answers | `frontend/` / `infrastructure/` |
| Reddit posts | `innovations/` |
| arXiv papers | `ai_ml/` |
| Documentation oficial | `codebase/` / `infrastructure/` |
| Market data | `data/` |

### Reglas de IP Propia
- **Patrones únicos**: si un patrón no está documentado en otros proyectos → marcar como `ip_opportunity: true`
- **Fusion de herramientas**: si combina X + Y de forma innovadora → marcar como `fusion_opportunity: true`
- **Estilo ByeBut**: si el patrón refleja nuestra arquitectura (sidecars, agents, oráculo, predictor) → marcar como `style_byebut: true`

---

## Battery Canónica (Multi-Dominio)

### Estructura de Directorios
```
.agents/training/canonical/
├── codebase/
│   ├── architecture.jsonl
│   ├── refactors.jsonl
│   ├── migrations.jsonl
│   └── patterns.jsonl
├── frontend/
│   ├── ui_patterns.jsonl
│   ├── state_management.jsonl
│   └── ux_frameworks.jsonl
├── gamedev/
│   ├── engines.jsonl
│   ├── physics.jsonl
│   ├── rendering.jsonl
│   └── networking.jsonl
├── infrastructure/
│   ├── deploy.jsonl
│   ├── monitoring.jsonl
│   ├── security.jsonl
│   └── cicd.jsonl
├── ai_ml/
│   ├── llm_patterns.jsonl
│   ├── rag.jsonl
│   ├── fine_tuning.jsonl
│   └── inference_triad.jsonl
├── vertical_families/
│   ├── dashboard.jsonl
│   ├── device_pairing.jsonl
│   └── time_budgets.jsonl
├── vertical_enterprise/
│   ├── saas.jsonl
│   ├── billing.jsonl
│   └── rbac.jsonl
├── vertical_schools/
│   ├── dashboards.jsonl
│   ├── attendance.jsonl
│   └── grading.jsonl
├── vertical_healthcare/
│   ├── hipaa.jsonl
│   ├── emr.jsonl
│   └── audit_logging.jsonl
├── vertical_carbon/
│   ├── scope123.jsonl
│   ├── macc_curves.jsonl
│   └── esg_scoring.jsonl
├── vertical_casino/
│   ├── provably_fair.jsonl
│   ├── game_math.jsonl
│   └── rng.jsonl
├── vertical_marketing/
│   ├── social_connectors.jsonl
│   ├── content_generation.jsonl
│   └── oauth.jsonl
├── vertical_norms/
│   ├── iso17025.jsonl
│   ├── qms.jsonl
│   └── compliance.jsonl
├── innovations/
│   ├── tool_fusion.jsonl
│   ├── ip_opportunities.jsonl
│   └── novel_patterns.jsonl
├── style_byebut/
│   ├── architecture_signature.jsonl
│   ├── agent_patterns.jsonl
│   └── unique_patterns.jsonl
└── data/
    ├── market_trends.jsonl
    ├── tech_trends.jsonl
    └── benchmarks.jsonl
```

---

## Consumo por el Stack

### 1. Oráculo (:8087)
- **Endpoint**: `POST /api/v1/predictions/strategic`
- **Dominios**: `innovations/*`, `style_byebut/*`, `data/*`
- **Uso**: portfolio strategy, opportunities, IP opportunities

### 2. Predictor (:8087)
- **Endpoint**: `POST /api/v1/predictions/feedback`
- **Dominios**: todos (learning de outcomes reales)
- **Uso**: ground truth learning, calibración de confidence

### 3. Agentes (:8084)
- **Carga**: `canonical_rag.rs` carga todos los JSONL de `.agents/training/canonical/`
- **Inyección**: RAG en prompts de todos los agentes
- **Uso**: cada agente consulta la battery por dominio relevante

### 4. Verticales
- **Dominio-specific learning**: cada vertical tiene su subbattery
- **Uso**: agentes de vertical (CurfewAgent, Co2Agent, etc.) usan su subbattery

### 5. Battery Hook (Ya existe)
- **Trigger**: cada ejecución exitosa de agente
- **Registro**: `battery_inbox.jsonl` → `domain: "agent:<Name>"`
- **Uso**: auto-alimentación del dataset

### 6. Battery Regulator (Ya existe)
- **Trigger**: scheduler cada 6h
- **Acción**: auto-harvest de dominios bajos (< 3 records)
- **Uso**: rellenar dominios escasos con research externa

---

## Implementación Roadmap

### Fase 1: GitHub Trending Automatizado (1 semana)
- [ ] Implementar GitHub Trending API client en Rust
- [ ] Configurar cronjob en `rust-autonomous-sidecar`
- [ ] Implementar harvest de READMEs/docs
- [ ] Implementar filtro de calidad
- [ ] Destilación automática a `codebase/*.jsonl`
- [ ] Verificar que el RAG funciona con nuevos records

### Fase 2: Stack Exchange API (1 semana)
- [ ] Implementar Stack Exchange API client
- [ ] Configurar tags relevantes
- [ ] Implementar harvest de answers
- [ ] Destilación automática a `frontend/*.jsonl`, `infrastructure/*.jsonl`
- [ ] Verificar que el RAG funciona

### Fase 3: Reddit API (1 semana)
- [ ] Implementar Reddit API client
- [ ] Configurar subreddits relevantes
- [ ] Implementar harvest de posts
- [ ] Destilación automática a `innovations/*.jsonl`
- [ ] Verificar que el oráculo consume estos records

### Fase 4: arXiv + Documentation (1 semana)
- [ ] Implementar arXiv API client
- [ ] Implementar RSS parsers para blogs técnicos
- [ ] Destilación automática a `ai_ml/*.jsonl`, `codebase/*.jsonl`
- [ ] Verificar que los agentes de ML/AI usan estos records

### Fase 5: Multi-Dominio Battery (1 semana)
- [ ] Crear estructura de directorios multi-dominio
- [ ] Migrar records existentes a dominios específicos
- [ ] Actualizar `canonical_rag.rs` para cargar multi-dominio
- [ ] Verificar que cada agente usa su dominio relevante

### Fase 6: IP Propia + Style ByeBut (1 semana)
- [ ] Implementar detección de patrones únicos
- [ ] Implementar detección de fusion de herramientas
- [ ] Implementar detección de estilo ByeBut
- [ ] Marcar records con `ip_opportunity`, `fusion_opportunity`, `style_byebut`
- [ ] Destilación a `innovations/*.jsonl`, `style_byebut/*.jsonl`

### Fase 7: Integración con Oráculo + Predictor (1 semana)
- [ ] Configurar oráculo para consumir `innovations/*`, `style_byebut/*`
- [ ] Configurar predictor para aprender de todos los dominios
- [ ] Verificar que las predicciones mejoran con más datos

### Fase 8: Actualizaciones Automáticas (continuo)
- [ ] Monitorear calidad de la battery (metrics de freshness, dedup, relevance)
- [ ] Rotar records stale a `quarantine/`
- [ ] Auto-tuning de parámetros de harvest (frecuencia, filtros)
- [ ] Alertas cuando la battery crece sin verificación

---

## Métricas de Éxito

### Battery Health
- **Total records**: objetivo 500K+ en 6 meses
- **Freshness**: 80% de records < 6 meses
- **Dedup ratio**: < 5% duplicados
- **Quality score**: 90% de records con confidence >= 0.7

### RAG Performance
- **Recall@10**: 0.8+ (top 10 results relevantes)
- **Precision@10**: 0.7+ (top 10 results correctos)
- **Latencia**: < 100ms por query

### Learning Performance
- **Oráculo accuracy**: mejora de 10% en 3 meses
- **Predictor calibration**: mejora de 15% en 3 meses
- **Agent performance**: mejora de 20% en task completion en 3 meses

---

## Próximos Pasos

1. **Empezar con Fase 1**: GitHub Trending Automatizado
2. **Validar el loop**: harvest → filtro → destilación → battery → RAG
3. **Iterar**: ajustar filtros, dominios, prompts de destilación
4. **Escalar**: agregar más fuentes (Stack Exchange, Reddit, arXiv, etc.)

¿Querés que empiece con la Fase 1 (GitHub Trending Automatizado) o preferís ajustar el plan?
