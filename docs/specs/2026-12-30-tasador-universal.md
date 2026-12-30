# Spec — Tasador Universal ByeBut (motor multi-dominio de valuación)

> **Creado**: 2026-12-30 · **Estado**: diseño aprobado en conversación, pendiente de implementación
> **Pedido del usuario**: "un tasador que pueda tasar diferentes tipos de plataforma, un juego igual, todo por tecnología, la cantidad de descargas o lo que haya que medir... en base a métricas se realiza una evaluación del costo de reemplazo y del valor del código o de la empresa" + "inmuebles, terrenos, automóviles, dispositivos" + "scrapear, analizar, informarnos de todo lo que podamos absorber y ajustar, calibrar, gracias a las fuentes de datos" + "configuración global, por país o por continente" + "análisis comparativo de productos publicados... pero calibrarlo más con el producto que haya sido vendido o los últimos vendidos — eso verifica".
> **Relacionado**: `docs/research/FLIPPA_VALUATION_BENCHMARK_2026-12-29.md`, `server/services/businessValuation.ts`, `.agents/data/tasacion/flippa-comps-2026-12-29.json`, spec `2026-12-29-flujo-unificado-3d-verificacion-tasacion.md`

---

## 1. Visión

Un solo motor de tasación que valúa **cualquier activo tasable** — software, juegos, apps, negocios digitales, inmuebles, terrenos, vehículos, dispositivos, negocios de servicios, propiedad intelectual, activos financieros — combinando:

1. **Pisos de valor siempre presentes**: costo de reemplazo (rehacer/comprar equivalente nuevo) y capacidad de ingreso.
2. **Comps en dos direcciones**: comparables **publicados** (askings actuales: ML, Flippa, Steam, stores) Y comparables **vendidos/cerrados** (closing prices reales) — eltas asking→closing calibran el sesgo.
3. **Contexto de mercado medido**: competencia, tamaño de nicho, tendencias/auge — todo con fuente, freshness y evidencia declarada.
4. **Oráculo-first**: consulta al predictor (:8087) antes de decidir; si falta data, dispara investigación multi-fuente (web_research / market_research) y **destila el resultado a series** para que el sistema aprenda.
5. **Calibración real**: cada tasación se registra como prediction en el business_oracle; cuando hay un cierre/venta real, se reporta outcome → el calibration ledger de Rust aprende solo.

**Regla de honestidad (heredada de businessValuation.ts)**: nunca inventar. Si la evidencia es flaca, se declara (`evidence: "low"`, `asking_not_closing`, `pre_revenue`). Un número con confianza 40% honesta vale más que uno con 95% falso.

---

## 2. Las 6 dimensiones universales de valor

Todo activo tasable en el mundo se valúa con la misma anatomía; lo que cambia por familia es el **vector de métricas**:

| # | Dimensión | Qué mide | Ejemplos de señal |
|---|---|---|---|
| D1 | **Costo de reemplazo** | Piso técnico/económico: cuánto cuesta rehacer o comprar equivalente nuevo | LOC + complejidad, infra, tiempo de construcción, precio de equipo nuevo equivalente |
| D2 | **Capacidad de ingreso** | Flujo de caja que genera, qué tan recurrente y predecible | ARR/MRR, SDE, alquileres, regalías, descargas×monetización, tráfico×RPM |
| D3 | **Comps de mercado** | A cuánto se venden/cotizan equivalentes | Asking prices (listings vivos) + closing prices (ventas cerradas) por sub-tipo |
| D4 | **Contexto de mercado** | Entorno: competencia, tamaño de nicho, tendencia | Nº de competidores, saturación, TAM, momentum de búsqueda/noticias, ciclo de vida del nicho |
| D5 | **Riesgo y liquidez** | Qué tan rápido se vende y qué puede salir mal | Tiempo de venta promedio, concentración de ingresos, key-person, single-channel, carga legal/gravámenes |
| D6 | **Carga legal y fiscal** | Impedimentos, jurisdicción, compliance | Hipotecas, embargos, deudas, estructura fiscal, regulación del sector |

**Fórmula conceptual** (no literal — cada familia la especializa):

```
valor = max(piso_reemplazo, ingreso_capitalizado, comps_ajustados)
              − descuentos_por_riesgo
              − ajuste_asking_a_closing
              ± prima_de_tendencia
```

---

## 3. Taxonomía de familias tasables

