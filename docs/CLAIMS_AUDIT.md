# Auditoría de claims públicos vs implementación real

> **Fecha**: 2026-11-22 · **Alcance**: `landing-next/src/` (páginas públicas, landings verticales, pricing, trust badges) contrastado contra `server/`, `rust-*-sidecar/`, `packages/pricing/` y `docs/`.
> **Verificación en runtime paralela**: `docs/CLAIMS_AUDIT_2026-11-22.md` (mismo día, chequeos en vivo contra sidecars/Express/Supabase — ej. confirma que "~110 países" es conservador: `iso3()` mapea ~130 y advierte que "local-first" solo aplica on-prem, no en el SaaS por defecto).
> **Regla**: si el disco contradice este documento, gana el disco y se corrige acá.
> **Veredictos**: VERIFICADO (evidencia en código) · PARCIAL (existe con matices) · NO VERIFICADO/INFLADO (sin respaldo).

## Resumen ejecutivo

- `/factcheck` y `/games` son las páginas mejor alineadas (billing real, RNG provably-fair, disclaimers honestos).
- **Riesgo ALTO**: precios inventados en `src/config/landings/*-config.ts` que no coinciden con el SSOT `@byebut/pricing` ni con `server/services/planCatalog.ts`; stats de marketing sin fuente presentados como "verificados"; certificaciones (ISO 27001, HIPAA, FERPA) que no existen.
- **Riesgo MEDIO**: claims de ahorro/ROI "garantizado" sobre telemetría sintética (`server/routes/dashboard.ts` usa fórmulas, no medición); precio "$5.99/mes" en signup que no existe en ningún pricing.

---

## 1. ALTO

### 1.1 `/tech-startups` — resultados fabricados

| Ubicación                            | Claim                                                                                                          | Realidad                                                                                              | Veredicto                   |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------- |
| `app/tech-startups/page.tsx:150-163` | "+55% Tiempo de Enfoque", "+41% Velocidad de Sprint", "-25% Costos", "18x ROI", "Resultados reales de equipos" | No existe ningún case study; `reports/predictor_valuation.json:37` admite "lack of proven case study" | **NO VERIFICADO / INFLADO** |
| `app/tech-startups/page.tsx:21,120`  | "Recupera 35% del tiempo", "reduce costos en 25%"                                                              | "~25% estimado" está honesto; el 35% del hero no                                                      | PARCIAL                     |

### 1.2 Precios divergentes — dos sistemas de pricing

SSOT backend: `packages/pricing/src/constants.ts` + `server/services/planCatalog.ts`.
Landings verticales usan `landing-next/src/config/landings/*-config.ts` con precios flat **inventados**:

| Config                         | Precio mostrado                         | SSOT real                                                                                               | Veredicto                                              |
| ------------------------------ | --------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `enterprise-config.ts:103-127` | Startup $2.500/mes, Scale-Up $5.000/mes | `CORPORATE_TIERS`: $10/seat/mes (50-200 emp = $500-$2.000/mes)                                          | NO VERIFICADO                                          |
| `healthcare-config.ts:111-125` | Clinic $1.500/mes, Hospital $5.000/mes  | `HYBRID_PRICING.healthcare`: $400 base + $15/cama + 10%                                                 | NO VERIFICADO                                          |
| `school-config.ts:113-128`     | Primary $500/mes, Secondary $1.500/mes  | `SCHOOL_PRICING`: piloto $1.000/60días, $25/alumno/año                                                  | NO VERIFICADO                                          |
| `retail-config.ts:110-124`     | Small $800/mes, Medium $2.000/mes       | `PERFORMANCE_PRICING.retail`: $2.000 setup + $100 base + $0.015/kWh                                     | NO VERIFICADO                                          |
| `casino-config.ts`             | "Ahorro Garantizado", trust "-40%"      | `PERFORMANCE_PRICING.casino.minimumSavingsGuarantee:30` existe como precio pero telemetría es sintética | NO VERIFICADO                                          |
| `pricing-view.ts:130`          | Starter "hasta 3 dispositivos"          | `PLAN_CATALOG` no tiene plan `starter` (free=5, basic=20, family=8 devices)                             | PARCIAL — plan IDs del checkout ≠ tiers del middleware |
| `pricing-view.ts:112`          | Free "1 dispositivo"                    | `PLAN_CATALOG.free.devices = 5`                                                                         | PARCIAL (conservador pero inconsistente)               |

