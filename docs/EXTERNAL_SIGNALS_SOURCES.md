# External Signals — catálogo de fuentes que enseñan (100+)

**Estado**: catálogo v1 · **Fecha**: 2026-12-21
**Propósito**: alimentar `env_beliefs` del Mind Model (`docs/MIND_MODEL.md`) con señales **externas** — lo que pasa fuera de las paredes de ByeBut. Complementa las señales internas (§3 del Mind Model).
**Regla de oro**: ninguna fuente entra a una creencia sin procedencia verificable. Si no podemos decir de dónde salió el dato, no es dato — es rumor.

## 0. Metodología anti-trucha (innegociable)

### 0.1 Tiers de confianza por fuente

| Tier | Qué es | Puede sostener una creencia sola |
|---|---|---|
| **T1 — Primaria** | La propia empresa: sitio oficial, pricing, docs, páginas legales, app store listing, repo GitHub, filing regulatorio, texto de ley | Sí |
| **T2 — Reputable** | Organismo de investigación serio (NN/g, Pew, universidad), regulación oficial, estándar publicado | Solo con corroboración T1 o 2×T2 |
| **T3 — Comunidad** | Reddit, HN, foros, reviews no verificadas | Nunca sola — solo como *lead* para buscar la fuente T1 |

### 0.2 Pipeline de ingesta (cómo entra un dato)

```
fuente registrada → fetch (research service :8087, 19 proveedores
corroborados) → extracción con provenance {url, fetched_at, método}
→ fact-check (:8087 /api/v1/factcheck) para claims verificables
→ env_beliefs con confidence + falsifier + source_urls[]
```

- **Todo belief externo declara**: `source_urls[]`, `fetched_at`, `extractor`, `confidence`, `falsifier` (qué evento lo refutaría), `tier_min` (la fuente más débil usada).
- **Regla de entrada**: una creencia externa necesita ≥1 fuente T1 **o** ≥2 fuentes T2 independientes coincidiendo. T3 solo genera *hipótesis de investigación*, nunca beliefs.
- **Re-verificación**: fuentes T1 se re-scrapean trimestral o ante evento (competidor lanza feature → re-correr su pricing/docs). Una creencia con `fetched_at` > 90 días baja su confidence automáticamente (freshness lens).
- **Anti-alucinación**: el research service nunca inventa — reporta lo que cada fuente devolvió. El fact-checker verifica claims numéricos/nombres contra estadísticas oficiales. El LLM solo *resume*; nunca *afirma* sin URL adjunta.
- **Registro**: cada fuente del catálogo §1-12 tiene `id`, `url`, `tier`, `niche`, `qué_observa`, `cadencia`. El registro vive en `.harness/external-sources.json` (generado/mantenido junto a `facts.json`).

### 0.3 Qué NO hacemos

- No rankear por "lo que dice Twitter" — T3 no es evidencia.
- No copiar precios/features de memoria del modelo — solo del fetch fechado.
- No tratar una landing bonita como producto real — verificar docs/API/pricing antes de afirmar capacidad.
- No confundir "lo anunciaron" con "lo tienen" — capability claims requieren evidencia de funcionamiento (docs, API, review de usuario T2).

---

## 1. Marketplaces y confianza de compra (12)