### 3.1 Familia `software` (el core — lista extensa)

| Sub-tipo | Métricas clave | Modelo base |
|---|---|---|
| `saas` | ARR/MRR, churn, margen, NRR, antigüedad | Múltiplos profit/revenue (comps Flippa) ✅ existe |
| `ios_app` / `android_app` | Descargas, MAU, retención D1/D7, ARPDAU/IAP, rating, store rank | Múltiplos + regla descargas×valor |
| `game_mobile` | Descargas, retención, ARPDAU, IAP revenue, ads revenue, país del tráfico | Revenue multiple + K-factor orgánico |
| `game_pc` | Steam players concurrentes, reviews, wishlist, horas jugadas, precio | Players×valor + comps Steam/Flippa |
| `game_console` | Unidades, attach rate, suscripciones | Comps publishers/acuerdos |
| `ecommerce` / `dtc_brand` | Revenue, margen, tráfico, conversión, inventario, marca | Múltiplos Flippa ✅ existe |
| `marketplace` | GMV, take-rate, oferta/demanda, retención | Revenue multiple sobre take-rate |
| `api_devtool` | Usage, developers activos, pricing tier, GitHub stars | Múltiplos + piso de reemplazo de código |
| `ai_tool` / `bot` | Users, tokens consumidos, retención, costo de inferencia | Revenue multiple ajustado por COGS de IA |
| `theme_template_plugin` | Ventas históricas, reviews, updates | Revenue multiple nicho marketplace |
| `content_creator` | YouTube/podcast/newsletter: vistas, RPM, audiencia, sponsorships | Audience×RPM×multiple |
| `course_membership` | Estudiantes, churn, ticket, comunidad | Revenue multiple |
| `kdp_content` | Royalties KDP, catálogo, reviews | Revenue multiple ✅ existe (n=1, evidence low) |
| `domain_website` | Tráfico orgánico, keywords, monetización, edad del dominio | Tráfico×RPM o multiple de ingresos |
| `social_account` | Seguidores, engagement rate, nicho, historial | Follower×valor-nicho (muy volátil) |
| `database_dataset` | Volumen, frescura, unicidad, compradores potenciales | Costo de recolección + valor de mercado |
| `codebase` | LOC, complejidad, tests, deuda, qué tan reusable | **Piso de reemplazo puro** — es el tasable más honesto |
| `web3_project` | TVL, tokenomics, comunidad, contratos | Comps + análisis de token (alto riesgo) |
| `crypto_mining` | Hashrate, eficiencia, costos eléctricos, contratos | Valor de equipos + flujo operativo |
| `franchise_software` | Contratos, royalties, territorio | Múltiplos de franquicia |

### 3.2 Familia `inmueble`

`house_apartment` · `land_urban` · `land_rural` · `agricultural_field` · `country_estate` · `commercial_local` · `office` · `industrial_warehouse` · `vacational_property` · `building`

Métricas: m², ubicación/zona, antigüedad, estado, servicios, escrituración, alquileres actuales, costo de construcción/m² de referencia. Fuentes: datos.gub.ino/catastro UY, BCU/INE (ajuste por inflación y FX USD↔UYU), MercadoLibre listings, web_research para zonificaciones y comps de escribanía.

### 3.3 Familia `vehiculo`

`car` · `suv_pickup` · `motorcycle` · `truck` · `agricultural_machinery` · `commercial_vehicle` · `boat` · `aircraft`

Métricas: año, km, estado, modelo/versión, cilindrada, transmission, patentes al día, siniestros. **Fuente primaria: API MercadoLibre (MLU) ya conectada** (`ml_uy` oracle) para comps publicados + web_research para guías de precios por modelo/año.

### 3.4 Familia `dispositivo`

`smartphone` · `tablet` · `laptop_pc` · `console` · `tv_audio` · `camera` · `medical_device` · `iot_security` · `server_equipment`

Métricas: modelo, año, estado, accesorios, caja, garantía. Misma fuente ML + retail references vía web_research.

### 3.5 Familia `negocio_servicios` (el tasable más común del mundo real)

`restaurant_bar` · `gym` · `clinic` · `salon` · `agency` · `hotel` · `retail_store` · `workshop` · `school` · `farm_business`

Métricas: revenue, SDE, alquiler del local, equipamiento, antigüedad, clientela recurrente, contratos, licencias, personal clave. El tasable = local + equipamiento + goodwill + flujo. Comps: ventas de negocios publicados en ML/portales + research.

