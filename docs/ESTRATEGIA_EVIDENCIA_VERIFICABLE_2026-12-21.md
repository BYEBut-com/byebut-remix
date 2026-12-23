# ESTRATEGIA — Evidencia verificable + Avatar economy (dos verticales, un spine)

> **Fecha**: 2026-12-21 · **Tipo**: estrategia/producto (no código todavía)
> **Origen**: investigación de Skaphia & Asociados (consultora ISO UY) + Escapica
> (plataforma dress-up de avatares) → teardown de competidores → decisión de
> convertir "activos y evidencias programáticamente verificables" en línea de
> producto.
> **Regla del usuario**: las verticales NO se mezclan. Control parental /
> bienestar digital es otro producto y no comparte narrativa, landings ni pricing
> con estos dos.

---

## 0. TL;DR

ByeBut ya tiene construido el ~60% del spine técnico que ni Vanta/Drata ni las
consultoras locales tienen: **spec determinista → hash canónico → registro
idempotente → cadena de evidencia → anclaje L1**. Eso se productiza en dos
verticales separadas:

| Vertical | Cliente | Qué compra | Competidor real |
|---|---|---|---|
| **A — Compliance Evidence** (B2B) | PyMEs industriales, laboratorios, consultoras | Auditoría continua ISO con expediente verificable | Consultoras (Skaphia etc.) que cobran por evento; Vanta/Drata que no entienden de 9001/17025/FSSC |
| **B — Avatar Economy** (B2C) | Jóvenes adultos | Avatares + vestuario coleccionable con certificado de autenticidad | IMVU (retrocedió de NFT→LE), Zepeto/Everskies/Escapica (ownership custodial) |

**Pricing corregido (decisión del usuario 2026-12-21)**: NO competir por precio
de entrada. El ancla es **una auditoría consultora** (miles de USD por evento),
no Vanta. ByeBut cobra suscripción premium: el cliente paga menos que UNA
auditoría manual y recibe auditoría continua todo el año.

---

## 1. Panorama competitivo (relevado 2026-12-21)

### 1.1 Compliance / auditoría con evidencia

| Jugador | Precio real | Frameworks | Debilidad exploitable |
|---|---|---|---|
| **Vanta** | mediana ~USD 21k/año (rango 7.5k–58k, Vendr); año 1 real $31–61k con auditor+pentest+implementación | SOC2, ISO 27001, HIPAA, GDPR — solo software/seguridad | 151+ quejas G2 por precio; UI confusa; renovaciones +40–100%; cero ISO 9001/14001/22000/17025 |
| **Drata** | mediana ~USD 25k/año | Similar + CMMC | Mismas quejas de precio; integrations limitadas |
| **Secureframe / Sprinto** | quote-based, mismo rango | SOC2/ISO 27001 | Idem |
| **Tidua** (Asia) | onboarding | ISO 9001/14001/27001/45001/ESG/GMP + "verifiable credentials on-chain" | En onboarding, foco Asia, sin 17025/FSSC, sin LatAm |
| **V-PROOF** | — | Firma criptográfica de documentos ISO (V-Seal + QR) | Solo control documental, no auditoría continua |
| **Proofnox** (Brasil) | — | 10 frameworks incl. ISO 9001; evidence + trail inmutable + approval gate | Trail propietario sin anclaje público verificable |
| **Vigilimate** | — | Training + credenciales con link de verificación | Solo capacitación, no gestión |
| **UNIT / LSQA** (UY) | certificación | Todos los ISO vía cuerpos acreditados (LSQA = LATU + Quality Austria, IQNET) | **No compiten: son el destino.** Certifican, no preparan |
| **Skaphia & Asociados y consultoras UY** | por evento (implementación/auditoría/capacitación in-company) | ISO 9001/14001/22000/FSSC/17025/31000 | Modelo horas-hombre: no escala, evidencia no continua, cada auditoría es proyecto nuevo |

**Hueco confirmado**: sistemas de gestión "de piso de planta" (calidad,
ambiental, inocuidad alimentaria, laboratorio 17025, seguridad 45001) para
pymes industriales y laboratorios de Uruguay/LatAm, con evidencia hasheada
públicamente verificable. Nadie cubre la combinación.

### 1.2 Avatares coleccionables

| Jugador | Modelo | Debilidad |
|---|---|---|
| **IMVU** | Tuvo NFTs de ropa/accesorios con royalties. **El 30/01/2026 eliminó la blockchain** de sus NFTs → rebautizados "Limited Edition" in-platform | Lección de mercado: el crypto-speculation falló; lo que queda es escasez + ownership in-platform + royalties |
| **Zepeto / Everskies / MovieStarPlanet / Escapica** | Dress-up social, foros, OOTD, colecciones de temporada | Ownership 100% custodial; si la plataforma cae, perdiste todo; cero provenance; el activo no es del usuario |