### 1.3 Certificaciones que no existen

| Ubicación                                             | Claim                                                                                                                       | Realidad                                                                                                           | Veredicto                                    |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------- |
| `SocialProofReal.tsx:364-368`                         | Pills "GDPR Compliant", "ISO 27001", "COPPA Compliant", "HIPAA-Ready", "Código Abierto" bajo "Capacidad Técnica Verificada" | GDPR/COPPA tienen implementación parcial; ISO 27001 y HIPAA sin certificación; el repo es privado (no open source) | NO VERIFICADO / INFLADO                      |
| `SocialProofReal.tsx:120,179,199,219`                 | "SLA GARANTIZADO 99.5%", "AHORRO 40%", "TURNOVER -25%", "PRODUCTIVIDAD +30%" rotulados "Capacidad Técnica Verificada"       | Constantes de `segmentConfig`, no métricas; el propio header dice "SIN MÉTRICAS FICTICIAS"                         | NO VERIFICADO / INFLADO (autocontradictorio) |
| `TrustBuilders.tsx:48-61` (schools)                   | "Cumplimiento FERPA/COPPA"                                                                                                  | FERPA no aparece implementado; COPPA sí (ageVerification, consent)                                                 | PARCIAL / INFLADO                            |
| `TrustBuilders.tsx:74-84` (enterprise)                | "99.5% uptime", "monitoring 24/7", "Success manager"                                                                        | Sin infra SLA ni on-call                                                                                           | NO VERIFICADO                                |
| `TrustBuilders.tsx:92-102` (healthcare)               | "Cumplimiento HIPAA", "Logs criptográficos inmutables"                                                                      | HIPAA solo texto en `legal_compliance_engine.rs`; audit logs existen pero no son inmutables                        | PARCIAL / INFLADO                            |
| `enterprise-config.ts:64`, `SocialProofReal.tsx:120`  | "99.5% SLA Garantizado" con compensación                                                                                    | No hay infra de SLA                                                                                                | NO VERIFICADO                                |
| `signup/page.tsx:556` + `authentication-form.tsx:661` | "Certificado COPPA / GDPR"                                                                                                  | Features de compliance existen; "certificado" implica auditoría externa que no hay                                 | PARCIAL / INFLADO                            |

---

## 2. MEDIO

### 2.1 Stats de marketing sin fuente

| Ubicación                                                      | Claim                                                                                                                                                              | Veredicto                                                                                        |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `BenefitsPremium.tsx` (stats por segmento)                     | "+42% foco", "65% menos fatiga", "3.8x ROI", "+55% compromiso", "100% respeto mutuo", "5 min activación", "+3.5h calidad" bajo eyebrow "VENTAJA REAL & VERIFICADA" | NO VERIFICADO — **corregido 2026-11-22**: stats reemplazados por etiquetas cualitativas honestas |
| `PredictiveIntelligence.tsx:241,338`                           | "Latencia <5µs", "-82% frustración", "100% Pedagógico"                                                                                                             | NO VERIFICADO — componente NO montado en páginas públicas (huérfano)                             |
| `ImpactCounter.tsx`, `WhatYouGet.tsx`, `ComparisonSection.tsx` | Métricas varias                                                                                                                                                    | N/A — huérfanos, riesgo cero hoy                                                                 |
| `family-config.ts:90`                                          | ROI "30% reducción promedio" hardcodeada en calculador                                                                                                             | NO VERIFICADO (es estimador sin disclaimer)                                                      |

### 2.2 Ahorro/ROI sobre telemetría sintética