### 3.6 Familia `intangible_ip`

`trademark` · `patent` · `copyright` · `royalty_contract` · `license` · `franchise_right` · `domain_name_premium`

Métricas: jurisdicción, registro, ingresos que genera, defensibilidad, vida restante. Piso: costo de registro+defensa; techo: ingresos capitalizados.

### 3.7 Familia `activo_financiero`

`investment_portfolio` · `bank_deposits` · `stocks` · `crypto_wallet` · `nft_collection` · `receivables_contracts` · `precious_metals`

Métricas: composición, liquidez, volatilidad, custodio, jurisdicción. Acá el "tasador" es más un valuador de portafolio — piso = valor de mercado de mercado directo.

### 3.8 Familia `inventario_bien`

`retail_stock` · `wine_cellar` · `textile_inventory` · `furniture_office` · `industrial_equipment` · `art_collectible` · `instrument`

Métricas: cantidad, condición, costo de reposición, demanda, marca, rareza.

---

## 4. Fuentes de datos por dominio (lo que YA existe en el repo)

| Fuente | Qué aporta | Estado |
|---|---|---|
| **MercadoLibre API (MLU)** | Comps publicados VIVOS de vehículos, electrónica, inmuebles, negocios | ✅ oráculo `ml_uy` + `/api/v1/market-data` |
| **Flippa comps dataset** | 14 deals SaaS/app/ecommerce/KDP con asking multiples | ✅ `.agents/data/tasacion/` |
| **web_research (:8087)** | 19 providers: DuckDuckGo, GDELT, Google News, Reddit, Wikipedia... | ✅ scrape+destilación multi-fuente |
| **market_research_engine** | Investigación de mercado dedicada | ✅ en prediction_modules |
| **Oráculos `code_*`** | GitHub/npm/HN/StackExchange: pulso tech, trending de nichos dev | ✅ |
| **Oráculos `uy_*` + BCU/INE/datosuruguay** | Inflación, FX, indicadores UY — ajuste temporal y fiscal | ✅ |
| **Stooq / Binance / índices** | Contexto macro de sectores | ✅ |
| **Steam/Store rankings** | Comps de juegos (players, reviews, precio) | ⚠️ scrapeable, no oráculo aún |
| **Catastro/datos.gub.ino** | Inmuebles UY: valuación fiscal, m², zona | ⚠️ por conectar |
| **Cierres reales propios** | La única fuente de verdad asking→closing | ❌ a construir (deal outcomes) |

**Regla de absorción**: toda fuente nueva que entre al tasador se registra en market_data como serie temporal con `source`, `provenance`, `freshness` — nada entra sin poder auditarse después.

---

## 5. Comparativa published vs vendido (el corazón de la calibración)

El usuario lo definió así: *"comparar artículos publicados... pero calibrarlo más con el que haya sido vendido o los últimos vendidos — eso verifica"*. Traducción a diseño:

1. **Askings layer**: listings vivos (ML, Flippa, Steam, stores) → distribución de precios pedidos ahora.
2. **Closings layer**: ventas cerradas recientes → distribución de precios reales. Hoy es escasa — se construye con:
   - Flippa "sold" listings + testimonios de cierres (doc benchmark §2.3)
   - ML "vendido" markers cuando el API los exponga
   - **Our own deal outcomes**: cada tasación que devenga en venta real → `POST /api/v1/business/outcomes` → resolved pairs → calibration ledger de Rust
3. **Ask→Close delta**: estadística del descuento típico por familia/país (ej. ecommerce cierra ~15-25% bajo asking). El tasador aplica el delta como corrección honesta.
4. **Score de verificación**: cuántos comps de cada capa tiene la tasación → `evidence` y `confianza_pct`.

---

## 6. Configuración jerárquica (global → país → continente → nicho)

El usuario pidió "configuración extraordinaria". Diseño: **config packs versionados** que se resuelven en cascada:

```
defaults globales
  └─ override por continente (latam, na, eu, apac)
      └─ override por país (UY, US, BR, ...)
          └─ override por región/departamento
              └─ override por nicho (SaaS-devtools, juego-hypercasual, ...)
```