**Hueco confirmado**: dress-up social probado a escala (millones DAU) y nadie
ofrece assets que el usuario realmente posee con prueba verificable.

---

## 2. Lo que ya existe en el repo (verificado 2026-12-21)

### Spine compartido

| Pieza | Estado | Dónde |
|---|---|---|
| Hash chain de evidencia + canonicalJson (fix JSONB) | ✅ live, E2E verificado | `server/services/ipTrust.ts`, `supabase/migrations/20261221010000_ip_trust.sql` |
| Evidence packs exportables O(n) sin LLM | ✅ | `ipTrust.ts` + `ipTrustTriage.ts` (3 lentes swarm) |
| Motor de checks/auditoría continua | ✅ | `server/services/square/` (engine, checks, alerts+cooldown) |
| Scoring de madurez por dominios | ✅ | `server/services/compass/` (scoring, engine, scheduler) |
| Anclaje L1 best-effort | ✅ | `chainAnchor` (kind `ip_report_decision`) |
| Trust score público verificable | ✅ | `GET /api/v1/ip-trust/score/:actorHash` |
| Competitor monitoring propio | ✅ spec→live parcial | `env_beliefs` + `external_signal_snapshots` (`/api/v1/env-signals`) — Vanta/Drata/Tidua/Skaphia entran como fuentes T1/T2 |

### Vertical B — Avatar

| Pieza | Estado | Dónde |
|---|---|---|
| Avatar 3D procedural determinista (ForgeSpec por seed) | ✅ | `landing-next/src/components/avatar3d/avatarForge.ts`, `avatarRig.ts` (rig_version → hash) |
| Avatar con cerebro (chat, mood, memoria, persona, emotes) | ✅ | `avatarChat.ts`, `avatarMood.ts`, `avatarMemory.ts`, `avatarPersona.ts`, `avatarEmotes.ts`, `avatarLocalBrain.ts`, `avatarAutonomy.ts` |
| Mint registry ERC-721-style + tabla `avatar_mints` | ✅ registro / ⏳ firma on-chain | `docs/AVATAR_MINT_CONTRACT_2026-11-24.md`, `server/routes/avatars.ts` |
| Marketplace NFT UI | ✅ | `/dashboard/nft`, `/dashboard/marketplace/nft`, `NFTCard.tsx` |
| **Capa de vestuario (prendas minteables)** | ❌ gap | ForgeSpec hoy = `{seed, rig, palette, voiceDesign}` — sin wardrobe |
| **Render de imagen para metadata.image** | ❌ gap | Hoy es URI lógica; rust-media-sidecar es el encaje natural |
| **Firma on-chain real + marketplace secondary** | ❌ gap | Documentado en el contrato de mint |

### Vertical A — Compliance

| Pieza | Estado | Dónde |
|---|---|---|
| Checks de sistema propio | ✅ | `server/services/square/checks.ts` |
| **Mapeo cláusula ISO → checks** (9001/14001/45001/22000/17025) | ❌ gap | Falta capa `norms/` — es contenido + checks nuevos |
| **Evidence pack por norma** (expediente de auditoría) | ❌ gap | Generalizar `buildEvidencePack` de "reporte IP" a "expediente ISO" |
| **Readiness score público por org** | ❌ gap | Patrón ya probado: `/api/v1/ip-trust/score/:actorHash` |
| **Export para certificador** (JSON+HTML+PDF índice de cláusulas) | ❌ gap | UNIT/LSQA deben poder leerlo como evidencia de preparación |
| **Catálogo de capacitación por norma** | ❌ gap | Battery RAG canónica = LMS interno; falta contenido por norma |

---

## 3. Arquitectura de producto: dos verticales, un spine

> **Regla de plataforma (usuario 2026-12-21)**: lo de §3.1 y §3.2 NO es solo de
> estas dos verticales — aplica a TODAS las verticales B2B de ByeBut:
> `org.country` canónico declarado + moneda/localización por país + landing
> SIN tabla de precios fija (ancla "desde" + quiz de scope → cotización).
> Excepción: verticales B2C de ticket chico/estándar (family, avatar
> collectibles) sí pueden mostrar precio público.

```
spec determinista → spec_hash (SHA-256 canónico) → mint/registro →
cadena de evidencia → anclaje L1 → dashboard/score público
```

- **Vertical A**: el "spec" es el estado de cumplimiento de la org; el "mint"
  es el evidence pack por auditoría; el score público es la credencial.
- **Vertical B**: el "spec" es el ForgeSpec (+ wardrobe items); el "mint" es el
  activo coleccionable; el score público es la página de autenticidad.