| # | Fuente | Qué observa (señal) | Verificación |
|---|---|---|---|
| 1 | Temu UY — políticas legales + footer | notice&takedown, purchase protection, programas afiliados, onboarding seller | ✅ hecho (sesión 2026-12-21) — T1: `temu.com/uy/intellectual-property-policy.html`, `temu.com/uy/temu-purchase-protection.html`, `temu.com/uy/return-and-refund-policy.html` |
| 2 | Mercado Libre — portal de PI + buyer protection + reputación | cómo un marketplace LatAm grande hace enforcement de PI y reputación de vendedor | T1: `mercadolibre.com/jms/mlu/lgz/seguridad` + help IP portal |
| 3 | Amazon — A-to-Z Guarantee + IP Notice + Seller Central requirements | el estándar oro de protección al comprador y requirements de vendedor | T1: `amazon.com/gp/help` + `sellercentral.amazon.com` policies |
| 4 | eBay — VeRO program + seller standards | programa de verificación de derechos (ROI) — modelo de "trusted reporter" | T1: `ebay.com/vero` |
| 5 | Etsy — IP policy + case system + seller handbook | cómo un marketplace de handmade maneja PI + disputas | T1: `etsy.com/legal/policy` + `etsy.com/sell` |
| 6 | AliExpress — buyer protection + IP portal | protección comprador cross-border (paralelo a Temu) | T1: `aliexpress.com` help/policies |
| 7 | Shein — IP policy + return policy | fast-fashion marketplace: PI + devoluciones | T1: `shein.com` policies |
| 8 | Shopee — buyer/seller protection | marketplace SEA→global, modelo de escrow | T1: `shopee.com` policies |
| 9 | Shopify — Shop Pay buyer protection + marketplace trust | cómo la infra de pagos genera confianza | T1: `shopify.com` + `shop.app` docs |
| 10 | Wallapop — trust & safety UY/EU | marketplace C2C de segunda mano (relevante UY) | T1: `wallapop.com` trust&safety pages |
| 11 | Trustpilot — metodología anti-fake-reviews | cómo un sitio de reviews verifica autenticidad (estándar de industria) | T1: `trustpilot.com/legal` + business.trustpilot.com methodology |
| 12 | G2 / Capterra — verificación de reviews B2B | validación de reviews por compra real (modelo "verified review") | T1: `g2.com` legal + `capterra.com` methodology |

## 2. Parental control y seguridad familiar (10)