Cada nivel puede ajustar: bandas de múltiplos, deltas por señal, moneda/fiscalidad, fuentes prioritarias, estacionalidad. Se guarda en `.harness/tasador/config/*.json` (o tabla Supabase) con versionado — un tasador nunca corre con config implícita no versionada.

Ejemplo: `UY/ecommerce` puede tener delta fiscal DGI distinto a `US/ecommerce`; `latam/game_mobile` puede usar banda de IAP distinta a `na/game_mobile` por poder adquisitivo.

---

## 7. Contrato del endpoint (borrador)

```
POST /api/v1/tasador
{
  "asset_family": "software|inmueble|vehiculo|dispositivo|negocio_servicios|intangible_ip|activo_financiero|inventario_bien",
  "asset_subtype": "game_mobile|car|house_apartment|...",
  "country": "UY",
  "region": "Montevideo",
  "niche": "educacion",
  "metrics": { ...vector propio de la familia... },
  "mode": "quick|full",           // quick = pisos+comps; full = +research+oráculos
  "config_pack": "auto|uy|global"
}
```

Respuesta:

```json
{
  "tasacion_id": "...",
  "asset": {...},
  "value": {
    "piso_reemplazo_usd": 0,
    "mercado": { "low": 0, "mid": 0, "high": 0, "basis": "..." },
    "moneda": "USD"
  },
  "comps": { "askings": {"n": 14, "median": 0}, "closings": {"n": 3, "median": 0}, "ask_close_delta_pct": -18.2 },
  "señales": [ {"signal":"niche_momentum","value":"rising","source":"gdelt","freshness":"2h"} ],
  "evidence": "low|medium|high",
  "confianza_pct": 0,
  "disclaimer": "...",
  "verify": "/verify/tasacion/<id>"   // sello hash-chain como los demás artefactos
}
```

Cada tasación se ancla en hash-chain (patrón `chain.jsonl` / blockchain L1 existente) y se registra como **pending prediction** en `POST /api/v1/business/oracle/predictions` para que el calibration ledger aprenda de cierres reales.

---

## 8. Qué se elimina / simplifica

- El `calibrate.mjs` artesanal de TS con el reality-event placeholder (`commit abc123`) queda **deprecado**: la calibración real vive en el business_oracle de Rust (pending→outcome→resolved pairs→calibration report, ya implementado).
- `businessValuation.ts` no se tira: se convierte en el **perfil `saas/app/ecommerce/kdp`** del motor universal.
- La confianza ya no sale de sensores frágiles: sale de una fórmula simple y declarada = f(% inputs medidos, tamaño de muestra de comps, presencia de closings, freshness de señales).

---

## 9. Roadmap por fases

- **Fase 0 — Spec + esqueleto**: este doc, taxonomía, config packs base (global + UY), contrato del endpoint.
- **Fase 1 — Núcleo software**: unificar businessValuation + ground-truth piso → `POST /api/v1/tasador` para `software/*`. Comps Flippa + closings seed.
- **Fase 2 — Vehículos + dispositivos**: conectar `ml_uy` para comps vivos ML (asking) + research para closings.
- **Fase 3 — Juegos**: perfil `game_mobile`/`game_pc` (descargas/retención/players Steam) — la vertical que el usuario pidió explícitamente.
- **Fase 4 — Inmuebles UY**: catastro/datos.gub.ino + BCU/INE ajuste FX/inflación.
- **Fase 5 — Negocios de servicios + IP + inventario**.
- **Fase 6 — Loop de calibración real**: deal outcomes → business_oracle → reporte de accuracy por familia. Acá el tasador empieza a *aprender* de verdad.
- **Fase 7 — UI**: página pública de tasación (estilo Flippa: rango + señales + link de verificación) en landing-next.

Cada fase entrega algo usable — no es big-bang.

---

## 10. Riesgos y honestidad

- **Askings ≠ closings**: todo número basado solo en listings se etiqueta `asking_not_closing`. El delta ask→close se estima y se declara.
- **Muestras flacas**: n<5 por subtipo → `evidence: "low"` obligatorio.
- **Scraping**: web_research respeta providers configurados; fuentes de cierre (sold listings) pueden tener ToS restrictivos — priorizar APIs oficiales y datasets propios.
- **Pre-revenue**: sin income, no hay múltiplos — solo piso de reemplazo + comps de activos equivalentes.
- **Sobre-confianza**: la confianza es una función declarada y simple, no un score opaco. Si baja la evidencia, baja la confianza — sin sorpresas.