| Ubicación                                            | Claim                                                                               | Realidad                                                                                                                                                                              | Veredicto                                         |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `casino-config.ts:66,71`, `schools/page.tsx:111,156` | "Reducción 30-40% costos energéticos", "Ahorro Energético 30-40%"                   | `server/routes/dashboard.ts:153-185` calcula `kwh_saved = totalMachines*6.8+120.4` — **fórmula sintética**. `schools/page.tsx:168` admite "certificación ESG en desarrollo" (honesto) | PARCIAL / INFLADO — falta disclaimer "estimación" |
| `packages/pricing/src/constants.ts:240,250,260`      | `minimumSavingsGuarantee: 30/25/20`                                                 | Declarado en config pero nada lo enforcea ni mide                                                                                                                                     | NO VERIFICADO                                     |
| `school-config.ts:62`                                | "Anti-Ciberacoso: detección temprana de bullying"                                   | No hay módulo de detección en server ni Rust                                                                                                                                          | NO VERIFICADO                                     |
| `retail-config.ts:51,56,66`                          | "Tracking de Turnover predictivo", "Optimización de Horarios", "Alertas de Burnout" | `fatigue.rs`/burnout risk existen; turnover prediction y schedule optimization no                                                                                                     | PARCIAL                                           |
| `office-config.ts:71,116,131`                        | "Productividad +30%", "Integraciones (Slack, Teams)"                                | Sin integraciones Slack/Teams en server                                                                                                                                               | PARCIAL / NO VERIFICADO                           |
| `healthcare-config.ts:52,56,62`                      | "NLP sub-milisegundo", "HIPAA-Ready", "Motor <1ms"                                  | Sin benchmark; HIPAA sin certificación                                                                                                                                                | NO VERIFICADO                                     |
| `family-config.ts:55,129`                            | "Recompensas $BYE por tiempo offline", "Filtros de Contenido"                       | Tokens/carbon credits existen; bloqueo de contenido depende del agente en dispositivo                                                                                                 | PARCIAL                                           |
| `government-config.ts:57,62,67,75`                   | "Zero egress", "Audit Trail inmutable", "Ed25519+SHA-256", "Compliance Garantizado" | `crypto_envelope`, `data_sovereignty.rs`, `auditLogger.ts` existen; "inmutable"/"garantizado" absolutos                                                                               | PARCIAL                                           |

### 2.3 Precios sueltos

| Ubicación             | Claim                                 | Realidad                                                      | Veredicto                   |
| --------------------- | ------------------------------------- | ------------------------------------------------------------- | --------------------------- |
| `signup/page.tsx:189` | "Plan Familiar Premium $5.99/mes"     | SSOT: legacy $9.99/mes, multi $35/mes — $5.99 no existe       | NO VERIFICADO (bug de copy) |
| `about/page.tsx:33`   | "kiles de familias usan ByeBut"       | Sin métrica de usuarios verificable                           | NO VERIFICADO               |
| `page.tsx` metadata   | `alternates.languages: es-ES + en-US` | `i18n.ts` define es/en/pt pero no hay rutas `/en` verificadas | NO VERIFICADO               |

---

## 3. VERIFICADO ✅

