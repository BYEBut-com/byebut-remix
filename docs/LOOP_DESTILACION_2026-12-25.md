# Loop de Destilación de Conocimiento — GitHub Patterns → Battery Canónica → Swarm RAG

**Fecha**: 2026-12-25
**Objetivo**: Documentar el flujo de investigación externa → extracción de patrones → destilación a battery canónica → consumo por el swarm vía RAG.

---

## Flujo Completo

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ 1. INVESTIGACIÓN EXTERNA                                                   │
│    - Web search por sesión de las 10 sesiones del repo                     │
│    - Identificar repos de referencia en GitHub (3-5 por sesión)             │
│    - Leer READMEs y archivos clave de los repos                           │
└──────────────────────────────┬──────────────────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ 2. EXTRACCIÓN DE PATRONES                                                   │
│    - Identificar patrones arquitectónicos reutilizables                      │
│    - Documentar: flows, estructuras de datos, APIs, mecanismos clave        │
│    - Documento fuente: `.agents/data/research/github-patterns-distillation-*.md` │
└──────────────────────────────┬──────────────────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ 3. DESTILACIÓN A BATTERY CANÓNICA                                           │
│    - Script: `.agents/skills/byebut-knowledge-distill/scripts/distill.mjs`  │
│    - Por patrón: --domain, --query, --summary, --files, --verify, --confidence │
│    - Output: JSONL en `.agents/training/canonical/self_generated/research_learnings.jsonl` │
│    - Schema QA: {prompt, response, metadata.type}                           │
└──────────────────────────────┬──────────────────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ 4. ACTUALIZACIÓN DE MANIFEST.MD                                               │
│    - Actualizar conteo de records en `research_learnings.jsonl`              │
│    - Agregar nota de fecha y origen (+45 records GitHub patterns 2026-12-25)  │
└──────────────────────────────┬──────────────────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ 5. CONSUMO POR EL SWARM (RAG)                                               │
│    - `canonical_rag.rs` (rust-shared-modules) carga todos los *.jsonl      │
│    - Inyecta como contexto en prompts de agentes via RAG                    │
│    - Si el conocimiento no está en la battery, NO existe para el sistema    │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Paso 1: Investigación Externa

**Entrada**: Las 10 sesiones para completar el repo end-to-end.

**Acción**:
- `web_search` por cada sesión (3-5 repos de referencia)
- `webfetch` de READMEs y archivos clave de los repos
- Identificar patrones arquitectónicos, mecanismos, APIs, estructuras de datos

**Salida**: Documento de destilación con patrones extraídos (`.agents/data/research/github-patterns-distillation-*.md`)

**Ejemplo**: Mercado Pago Checkout → `goncy/next-mercadopago`, `dedekpo/mercadopago-nextjs-by-andredev`, `DylanNavarro97/mp-checkout-int`

---

## Paso 2: Extracción de Patrones

**Patrones buscados**:
- Flows de usuario (checkout, pairing, OAuth)
- Estructuras de datos (rules, attendance, audit logs)
- APIs y contratos (webhook verification, token refresh)
- Mecanismos de seguridad (HMAC-SHA256, seed commitment, PII encryption)
- Cálculos matemáticos (proration, MACC curves, ESG scoring)
- Patrones de UI (role-based dashboards, pricing quiz)

**Formato del documento fuente**:
- Por sesión (10 sesiones)
- Por patrón con código de ejemplo
- Archivos de aplicación a ByeBut Remix
- Verificación esperada

---

## Paso 3: Destilación a Battery Canónica

**Script**: `.agents/skills/byebut-knowledge-distill/scripts/distill.mjs`

**Parámetros**:
- `--domain`: `research:<dominio>` (ej: `research:mercado_pago_checkout`)
- `--query`: La pregunta que otro agente haría (no título de sección)
- `--summary`: Conocimiento autocontenido (~1200 chars max)
- `--files`: Paths reales verificados en disco
- `--verify`: Cómo se comprobó (comando/test/endpoint)
- `--confidence`: 0.5–1.0 (0.9+ solo si verificado en disco/runtime)
- `--dry-run`: Previsualizar sin escribir
- `--strict`: Gate verify→learn→distill (exige evidencia)

**Destino automático**:
- Dominio `research:*` → `research_learnings.jsonl` (QA shape)
- Otros dominios → archivos según tabla del skill

