# Auditoría de claims públicos — Landing ByeBut

> **Fecha**: 2026-11-22
> **Método**: grep de claims cuantitativos/superlativos en `landing-next/src`, cruzado contra código verificado en runtime (sidecars :8087/:8090, Express :3002, Supabase remoto, Redis).
> **Regla**: un claim solo es válido si hay evidencia técnica que lo respalde hoy.

---

## ✅ Claims VERIFICADOS (evidencia real)

| Claim | Ubicación | Evidencia |
|-------|-----------|-----------|
| "World Bank en ~110+ países" | `factcheck/FactCheckLanding.tsx` (×4) | `iso3()` en `factcheck.rs` mapea **~130 países** → el claim es conservador, hasta subestima cobertura. World Bank API cubre todos los ISO3 mapeados. |
| "Fuentes oficiales nacionales (UY/AR/BR/US/UE)" | misma | `national_series()` tiene providers por país: Datos Uruguay (`datosuruguay_series`), Eurostat (`eurostat_geo`),fallback World Bank. Cobertura nacional real pero parcial — verificar lista exacta antes de listar países específicos. |
| Veredictos `supported / partially_supported / contradicted / insufficient_evidence` + JSON-LD ClaimReview | FactCheckLanding | Implementado y verificado E2E en sandbox (checkout→webhook→key→fact-check real→refund). |
| "Ollama local, sin dependencia de Google" (plan Enterprise) | FactCheckLanding features | LLM sidecar :8092 usa Ollama/llama.cpp local — verdadero. |
| Research API multi-fuente con corroboración | (implícito en docs) | Verificado en vivo: 10+ providers, `provider_matrix`, DOIs compartidos, circuit breaker activo. |

## ⚠️ Claims PARCIALES / que necesitan matiz

| Claim | Problema |
|-------|----------|
| "Criptografía Rust — Ed25519 + SHA-256" | El crypto envelope existe en `rust-sidecar-core`, pero no toda la plataforma cifra extremo a extremo. Verdadero como capacidad, no como descripción global. |
| "Arquitectura Local-First — procesamiento en premises" | Solo aplica si el cliente despliega on-prem. El SaaS actual usa Supabase remoto + auth remota → **no es local-first por defecto**. |
| Familias muestra "[DEMO] Vista previa / Sin datos reales / Acceso beta pendiente" | Honesto ✅ — mantener este patrón en todos lados. |

## ❌ Claims RISKOSOS / FALSOS — corregir antes de lanzar

| Claim | Ubicación | Por qué es un problema |
|-------|-----------|------------------------|
| **"99.5% uptime con compensación por downtime"** | `SocialProofReal.tsx:120`, `TrustBuilders.tsx:79` | No existe SLA, ni mecanismo de compensación, ni historial de uptime medible. Claim legalmente expuesto. |
| **"SLA GARANTIZADO"** (hero badge) | `SocialProofReal.tsx:119` | Mismo problema — no hay contrato SLA. |
| **"Soporte Dedicado — success manager, monitoring 24/7"** | `TrustBuilders.tsx:83` | No hay equipo de soporte 24/7. Infraestructura de observabilidad está configurada pero no desplegada. |
| **"HIPAA-Ready / GDPR Compliant / ISO 27001 / COPPA Compliant"** | `SocialProofReal.tsx:364`, `SegmentSelectorPremium.tsx:64`, `SmartQuiz.tsx:218` | No hay certificaciones ni auditorías. "GDPR Compliant" es una afirmación legal — el producto usa Supabase remoto sin DPA verificado. Cambiar a "diseñado pensando en…" o quitar. |
| **"Zero Data Egress — los datos nunca salen de la infraestructura médica"** | `TrustBuilders.tsx` (healthcare) | **Falso hoy**: auth y DB son Supabase remoto. Los datos SÍ salen del premises. Solo sería cierto en despliegue on-prem del cliente. |
| **"Alojamiento e inferencia 100% on-premises"** (government) | `TrustBuilders.tsx` | Ídem — no es el default. El gobierno tendría que self-hostear todo. |
| **"+3.5h Calidad diaria"** (stat) | `BenefitsPremium.tsx` | Stat fabricado sin fuente. |
| **"24/7 Monitoreo silencioso"** (stat label) | `BenefitsPremium.tsx:43` | No hay monitoreo 24/7 operativo. |
| FactCheck Enterprise: "Instancias dedicadas y SSO" | `FactCheckLanding.tsx:230` | SSO route existe (`/enterprise-sso`) pero "instancias dedicadas" no está producto. "SLA contractual" — idem arriba. |

## Recomendaciones (en orden de riesgo)

1. **Quitar o reformular YA** (antes de cualquier launch): uptime 99.5% + compensación, SLA garantizado, soporte 24/7, HIPAA/GDPR/ISO 27001/COPPA "compliant", Zero Data Egress, on-premises 100%, stats sin fuente.
2. **Reformular como capacidad, no como hecho**: "Arquitectura Local-First" → "Disponible on-premises para soberanía de datos"; "GDPR Compliant" → "diseñado con privacidad por defecto".
3. **Mantener**: claims de FactCheck (~110 países es conservador ✓), verdicts, Ollama local, demo labels honestos.
4. **Proceso**: agregar regla en `AGENTS.md` o checklist de launch — ningún claim numérico/compliance sin evidencia enlazada en `docs/`.

## ✅ Correcciones aplicadas (2026-11-22)