| Ubicación                                   | Claim                                                                         | Evidencia                                                                                                                                                                                                                                    |
| ------------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FactCheckLanding.tsx` planes               | 10 / 1.000 / 10.000 / ilimitado verificaciones por día                        | `api/factcheck.rs` `plan_daily_limit` + SQLite `fc_usage_daily`                                                                                                                                                                              |
| `FactCheckLanding.tsx` precios              | USD 49 Pro, USD 299 Business                                                  | `mercadoPago.ts` `AMOUNTS` + webhook `fcsub_*` auto-provisiona keys                                                                                                                                                                          |
| `FactCheckLanding.tsx`                      | ClaimReview schema.org, "Sin Google", modo llm, webhook_url                   | Todo en el contrato real del sidecar                                                                                                                                                                                                         |
| `FactCheckLanding.tsx` benchmark            | "100% accuracy en 47 claims"                                                  | `docs/FACTCHECK_BENCHMARK.md` + `scripts/benchmark_factcheck.py` reproducible                                                                                                                                                                |
| `FactCheckLanding.tsx` países               | "~110 países"                                                                 | `iso3()` mapea ~132 códigos → World Bank; fuentes nacionales: UY (datosUruguay), AR (BCRA inflación), BR (BCB inflación), US (FRED), MX (Banxico*, token), CL (BCCh*, credenciales), UE/EEE/UK/TR (Eurostat HICP). *condicionales a env vars |
| `games/page.tsx` + `GamesLandingClient.tsx` | "Provably Fair", RNG commit-reveal                                            | `rust-game-dev-sidecar/src/modules/casino/rng.rs`: server_seed 32B + blake3 commit + ChaCha20 + `/verify`                                                                                                                                    |
| `gamesData.ts`                              | RTPs                                                                          | Header declara "datos de marketing estáticos" + "RTP objetivo" — honesto                                                                                                                                                                     |
| `about/page.tsx:53,81`                      | GDPR/LGPD, ESG GRI/SASB/TCF                                                   | Marco roadmap explícito "Para Q4 2026" — bien etiquetado como futuro                                                                                                                                                                         |
| `schools/page.tsx:168,205`                  | "certificación ESG en desarrollo", "CO₂ Medición Certificada (en desarrollo)" | Disclaimers honestos presentes                                                                                                                                                                                                               |

---

## 4. Correcciones aplicadas (2026-11-22)

- `FactCheckLanding.tsx`: "~110 países" → "~110+ países"; "fuentes oficiales nacionales en ~110 países" → "World Bank en ~110+ países + fuentes oficiales nacionales (UY/AR/BR/US/UE)"; selector de países corregido (AR solo BCRA, BR solo BCB, UY datosUruguay/INE); plan Enterprise sin "SSO/instancias dedicadas/SLA" (ajuste del usuario).
- `BenefitsPremium.tsx`: stats numéricos inventados → etiquetas cualitativas (ajuste del usuario).
- `docs/STATE.md`: gap del claim factcheck marcado como verificado.

## 5. Correcciones aplicadas (2026-11-22, segunda pasada)

- [x] Precios `*-config.ts` vs SSOT: school→`SCHOOL_PRICING`, healthcare/enterprise→`HYBRID_PRICING` (totales calculados base+por-unidad, etiquetados con el desglose real), office→`CORPORATE_TIERS`, retail/casino/government→`PERFORMANCE_PRICING` (pay-per-savings + certificación ESG). `family-config` ya usaba `FAMILY_PRICING_MULTI`.
- [x] `signup/page.tsx` $5.99 → $9.99 (legacy `FAMILY_PRICING.premium`).
- [x] `SocialProofReal.tsx`: heroText "AHORRO 40%"/"TURNOVER -25%"/"PRODUCTIVIDAD +30%" → etiquetas cualitativas; pill "Open Source" → "API documentada"; "soberanía garantizada"/"cumplimiento verificado" suavizados.
- [x] `TrustBuilders.tsx`: "Ahorro Garantizado 30-40%" → "Pago por Resultado"; turnover/meeting-analytics → bienestar/carga.
- [x] `tech-startups`: sección "Resultados Comprobados" → "Qué podés medir con ByeBut" (capacidades reales, sin números inventados); hero sin 35%/25%; "cumplimiento garantizado" → "control de acceso y auditoría".
- [x] Casino/schools: "Ahorro Garantizado/Certificado 30-40%" → modelo pay-per-savings + "medición en desarrollo".
- [x] `healthcare-config`: claims HIPAA/"<1ms"/"sub-milisegundo" → privacidad por diseño y alertas tempranas.
- [x] `trustBenefits` de todos los configs: porcentajes inventados (99.5% SLA, +30%, +25%, COPPA Compliant, Compliance Garantizado) → etiquetas cualitativas.
- [x] `BenefitsPremium.tsx` eyebrow "VENTAJA REAL & VERIFICADA" → copy cualitativo.
- [x] Integraciones POS/Slack/Teams/LMS → eliminadas de los tiers de pricing (ya no aparecen).
- [x] Segunda pasada de claims residuales en textos de problema/solución: stats sin fuente suavizadas ("2-3 horas diarias"/"millones" en enterprise y tech-startups, "40-60%" en school, "60-80% turnover" en retail, "8-10 horas" en healthcare/retail, "15-20%" en enterprise, "100% brillo" en casino); "ESG certificado"/"Soporte 24/7" de family → "Reportes ESG"/"Soporte prioritario"; "garantías de soberanía/compliance" y "zero egress" de government → formulaciones de capacidad; "ROI verificable" de casino en TrustBuilders → copy cualitativo.
- [x] `about` "miles de familias" → "Con ByeBut, las familias pueden:" (sin conteo inventado; criterio del usuario: nada de números de usuarios sin evidencia, el crecimiento se demuestra con usuarios reales).
- [x] Idiomas alternates sin rutas `/en` → `en-US` eliminado de `page.tsx` (no existe ruta `/en`); queda solo `es-ES`.
- [x] ROI calculators de los 8 `*-config.ts` → **eliminados por completo** (`roiCalculator` removido de family/school/healthcare/enterprise/retail/casino/government/office). Usaban constantes inventadas (30% reducción, $50/hora) y no aportaban valor verificable; el template ya no los renderiza.