**Schema QA**:
```json
{
  "prompt": "¿Cómo implementar X?",
  "response": "Patrones resumidos...",
  "metadata": {
    "type": "qa",
    "domain": "research:mercado_pago_checkout",
    "source": "github_patterns",
    "confidence": 0.8,
    "files": ["..."],
    "verification": "..."
  }
}
```

---

## Paso 4: Actualización de MANIFEST.md

**Archivo**: `.agents/training/canonical/MANIFEST.md`

**Acción**:
- Actualizar conteo de records en `research_learnings.jsonl`
- Agregar nota de fecha y origen (+45 records GitHub patterns 2026-12-25)

**Ejemplo**:
```
| research_learnings.jsonl | 83 | knowledge flywheel (+45 records GitHub patterns 2026-12-25) |
```

---

## Paso 5: Consumo por el Swarm (RAG)

**Carga**: `canonical_rag.rs` (rust-shared-modules) carga todos los `*.jsonl` de `.agents/training/canonical/` en cada arranque/reload del sidecar.

**Inyección**: Los records se inyectan como contexto en prompts de agentes vía RAG cuando el query matchea.

**Regla de oro**: Si el conocimiento no está en la battery, **no existe para el sistema** — aunque esté en docs o en el chat.

---

## 10 Sesiones Destiladas (2026-12-25)

| Sesión | Dominio | Query | Archivos de Aplicación |
|--------|---------|-------|------------------------|
| 1. Revenue (Mercado Pago) | `research:mercado_pago_checkout` | ¿Cómo implementar checkout sandbox de Mercado Pago con webhook verification en Next.js? | `landing-next/src/hooks/usePaywall.ts, server/routes/codeCloneArmy.ts, server/services/codeCloneArmyLicenseService.ts` |
| 2. Families Dashboard | `research:families_dashboard` | ¿Cómo implementar dashboard de parental controls con device pairing, time budgets y request workflow? | `device-agent/src/main.py, server/routes/deviceAgent.ts` |
| 3. Enterprise SaaS | `research:enterprise_saas` | ¿Cómo implementar pricing quiz para SaaS enterprise con proration math? | `packages/pricing, landing-next/src/app/dashboard/enterprise/page.tsx` |
| 4. Schools Dashboard | `research:schools_dashboard` | ¿Cómo implementar role-based dashboards para escuelas con attendance tracking? | `server/middleware.ts, landing-next/src/app/dashboard/schools/page.tsx` |
| 5. Healthcare Compliance | `research:healthcare_compliance` | ¿Cómo implementar HIPAA compliance controls con PII encryption y audit logging? | `rust-shared-modules/src/crypto_envelope.rs, server/services/auditLog.ts` |
| 6. Carbon/ESG | `research:carbon_esg` | ¿Cómo implementar Scope 1/2/3 calculation con MACC curves para ESG reporting? | `rust-carbon-sidecar/src/calculations.rs, landing-next/src/app/dashboard/carbon/page.tsx` |
| 7. Casino Provably Fair | `research:casino_provably_fair` | ¿Cómo implementar provably fair RNG con HMAC-SHA256 seed commitment? | `rust-game-dev-sidecar/src/rng.rs, server/routes/casino.ts` |
| 8. Social Connectors | `research:social_connectors` | ¿Cómo implementar OAuth 2.0 flow para X/LinkedIn con publishing y token refresh? | `server/routes/social.ts, landing-next/src/app/dashboard/marketing/page.tsx` |
| 9. ISO 17025 QMS | `research:iso_17025_qms` | ¿Cómo implementar QMS dashboard con document hierarchy y ISO 17025 clause mapping? | `server/services/norms/, landing-next/src/app/dashboard/norms/page.tsx` |
| 10. Legal Gate | `research:legal_gate` | ¿Cómo cerrar legal gate con ToS cláusulas y registro de marca DNPI? | `.harness/legal-gate.json, landing-next/src/app/legal/tos/page.tsx` |

---

## Anti-patrones

- NO meter secrets, tokens, paths absolutos de máquina, ni datos de usuario
- NO copiar contenido del doc entero — summaries densos > excerpts largos
- NO inventar dominios nuevos sin verificar cómo los consume el RAG
- NO escribir records vacíos — la battery se contamina con ruido

---

## Próximos Pasos

1. **Validar el RAG**: Verificar que los nuevos records aparecen en `canonical_rag.rs` al recargar el sidecar
2. **Test de retrieval**: Consultar al oráculo/prediction con queries de las 10 sesiones y verificar que se matcheen los nuevos records
3. **Iteración**: En las próximas sesiones de implementación, los agentes deberían usar estos patrones destilados vía RAG