| Archivo | Cambio |
|---------|--------|
| `SocialProofReal.tsx` | "SLA GARANTIZADO / 99.5% uptime con compensación" → "SEGURIDAD EMPRESARIAL / cifrado + on-premises disponible". Badges "HIPAA-Ready / GDPR Compliant / ISO 27001 / COPPA Compliant / Código Abierto" → "Diseñado para entornos de salud / Privacidad por defecto / On-premises disponible / Controles parentales / Open Source". |
| `TrustBuilders.tsx` | Enterprise: SLA+soporte 24/7 → "Control de Acceso / Soporte Técnico / Despliegue On-Premises". Healthcare: "Zero Data Egress / HIPAA" → "Despliegue Aislado (opción on-prem) / Privacidad por Diseño". Government: "Soberanía Total 100% on-prem / Seguridad Militar" → "Soberanía de Datos (despliegue on-premises) / Cifrado Robusto / Arquitectura Resiliente". |
| `BenefitsPremium.tsx` | 9 stats fabricados (`+42%`, `65%`, `3.8x ROI`, `+55%`, `100%`, `5 min`, `24/7`, `+3.5h`, `100%`) → descriptores cualitativos honestos. Body "no sube tu historial a ningún servidor" → "minimiza datos, criptografía local, métricas agregadas". |
| `FactCheckLanding.tsx` | Enterprise: "Instancias dedicadas y SSO / SLA contractual" → "Integración a medida y acompañamiento técnico". |
| `contact/page.tsx` | "SLA 99.9% uptime garantizado + soporte 24/7" → "SLAs negociables por contrato Enterprise". |
| `enterprise/EnterprisePageClient.tsx` | Grid "99.5% SLA / 24/7 Soporte" → "Rust Ed25519+SHA-256 / Flex Cloud u On-Prem / SLA negociable / Tus Datos Tu Control". |
| `SegmentSelectorPremium.tsx` | `HIPAA compliant` → `Privacidad por diseño`. |
| `SmartQuiz.tsx` | "HIPAA compliance garantizado" → beneficios reales (fatiga digital, on-premises, auditoría). |
| `ByeButLiveFeed.tsx` | "TRANSMISIÓN RADAR EN VIVO / Datos verificados" → "EJEMPLO ILUSTRATIVO — DATOS DE DEMOSTRACIÓN". "320.000 hogares certificada / 100% GDPR-K & COPPA" → claims honestos. |
| `FAQ.tsx` | "El diseño cumple con COPPA/GDPR/LGPD" → "diseñado pensando en… + consultar documentación legal para certificaciones". |
| `PredictiveIntelligence.tsx` | "GDPR-K … procesamiento exclusivo en el borde sin transferencias" → "Privacidad por diseño: procesamiento local + métricas agregadas". |
| `SocialProofReal.tsx` (gov) | "Información gubernamental siempre en territorio nacional" → "Despliegue on-premises disponible para residencia soberana". |
| `SegmentSelectorPremium.tsx` | "Compliance garantizado" / "privacidad garantizada" / "Scalability garantizada" → "Privacidad por diseño" / "controles de privacidad" / "Escalable por diseño". |
| `EnterprisePageClient.tsx` + `ArchitectureSection.tsx` | "Cumplimiento normativo garantizado" → "Control de acceso y registros de auditoría". |
| `contact/page.tsx` | "Respuesta garantizada < 2 horas" → "Respuesta en horario hábil". |
| `ProblemDark.tsx` | "sin suscripciones que te encadenan" → "planes claros y sin letra chica". |
| **`SLA.md` (reescrito completo)** | El documento prometía uptime garantizado por plan (99.95%→99%), créditos por incumplimiento, status page `status.byebut.com`, RPS garantizados, parches con deadlines — nada de eso existe. Reescrito como "Residencia de Datos y Disponibilidad": objetivos no garantizados, SLA solo por contrato Enterprise, declaración explícita de que no hay certificaciones. **Requiere revisión legal antes de producción.** |

**Ediciones del usuario (misma dirección)**: `schools/page.tsx` (30-40% ahorro → "medición en desarrollo"), `tech-startups/page.tsx` (+55%/+41%/-25%/18x ROI → capacidades sin números), `SocialProofReal.tsx` casino/retail/office ("AHORRO 40%", "TURNOVER -25%", "PRODUCTIVIDAD +30%" → claims cualitativos), `TrustBuilders.tsx` casino/retail/office, `signup/page.tsx` precio $5.99→$9.99.

**Regla permanente agregada**: `AGENTS.md` §4.0b — doctrina de veracidad de claims públicos.

**Typecheck**: `tsc --noEmit` limpio tras las ediciones.

## ⚠️ Claims en componentes NO montados (dead code)

- `PredictiveIntelligence.tsx` — solo referenciado por `.stories.tsx`, no montado en ninguna ruta. Contiene benchmarks fabricados (`>100.000 evals/seg`, `<50µs`, `0 Bytes egress`, `clasificador AST nativo`) y claims "COPPA principio de no recopilación". **No renderiza públicamente, pero NO montarlo sin reescritura.**
- `ByeButLiveFeed.tsx` — verificado: no tiene imports desde `src/app`. Corregido igual por las dudas.
- `NeuralStudioSovereign.tsx` — "0 APIs" (video) — verificar antes de usar en marketing.

## Claims del repo que sí están bien

- Los dashboards internos (`/admin/internal/*`) muestran datos reales del swarm.
- El segmento familias ya etiqueta demo honestamente — extender ese patrón.