- **Regla de separación**: landings, pricing, copy y embudo separados.
  El usuario de "certificar mi laboratorio" nunca ve un avatar; el usuario de
  dress-up nunca ve un ISO. Mismo código, distinta narrativa.

---

### 3.1 País como dimensión de primera clase — REGLA DE PLATAFORMA (decisión del usuario 2026-12-21, aplica a todas las verticales B2B)

La implementación DEBE identificar el país — pero el país correcto es el de la
**organización auditada**, no el del visitante:

- `org.country` = campo canónico declarado por el usuario en onboarding/org
  profile (infra existente: `useOrganization`, `register/route.ts`,
  `types/index.ts`). Geo-IP (`cf-ipcountry`/`x-vercel-ip-country`) solo como
  sugerencia de default — VPNs y multi-sede lo rompen; nunca como verdad.
- Moneda sigue al país: UY → UYU + Mercado Pago (patrón dual
  `monthlyUSD`/`monthlyUYU` ya existe en `packages/pricing/src/constants.ts`);
  otros países → USD + pasarela por mercado (decisión posterior).
- La capa `norms/` tiene DOS niveles:
  1. **Universal**: cláusula ISO → checks (9001/14001/45001/22000/17025).
  2. **Local**: cláusula → norma nacional adoptada + organismo certificador
     del país. Referencias: UY UNIT-ISO (UNIT/LSQA), AR IRAM-ISO, BR ABNT
     NBR ISO (INMETRO), CO NTC-ISO (ICONTEC). El evidence pack se genera
     según `org.country`.
- Auditorías multi-país = org con N countries → evidence pack por país.

### 3.2 Precio en landing — NO precio fijo en B2B — REGLA DE PLATAFORMA (decisión del usuario, aplica a todas las verticales B2B)

El scope de una auditoría varía (normas × sedes × headcount × rubro × país) y
cada país tiene impuestos/pasarela distintos. Publicar precio único sería
mentira para la mayoría de visitantes. Vanta/Drata tampoco publican — "cotizar"
es señal enterprise, no debilidad.

**Lo que SÍ va en el landing**:

```
"Desde USD 300/mes"  ← ancla visible y honesta
+ Quiz de scope (norma(s) + rubro + sedes + empleados)
  → rango estimado instantáneo + CTA al readiness scan gratis
```

El quiz hace triple función: educa sobre qué mueve el precio, califica el lead,
y el scan es la demo gratis del GTM (§5). Vertical B (avatares) SÍ muestra
precio público — consumer, ticket chico, estándar de mercado.

---

## 4. Pricing — valor, no remate (corrección del usuario)

**Ancla correcta**: una auditoría consultora interna cuesta miles de USD por
evento. Skaphia y equivalentes cobran por implementación/auditoría/capacitación.
ByeBut vende **auditoría continua** — 12 meses de cobertura por menos que UNA
auditoría manual.

**Propuesta inicial (precios de lista de propuesta — NO publicados como tabla
fija en landing; se muestra "desde USD 300/mes" + quiz de scope según §3.2;
SSOT futuro: `packages/pricing/src/constants.ts`)**:

| Tier Vertical A | Precio propuesto | Incluye |
|---|---|---|
| Pyme (1 norma, 1 sede) | USD 300–400/mes | 1 norma ISO, checks continuos, evidence pack mensual, score público |
| Industria (multi-norma) | USD 600–900/mes | 2–3 normas (ej. 9001+14001+22000), auditorías internas trimestrales asistidas, export certificador |
| Laboratorio (17025) | USD 800–1.200/mes | 17025 + calibración/equipos + trazabilidad; nicho sin competencia online |
| Enterprise / multi-sede | a convenir ≥ USD 2.500/mes | SSO, API, multi-org, on-prem evidence |

Comparación honesta para el pitch:

```
Consultora local:   1 auditoría interna ≈ USD 1.500–4.000  (1 vez, manual)
Vanta/Drata:        USD 21.000–25.000/año                  (solo software/seguridad)
ByeBut:             USD 300–1.200/mes                      (auditoría continua,
                                                            5 normas de piso de
                                                            planta, evidencia
                                                            verificable por terceros)
```

