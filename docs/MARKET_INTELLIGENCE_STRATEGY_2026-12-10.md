# Estrategia: Market Intelligence verificable (anti-Mordor) — 2026-12-10

> Objetivo del usuario: "analizar Mordor Intelligence y entrar en ese mercado — ya estamos adentro, seamos mejores y copiemos todo".
> Tesis: no competir por precio — competir por **verificabilidad criptográfica**. Mordor vende PDFs que hay que creer; nosotros vendemos informes donde cada afirmación es un BYEGlyph attestation.

## 1. Mordor Intelligence — teardown del modelo

| Atributo | Mordor | Implicancia |
|---|---|---|
| Fundada | 2014, Hyderabad | 12 años de reports + SEO + marca |
| Escala | 550+ analistas, 16K proyectos, 34.6K informes, 12.5K clientes / 90 países | costo fijo humano enorme |
| Producto | informes sindicados ~$4.750 c/u + custom | el dinero está en syndication (mismo reporte, N clientes) |
| Certificaciones | ISO 9001, ISO 27001 | credibilidad institucional, no técnica |
| Debilidad estructural | PDF estático, analista anónimo, datos no verificables, freshness opaca | **el cliente no puede chequear nada** |

El negocio de Mordor es vender **confianza por marca**. Nosotros podemos vender **confianza por prueba** — y esa es una categoría nueva, no una copia.

## 2. Stack ByeBut equivalente (todo ya existe)

| Función Mordor | Pieza ByeBut | Estado |
|---|---|---|
| Analistas | swarm :8084 (68 agentes) + research sidecar :8087 + predictions | ✅ live |
| Investigación web | research service (`docs/RESEARCH_API.md`) + WebSearchAgent deep | ✅ |
| Control de calidad | DocsVerifier + `factcheck_universal` en `/execute` + canonical battery | ✅ |
| Escritura de reporte | WorkspaceWriterAgent / DocumentWriterAgent | ✅ |
| Provenance inmutable | evolution ledger hash_chain + `provenance` crate | ✅ |
| Credencial por claim | **BYEGlyph `attestation`** (firmado Ed25519, iat/exp, ph hash) | ✅ v0.1 |
| Resolución pública | `/g/[glyph]` — cualquier stat verificable por URL | ✅ live |
| Cobro | apiKeys credits + planes (Mercado Pago hoy → ByeBut Chain futuro) | ✅ |

**Conclusión**: el producto "informe de mercado verificable" es un re-ensamblaje de piezas existentes + una capa fina de attestation. No hay que construir el motor — hay que construir el empaquetado y la narrativa.

## 3. Diferenciación defendible

1. **Claim-level provenance**: cada estadística del informe lleva glyph con fuente, timestamp de observación y hash del dato crudo. Mordor dice "confía en nosotros"; nosotros decimos "verificá cada número vos mismo".
2. **Freshness verificable**: `iat/exp` del glyph = el dato tiene fecha de observación criptográfica. Un informe de Mordor de 2023 es indistinguible de uno de 2026; el nuestro declara su edad.
3. **Costo marginal ~0**: donde Mordor necesita 550 analistas, el swarm genera el draft en horas. El precio se puede poner en $990-1.490 sindicado (60-80% menos) con margen igual o mejor, o premium en enterprise por API + attestations.
4. **Efecto red de verificación**: cada claim compartido como `/g/...` es marketing encubierto — el verificador se convierte en usuario potencial.

## 4. Modelo de negocio propuesto

| Tier | Producto | Precio orientativo |
|---|---|---|
| Report syndication | informe completo PDF + glyphs por sección | $990-1.490 (vs $4.750 Mordor) |
| Verified API | claims attestation via `POST /verify` por claim | por query / suscripción |
| Custom research | swarm dedicado a la pregunta del cliente | $5-25K proyecto (vs custom Mordor $$$) |
| Vertical data | informes con datos propios (agro attestations, BEDS energy, ESG) | premium — moat de datos |
| White-label | otros publishers emiten bajo su marca con nuestra verificación | license |

Cobro inicial: créditos apiKeys existentes. Rail objetivo: ByeBut Chain (payment_auth glyphs) cuando madure.

## 5. Plan por fases

- **F1 — Piloto ✅ IMPLEMENTADO (2026-12-10)**: pipeline `research → claims → glyph-attest por claim → HTML/JSON` en `server/services/marketReportService.ts` + `server/routes/marketReports.ts` (`POST/GET /api/v1/market-reports[/:id[/html]]`, montado en index.ts). Verificado en vivo: reporte `cb015622b9980260521fc183` con 14 claims attestados, HTML con links `/g/` por claim, glyph verificado vía `POST /glyphs/verify` → `valid:true`. Smoke: `server/scripts/market-report-smoke.ts`. **v1 determinista** (sin LLM): cada claim es un `data_point` real de una fuente — la attestación prueba proveniencia, no veracidad. Filtros: líneas-resumen de conteo excluidas; cap 30 claims / 5 por fuente. Fix derivado: `attestation` ya no es single-use por default (era bug de diseño — la evidencia debe ser reusable).
- **F2 — Producto (en curso)**: página pública `/reports/[id]` (claims + links verify + resumen de evidencia) ✅ implementada; digest determinista como `summary` ✅; síntesis LLM opcional `synthesize:true` (fail-soft al digest) ✅ implementada — pendiente tiers de billing y 3-5 informes insignia para tracción.
- **F3 — Escala**: custom research API, white-label, integración con wallets/credenciales.

## 6. Kill criteria

- Si en 90 días no hay 10+ verificaciones externas de glyphs de reports → el mercado no valora la verificabilidad; pivotar a competir por precio puro (igual ganamos por costo).
- Si Mordor/competidor copia claim-level provenance → la defensa es la velocidad + el registro IP #29 + la cadena de custodia hash_chain que ellos no tienen.

## 7. Lo que NO hacer

- No vender "informes" como Mordor — vender **evidencia verificable**. El informe es el envoltorio; el producto es la certeza.
- No descontar hasta morir: el glyph-attestation justifica precio medio; el costo bajo es margen, no arma de precio.