| # | Fuente | Qué observa | Verificación |
|---|---|---|---|
| 13 | Google Family Link — policies + Play policies for kids | el estándar de control parental gratis (qué puede/can't un padre) | T1: `families.google.com` + `support.google.com/families` |
| 14 | Apple — Screen Time + Family Sharing docs | el modelo iOS de límites y comunicación | T1: `support.apple.com` guides |
| 15 | Qustodio — features + pricing + research reports | el incumbente pago: qué monitorea, cómo lo vende, qué publica de investigación | T1: `qustodio.com` + `qustodio.com/research` |
| 16 | Bark — metodología de alertas AI | "menos alertas, más señal" — filtran por severidad con ML | T1: `bark.us` + blog de metodología |
| 17 | Aura — bundle familiar (VPN+monitor+identity) | el modelo "todo-en-uno familiar" y su pricing | T1: `aura.com` |
| 18 | Canopy — adult content blocking tech | filtrado a nivel DNS/red vs app-level — diferencia técnica real | T1: `canopy.us` |
| 19 | OurPact — location + screen contracts | geofencing + límites negociados — modelo "contrato" familiar | T1: `ourpact.com` |
| 20 | Net Nanny — approach de monitoreo | monitoreo granular vs enfoque de bienestar | T1: `netnanny.com` |
| 21 | Stalkerware/mSpy — el lado oscuro | qué NO hacer: legalidad, ética, por qué ByeBut se diferencia | T1: análisis de `eff.org`/`accessnow` (T2) sobre stalkerware |
| 22 | Thorn — investigación child safety | research org serio sobre protección infantil digital | T2: `thorn.org` research |

## 3. EdTech y gestión escolar (8)

| # | Fuente | Qué observa | Verificación |
|---|---|---|---|
| 23 | Google Classroom — guardian summaries + data practices | qué ven los padres, qué datos recolectan (FERPA/COPPA) | T1: `support.google.com/edu` + `workspace.google.com/terms` |
| 24 | Canvas/Instructure — LMS analytics + docs | métricas de engagement docente-estudiante | T1: `community.canvaslms.com` + docs |
| 25 | Moodle — approach open-source | LMS self-hosted, privacidad por arquitectura | T1: `docs.moodle.org` |
| 26 | Khan Academy — modelo gratis + district partnerships | cómo escala edu gratis con districts | T1: `khanacademy.org` + `learn.khanacademy.org` |
| 27 | Seesaw — family engagement | comunicación escuela-familia (paralelo a nuestro dashboard familia) | T1: `seesaw.me` |
| 28 | ClassDojo — behavior economy | economía de incentivos en aula — qué motiva a niños/adolescentes | T1: `classdojo.com` + `teachers.classdojo.com` |
| 29 | GoGuardian — monitoreo escolar | qué tan lejos llega el monitoreo en escuelas (límites éticos) | T1: `goguardian.com` |
| 30 | FERPA + COPPA — textos de las leyes | los límites legales reales de datos de menores en EE.UU. (referencia para LATAM) | T1: `studentprivacy.ed.gov` + `ftc.gov/coppa` |

## 4. ESG, carbono y energía (10)

| # | Fuente | Qué observa | Verificación |
|---|---|---|---|
| 31 | Watershed — carbon accounting enterprise | el estándar enterprise de medición de carbono | T1: `watershed.com` + docs |
| 32 | Persefoni — carbon platform | carbon accounting + climate risk | T1: `persefoni.com` |
| 33 | Sweep — ESG data management | cómo estructuran data ESG para reportes | T1: `sweep.net` |
| 34 | Plan A — carbon accounting | evaluación de huella + reduction plans | T1: `plana.earth` |
| 35 | Sylvera / Isometric — carbon ratings | cómo se *califica* un crédito de carbono (verificación real, no promesa) | T1: `sylvera.com` + `isometric.com` |
| 36 | Patch — carbon marketplace | marketplace de créditos con verificación de proyectos | T1: `patch.io` |
| 37 | SINAI Technologies — power optimization | IoT + AI para eficiencia energética (paralelo a nuestro smart TV/energy) | T1: `sinai.com` |
| 38 | South Pole — proyectos de offset | cómo se estructura un proyecto de compensación verificable | T1: `southpole.com` |
| 39 | B Lab / B Corp — criterios de certificación | qué exige una certificación ESG real (estándar de evaluación) | T1: `bcorporation.net` |
| 40 | CDP — framework de disclosure | el estándar global de reporte de sostenibilidad | T1: `cdp.net` |

## 5. Gaming responsable y casino (8)

| # | Fuente | Qué observa | Verificación |
|---|---|---|---|
| 41 | GamCare (UK) — charity líder RG | la referencia mundial en juego responsable | T1: `gamcare.org.uk` |
| 42 | Gamban — software de bloqueo | blocking a nivel dispositivo/navegador para juego | T1: `gamban.com` |
| 43 | BetBlocker — auto-exclusión gratuita | el estándar de auto-exclusión gratuita (modelo a copiar) | T1: `betblocker.com` |
| 44 | GamStop (UK) — registro nacional | self-exclusion a nivel industria (precedente regulatorio) | T1: `gamstop.co.uk` |
| 45 | Kindbridge — behavioral health gambling | tratamiento + tecnología para RG | T1: `kindbridge.com` |
| 46 | UK Gambling Commission — licence conditions & codes | la regulación que todo operador UK debe cumplir (referencia de compliance) | T1: `gamblingcommission.gov.uk` |
| 47 | EPIC / RG Check — estándares industria | criterios de "responsible gambling" auditables | T1: `epic.org`/`rgcheck.org` |
| 48 | Uruguay — Ley de Juegos de Azar + DGI | el marco legal local de apuestas/juegos (crítico para nuestro casino UY) | T1: `im.gub.uy` / `dgi.gub.uy` |

## 6. Swarm, agentes y orquestación IA (12)

| # | Fuente | Qué observa | Verificación |
|---|---|---|---|
| 49 | LangGraph docs — stateful agent graphs | cómo modelan estado + ciclos en agentes | T1: `langchain-ai.github.io/langgraph` |
| 50 | CrewAI — role-based crews | crews con roles y procesos jerárquicos/secuenciales | T1: `docs.crewai.com` |
| 51 | AutoGen (Microsoft) — multi-agent | conversaciones entre agentes + GroupChat | T1: `microsoft.github.io/autogen` |
| 52 | OpenAI Agents SDK / Swarm — handoffs | handoffs entre agentes + guardrails | T1: `openai.github.io/openai-agents-python` |
| 53 | Anthropic — MCP (Model Context Protocol) | el estándar emergente de tools/contexto para agentes | T1: `modelcontextprotocol.io` + `docs.anthropic.com` |
| 54 | Devin/Cognition — playbooks + skills | **nosotros mismos**: cómo estructura un agente comercial sus skills/playbooks (benchmark interno) | T1: `docs.devin.ai` |
| 55 | Sierra — agent CX benchmarks | métricas públicas de agentes de customer experience | T1: `sierra.ai` |
| 56 | Glean — enterprise agent search | RAG empresarial + permisos por rol | T1: `glean.com` + docs |
| 57 | Harvey — legal agent | agente legal enterprise (paralelo a nuestro legal vertical) | T1: `harvey.ai` |
| 58 | LangSmith / Braintrust — agent observability | cómo se *mide* calidad de agentes (traces, evals, scores) — referencia para nuestro swarm | T1: `smith.langchain.com` + `braintrust.dev` |
| 59 | OpenTelemetry GenAI conventions | el estándar de telemetría para sistemas de agentes | T1: `opentelemetry.io` + GitHub spec |
| 60 | MultiOn / Adept — computer-use agents | agentes que operan software real (browser/desktop) | T1: `multion.ai` + `adept.ai` |

## 7. Predicción e incertidumbre (8)

| # | Fuente | Qué observa | Verificación |
|---|---|---|---|
| 61 | Metaculus — forecasting platform | scoring rules + agregación de predicciones (cómo se mide "buen predictor") | T1: `metaculus.com` + `metaculus.com/faq` |
| 62 | Manifold Markets — play-money prediction | mercados de predicción con reputación (sin dinero real = menos regulación) | T1: `manifold.markets` |
| 63 | Polymarket — prediction market real | mercado de eventos con dinero real (volvió a EE.UU. tras regulación) | T1: `polymarket.com` + news SEC/CFTC |
| 64 | Kalshi — CFTC-regulated event contracts | el modelo legal regulado de prediction markets | T1: `kalshi.com` + `cftc.gov` |
| 65 | Good Judgment — superforecaster methodology | cómo se entrena y mide a superforecasters (referencia para nuestro prediction engine) | T1: `goodjudgment.com` + Tetlock papers |
| 66 | Tetlock — "Superforecasting" research | la ciencia de la calibración (papers públicos) | T2: papers académicos + `goodjudgment.com` |
| 67 | Hypermind / Swift Centre — expert aggregation | cómo se agregan opiniones de expertos | T1: `hypermind.com` + `swiftcentre.org` |
| 68 | INFER (Good Judgment platform) | plataforma de forecasting para equipos | T1: `infer-pub.com` |

## 8. Creadores, video y contenido (10)

| # | Fuente | Qué observa | Verificación |
|---|---|---|---|
| 69 | Runway — gen video + credits | modelo de créditos por generación + calidad | T1: `runwayml.com` + pricing |
| 70 | Pika — gen video | features + límites del plan free/pro | T1: `pika.art` |
| 71 | Kling (Kuaishou) — gen video | el modelo chino de video gen (calidad/precio) | T1: `klingai.com` |
| 72 | ElevenLabs — voice AI tiers | pricing por caracteres + calidad de voz | T1: `elevenlabs.io` |
| 73 | HeyGen — avatar video | video con avatar + traducción (enterprise) | T1: `heygen.com` |
| 74 | Synthesia — enterprise avatar | avatar corporativo (diferente a creator) | T1: `synthesia.io` |
| 75 | Descript — edit-by-text | edición de video por transcripción (UX disruptiva) | T1: `descript.com` |
| 76 | Opus Clip — repurposing | clip largo → shorts virales (algoritmo de selección) | T1: `opus.pro` |
| 77 | CapCut — free→pro funnel | cómo un editor gratis convierte a pro | T1: `capcut.com` |
| 78 | YouTube — monetization policies + Creator Academy | las reglas de monetización (qué se permite, demonetización) | T1: `support.google.com/youtube` + `youtube.com/creators` |

## 9. Pagos y fintech LatAm/Uruguay (10)

| # | Fuente | Qué observa | Verificación |
|---|---|---|---|
| 79 | Mercado Pago — docs UY + dispute flow | **ya integramos**: fees, contracargos, refunds, webhooks | T1: `mercadopago.com.uy/developers` |
| 80 | dLocal — LatAm payments docs | pagos cross-border LatAm (expansión regional) | T1: `dlocal.com` + docs |
| 81 | Kushki — Ecuador/LatAm | pagos + fraude en LatAm | T1: `kushkipagos.com` |
| 82 | Ualá — neobank LatAm | cuenta + tarjeta + inversión (UX de finanzas personales) | T1: `uala.com.ar` |
| 83 | Nubank — Brazil scale | el playbook de neobank que escala (referencia regional) | T1: `nubank.com.br` |
| 84 | BCU Uruguay — marco de pagos | regulación del sistema de pagos uruguayo | T1: `bcu.gub.uy` |
| 85 | DGI Uruguay — facturación electrónica (CFE) | el estándar fiscal local para cobrar en UY | T1: `dgi.gub.uy` |
| 86 | Agesic — protección de datos UY | la agencia de datos personales uruguaya (Ley 18.331) | T1: `agesic.gub.uy` |
| 87 | PCI DSS — estándar seguridad pagos | qué exige el estándar para manejar tarjetas | T1: `pcisecuritystandards.org` |
| 88 | Stripe — docs + pricing | referencia de docs de pagos (aunque no operemos UY directo) | T1: `stripe.com/docs` |

## 10. App stores y distribución (7)

| # | Fuente | Qué observa | Verificación |
|---|---|---|---|
| 89 | Apple App Store Review Guidelines | las reglas de la tienda (qué se permite, rejection reasons) | T1: `developer.apple.com/app-store/review/guidelines` |
| 90 | Google Play Developer Policy | las reglas de Play + política de datos | T1: `play.google.com/about/developer-content-policy` |
| 91 | Product Hunt — launch playbook | cómo se lanza un producto (upvotes, hunter, timing) | T1: `producthunt.com` + `producthunt.com/launch` |
| 92 | Steam — distribution + refunds | modelo de venta de juegos + política de refunds (2h/14d) | T1: `store.steampowered.com` + `partner.steamgames.com` |
| 93 | itch.io — indie game marketplace | modelo "pay what you want" + asset packs | T1: `itch.io` + `itch.io/docs/creators` |
| 94 | Chrome Web Store — extension policies | reglas de extensiones (monetización, permisos) | T1: `developer.chrome.com/docs/webstore` |
| 95 | APKPure / Aptoide — stores alternativos | distribución Android fuera de Play (relevante LatAm) | T1: `apkpure.com` + `aptoide.com` |

## 11. Diseño, UX y conversión (8)

| # | Fuente | Qué observa | Verificación |
|---|---|---|---|
| 96 | Nielsen Norman Group — research | la investigación UX basada en evidencia (abstracts públicos) | T2: `nngroup.com/articles` |
| 97 | Laws of UX (Jon Yablonski) | las leyes de diseño abiertas (Hick, Fitts, Miller…) | T1: `lawsofux.com` |
| 98 | Refactoring UI — design system práctico | cómo estructurar un design system sin diseñador | T1: `refactoringui.com` |
| 99 | Mobbin — real app patterns | patrones de UI reales de apps (screenshots + flows) | T1: `mobbin.com` |
| 100 | Pageflows — SaaS onboarding teardowns | cómo las SaaS estructuran onboarding (videos) | T1: `pageflows.com` |
| 101 | SaaSFrame / Landingfolio — landing teardowns | patrones de landing pages que convierten | T1: `saasframe.io` + `landingfolio.com` |
| 102 | Baymard Institute — checkout UX | la referencia de investigación de checkout (parcialmente paywalled) | T2: `baymard.com/blog` (free articles) |
| 103 | CXL / ConversionXL — experiment methodology | cómo se estructuran A/B tests y experimentos | T2: `cxl.com` |

## 12. Confianza, legal y compliance benchmarks (6)

| # | Fuente | Qué observa | Verificación |
|---|---|---|---|
| 104 | DMCA (EE.UU.) + EU DSA — notice&action | los dos regímenes legales de retirada de contenido (referencia para nuestro IP Trust) | T1: `copyright.gov` + `digital-strategy.ec.europa.eu` |
| 105 | GDPR + EDPB guidelines — consent | el estándar de consentimiento válido (para nuestro user_consents) | T1: `gdpr-info.eu` + `edpb.europa.eu` |
| 106 | SOC 2 / ISO 27001 — frameworks de auditoría | qué exige un audit de seguridad real | T1: `aicpa.org` + `iso.org` |
| 107 | Uruguay Ley 18.331 — protección de datos | la ley local de datos personales (crítico para compliance UY) | T1: `im.gub.uy` / `agesic.gub.uy` |
| 108 | OWASP Top 10 + ASVS | el estándar de seguridad de aplicaciones web | T1: `owasp.org` |
| 109 | Creative Commons — licencias abiertas | los estándares de licencia de contenido (para nuestro IP/data marketplace) | T1: `creativecommons.org` |

---

## Cómo se usa este catálogo

1. **Registro**: cada fuente se registra en `.harness/external-sources.json` con `{id, url, tier, niche, qué_observa, cadencia_reverify, last_verified}`.
2. **Ingesta periódica**: un job del swarm (o script `scripts/research/external-signals.ts`) recorre las fuentes T1 en su cadencia, fetchea, extrae señales estructuradas y las pasa por el fact-checker antes de escribir `env_beliefs`.
3. **Detección de eventos**: cuando un competidor lanza algo (detectable vía GDELT/news del research service), se dispara re-scrape de sus páginas clave (pricing, docs, legal).
4. **Cada belief declara su cadena**: `source_urls[]` + `fetched_at` + `tier_min` + `falsifier` — si mañana nos preguntan "¿de dónde sacaste esto?", la respuesta es una URL fechada, no una opinión.
5. **Iteración del catálogo**: este doc es vivo — fuentes nuevas entran por PR con su tier justificado; fuentes que mueren o cambian de política se marcan `deprecated` con fecha.

## Relación con el sistema

- **Mind Model** (`docs/MIND_MODEL.md`): este catálogo es la fuente de señales externas que alimenta `env_beliefs`.
- **Research service** (`docs/RESEARCH_API.md`): motor de fetch/corroboración (19 proveedores).
- **FactCheck API** (`docs/FACTCHECK_API.md`): verificación de claims numéricos/nombres contra fuentes oficiales.
- **IP Trust Layer** (`docs/IP_TRUST_LAYER.md`): las políticas legales de marketplaces (Temu, ML, Amazon…) son la referencia para nuestro propio notice&takedown.
- **Prediction engine** (`rust-prediction-sidecar`): los beliefs externos alimentan el mismo loop de calibración que las métricas internas.