Vertical B (Avatar Economy) — pricing por diseño aún abierto; hipótesis:
coleccionables con certificado (terminología IMVU-style "Limited Edition
verificable"), NO "NFT" en marketing. Drops de temporada + royalty al creador.

---

## 5. GTM — ir a buscar a los desconformes (no esperar demanda)

**Tesis**: los ~151 que se quejaron por precio en G2/PeerSpot/Capterra son el
mercado educado. No hay "lista de clientes Vanta insatisfechos" comprable,
pero las señales públicas la reconstruyen:

| Señal pública | Qué revela | Canal de contacto |
|---|---|---|
| Reseñas G2/PeerSpot/Capterra con queja de precio | Reviewer + cargo + a veces empresa | Datos públicos → outreach B2B |
| Reddit (r/sysadmin, r/devops, r/compliance) "Vanta expensive/alternative" | Stack + dolor autodeclarado | Participación genuina + datos |
| Job postings "experience with Vanta" | Clientes confirmados | LinkedIn/Sales Nav |
| Trust centers / security pages que mencionan Vanta | Stack de compliance | Crawling |

**Secuencia de conversión**:

1. **Imán gratis**: "ISO Readiness Scan" gratuito (Square/Compass ya existen)
   → produce score + evidence pack hasheado. Es demo, marketing y lead magnet
   a la vez.
2. **Contenido de comparación**: páginas "ByeBut vs Vanta", "alternativa a
   Vanta para pymes/LATAM", "ISO 9001 software Uruguay" — captura demanda que
   ya existe.
3. **Outbound personalizado** (cuando haya lista propia): referencia a SU
   queja pública + scan gratis como CTA. 3 toques, nada de newsletter.
4. **Canal consultoras**: Skaphia y equivalentes pueden ser *canal*, no
   competencia — les das la herramienta, ellos mantienen al cliente.

**Legal**: outreach B2B con interés legítimo es defendible (Ley 18.331 UY
protege datos personales, no el contacto comercial profesional). Prohibido:
spam masivo, listas robadas, scraping que viole ToS.

---

## 6. Capa de PI — qué proteger y cómo (tres capas, no mezclar)

| Capa | Protección | Estado | Acción |
|---|---|---|---|
| **Creaciones de usuarios** (avatares, prendas, evidence packs) | Copyright automático (Berna) + mint/hash-chain = prueba de existencia + ToS = transferencia de derechos | Spine ✅ / ToS ❌ | Redactar cláusula ToS de mints (abogado, días) |
| **Plataforma ByeBut** (código, engines, specs) | Copyright automático + **trade secret** (core cerrado, no se vende ni se comparte) | En curso | Mantener repo privado; evaluar defensive publication de docs no-core |
| **Marca "ByeBut"** | Registro DNPI | ❌ | Trámite semanas-meses, costo bajo |
| **Invenciones técnicas** (L1, evidence protocol, mint determinista) | Patente: Ley 17.164 UY excluye "programas en aislamiento" pero admite computer-implemented inventions con efecto técnico | No priorizar | Decisión a 6–12 meses SOLO si el negocio escala — patentes son públicas y caras; core cerrado es incompatible con patentar todo |

**Verdad incómoda honesta**: las ideas no se monopolizan, solo la expresión y
la invención técnica específica. La defensa real es que el sistema funciona,
tiene datos y el swarm ya está adelante.

---

## 7. Plan por fases

- **Fase 1 — Vertical A, un rubro**: ISO/IEC **17025 para laboratorios** (nicho
  específico, sin competencia online, LATU/UNIT certifican). Generalizar
  `ipTrust` → `evidence/` service; capa `norms/` con mapeo cláusula→checks;
  evidence pack exportable; readiness score público.
- **Fase 2 — Vertical B**: wardrobe como specs hijos minteables (extensión de
  `avatarForge.ts`), render vía rust-media-sidecar → `metadata.image` real,
  firma on-chain, primer drop "Limited Edition verificable". Marketing:
  "coleccionable con certificado", nunca "NFT".
- **Fase 3 — Escala**: Vertical A suma 9001/14001/22000/45001; consultoras como
  canal; `env_beliefs` monitoreando competidores cada 90 días.

## 8. Riesgos

- **Certificador como gatekeeper**: UNIT/LSQA deben aceptar el evidence pack.
  Mitigación: el pack prepara, no certifica — vendible sin aprobación.
- **IMVU retiró blockchain**: si el mercado castiga lo cripto, la propuesta de
  valor debe funcionar diciendo "verificable" sin decir "blockchain" (el
  hash-chain ya funciona sin L1; el anclaje es bonus).
- **Mercado UY chico**: Vertical A debe nacer LatAm-ready (mismas normas);
  Vertical B es global por naturaleza.
- **Sobreprecio percibido**: el pitch debe mostrar el costo de UNA auditoría
  consultora vs 12 meses de cobertura continua — el ahorro es el argumento,
  no la baratura.

---

## 9. Pendientes que este doc genera

Ver `docs/PENDIENTES.md` — entradas agregadas:
- 🧭 pricing tiers Vertical A (propuesta → decisión)
- 👤 cláusula ToS de mints/creaciones (abogado)
- 👤 registro marca "ByeBut" en DNPI
- 🔧 spec `norms/` ISO 17025 → checks (Fase 1)
- 🔧 wardrobe layer para avatarForge (Fase 2)
