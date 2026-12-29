# ORACLE CATALOG — APIs gratis sin key para Outcome Oracles

> Investigación 2026-11-19. Criterio de selección: **ground truth temporal
> real** (el valor cambia con el tiempo → se puede predecir y resolver),
> gratis, sin API key ni registro, JSON/GeoJSON.
>
> Un oráculo = predict (ensemble) → pending → resolve (API) →
> `PredictionExecutionRecord` con `actual_*` medido. Patrón ya implementado
> en `rust-prediction-sidecar/src/api/outcome_oracles.rs` (Binance).

## Leyenda de prioridad

- **P0** — implementar ya (oráculo perfecto: numérico, frecuente, confiable)
- **P1** — buena segunda ola
- **P2** — interesante pero con caveats (cadencia baja, unofficial, cobertura dudosa)

---

## FINANCE (DomainType::Finance / Economics)

| API                             | Endpoint ejemplo                                                              | Key                           | Cadencia         | Oráculo propuesto                                                        | Pri |
| ------------------------------- | ----------------------------------------------------------------------------- | ----------------------------- | ---------------- | ------------------------------------------------------------------------ | --- |
| **Binance** ✅ ya corre         | `api.binance.com/api/v3/ticker/price?symbol=BTCUSDT`                          | No                            | segundos         | retorno 15min crypto (implementado)                                      | P0  |
| **Frankfurter v2**              | `api.frankfurter.dev/v2/rates?base=uyu&quotes=usd,eur,brl`                    | No, sin cuotas                | 1-2 veces/día    | retorno diario USD/UYU (provider `bcu` = oficial uruguayo), EUR/USD      | P0  |
| **Frankfurter BCU**             | `api.frankfurter.dev/v2/providers/bcu/rates`                                  | No                            | diaria           | idem, fuente primaria BCU                                                | P0  |
| **gold-api.com**                | `gold-api.com/api/prices/XAU` (o similar)                                     | No, sin rate limit en spot    | segundos-minutos | retorno intradía oro XAU/USD, plata XAG                                  | P0  |
| **xaus.com**                    | `xaus.com/api/v1/spot?currency=usd`                                           | No, 60 req/min                | ~60s cache       | XAU/USD + silver + gold/silver ratio + BTC en una llamada                | P0  |
| **chartgoldprice.com**          | `chartgoldprice.com/api/data?history=gold`                                    | No, CORS, atribución          | 2 veces/día      | oro/plata diario + 6.5k puntos históricos                                | P1  |
| **metalmetric.com**             | `metalmetric.com/api/gpt?action=spot_prices`                                  | No, 30 req/min                | 60s (COMEX/LBMA) | spot prices metales, melt value, GSR                                     | P1  |
| **alyawmgold.com**              | `alyawmgold.com/api/v1/spot/latest?country=UY`? — países soportados verificar | No                            | ~30s             | oro en moneda local (¿UYU?)                                              | P2  |
| **Stooq**                       | `stooq.com/q/l/?s=^spx,^ndq,eurusd&f=sd2t2ohlcv&h&e=csv`                      | No                            | diario (EOD)     | retorno diario índices S&P/Nasdaq/DAX, FX                                | P1  |
| **open.er-api.com**             | `open.er-api.com/v6/latest/USD`                                               | No (~1.5k req/día)            | diaria           | backup FX, ~160 monedas                                                  | P2  |
| **CoinGecko keyless**           | `api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd`         | No (~5 req/min IP compartida) | minutos          | backup crypto + global market stats                                      | P2  |
| **yfinance/Yahoo** (unofficial) | `query1.finance.yahoo.com/v8/finance/chart/AAPL`                              | No                            | 15-20min delay   | acciones/índices — OJO: scraping unofficial, ToS gris, rate-limit por IP | P2  |

**Nota Uruguay**: Frankfurter con `providers=bcu` da la cotización oficial del
Banco Central del Uruguay (USD, EUR, BRL, UI incluida según cobertura).
`datosuruguay.com/api/v1/exchange-rates` es la fuente JSON primaria BCU si
se quiere evitar el agregador.

## ENVIRONMENT / GEOGRAPHY / SCIENCE

| API                               | Endpoint ejemplo                                                                                    | Key                                   | Cadencia                    | Oráculo propuesto                                                                    | Pri |
| --------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------ | --- |
| **Open-Meteo**                    | `api.open-meteo.com/v1/forecast?latitude=-34.9&longitude=-56.16&daily=temperature_2m_max`           | No, 10k calls/día no-comercial        | hourly models               | temp máxima Montevideo mañana vs hoy — DomainType::Environment o Geography           | P0  |
| **Open-Meteo histórico**          | mismo host `/v1/archive`                                                                            | No                                    | —                           | backtest de oráculos climáticos                                                      | P1  |
| **USGS Earthquakes**              | `earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson`                                 | No                                    | ~1 min                      | # sismos M≥4.5 en últimas 24h, magnitud máx — DomainType::Geography                  | P0  |
| **USGS FDSN**                     | `earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&...`                                       | No                                    | continuo                    | queries por región/magnitud — más flexible que feeds fijos                           | P1  |
| **NASA NeoWs**                    | `api.nasa.gov/neo/rest/v1/feed?start_date=...&api_key=DEMO_KEY`                                     | DEMO_KEY (30/h) o key gratis (1000/h) | diaria                      | distancia mínima de acercamiento asteroide → DomainType::Astronomy                   | P0  |
| **JPL SBDB cad.api**              | `ssd-api.jpl.nasa.gov/cad.api?dist-max=10LD`                                                        | No (público)                          | continuo                    | close approaches NEOs — más rico que NeoWs                                           | P1  |
| **NASA DONKI**                    | `api.nasa.gov/DONKI/FLR?startDate=...&api_key=DEMO_KEY`                                             | DEMO_KEY                              | event-driven                | # solar flares por clase/día — DomainType::Astronomy                                 | P1  |
| **NOAA SWPC**                     | `services.swpc.noaa.gov/products/noaa-planetary-k-index.json`                                       | No                                    | 3h (Kp), ~1min (solar wind) | Kp index / solar wind speed — clima espacial                                         | P1  |
| **PocketWorld**                   | `pocketworld.org/api/quakes`, `/api/volcanoes`, `/api/storms`, `/api/wildfires`, `/api/air-quality` | No, CORS abierto                      | 2-15min según fuente        | agregador: una sola base para varios oráculos de desastres — DomainType::Environment | P1  |
| **worldnaturaldisasters**         | `worldnaturaldisasters.com/api/v1/events?type=earthquake&lite=1`                                    | No, 120 req/min                       | 2-15min                     | eventos globales por tipo/severidad/país                                             | P2  |
| **ISS position**                  | `api.wheretheiss.at/v1/satellites/25544`                                                            | No                                    | ~segundos                   | posición ISS — liviano, más demo que oráculo                                         | P2  |
| **UK Carbon Intensity**           | `api.carbonintensity.org.uk/intensity`                                                              | No                                    | 30min                       | intensidad carbono UK — solo UK, DomainType::EnergySystems pero geo-limitado         | P2  |
| **wheretheiss / spaceflightnews** | varios                                                                                              | No                                    | variado                     | noticias espacio — no numérico                                                       | P2  |

## SPORTS

| API              | Endpoint ejemplo                                                   | Key                          | Cobertura                                                    | Oráculo propuesto                                                                                         | Pri |
| ---------------- | ------------------------------------------------------------------ | ---------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- | --- |
| **ESPN hidden**  | `site.api.espn.com/apis/site/v2/sports/soccer/{league}/scoreboard` | No, CORS `*`                 | NFL/NBA/MLB/NHL + soccer EPL/LaLiga/Bundesliga/SerieA/Ligue1 | resultado próximo partido — DomainType::Sports. **Caveat**: no cubre Primera División Uruguay ni CONMEBOL | P2  |
| **TheSportsDB**  | `thesportsdb.com/api/v1/json/123/...`                              | key pública `123` en path    | multi-deporte                                                | similar ESPN con key "pública"                                                                            | P2  |
| **OpenLigaDB**   | `api.openligadb.de/getmatchdata/bl1/2026`                          | No                           | Bundesliga + ligas community                                 | resultados Bundesliga — gratis pero solo fútbol alemán                                                    | P2  |
| **openfootball** | GitHub JSON files                                                  | No (dominio público)         | 8 ligas top-5 europeas 2026-27                               | datasets estáticos de fixtures/resultados                                                                 | P2  |
| **Sportscore**   | —                                                                  | No, ~10k req/día, atribución | multi                                                        | alternativa ESPN                                                                                          | P2  |

**Caveat honesto**: ninguna API gratis sin key cubre el fútbol uruguayo
(Primera División / selección). Si el dominio Sports importa para UY,
habría que evaluar APIs con key (API-Football free tier 100 req/día,
Sportmonks) o aceptar solo ligas europeas.

## NO son oráculos (contenido estático o requiere key)

| API                          | Por qué no                             | Uso alternativo                                         |
| ---------------------------- | -------------------------------------- | ------------------------------------------------------- |
| Unsplash                     | Requiere key gratuita; fotos estáticas | Referencias visuales para media studio (images)         |
| Pexels                       | Requiere key gratuita                  | **Mejor que Unsplash para video** — fotos+videos gratis |
| PokeAPI                      | Datos estáticos (stats pokemon)        | Dataset de prueba / contenido Entertainment             |
| Rick and Morty               | Personajes/episodios cuasi-estáticos   | Contenido Entertainment / tests                         |
| Chuck Norris                 | Chistes                                | Nada útil                                               |
| Quotes API                   | Citas estáticas                        | Nada                                                    |
| RandomUser                   | Perfiles falsos                        | Tests/demos                                             |
| MealDB / CocktailDB          | Recetas estáticas                      | Contenido food para Studio                              |
| MovieDB                      | Requiere key; ratings cuasi-estáticos  | Contenido Entertainment                                 |
| FakeStore / Platzi FakeStore | E-commerce ficticio                    | Demos de Studio (CRUD de prueba)                        |
| NASA APOD                    | 1 foto/día, no numérico                | Contenido diario opcional                               |

## Fuentes pagas evaluadas (no implementadas)

| API           | Qué daría                                                                       | Costo                          | Veredicto 2026-12-27                                                          |
| ------------- | ------------------------------------------------------------------------------- | ------------------------------ | ----------------------------------------------------------------------------- |
| **fastFOREX** | FX realtime bid/ask (2.300 pares), OHLC 55y, metals breadth (PTA/palladium/cobre), WebSocket streaming, 500+ crypto | $18–83 USD/mes (1M calls incluidas, Paddle MoR) | **P2 — no contratar hoy.** Análisis completo: `docs/research/FASTFOREX_BENCHMARK_2026-12-27.md`. Reevaluar si un producto necesita quotes intradía, OHLC como features del ensemble, o amplitud de metales y `indices_stooq` sigue caído. |

## Enfoque GLOBAL (corregido 2026-11-19)

El predictor es global — Uruguay es solo el dataset local del usuario,
no el centro del sistema. Los oráculos se diseñan como **grillas**:

- **Weather**: Open-Meteo toma lat/lon arbitrarios → una grilla de
  N ciudades globales (NYC, London, Tokyo, São Paulo, Cape Town, Sydney,
  Dubai, CDMX...) = N oráculos independientes del mismo endpoint.
  Cada ciudad es un "brazo" medible — el searcher puede comparar
  si el predictor rinde mejor en climas desérticos vs tropicales.
- **FX**: Frankfurter cubre 219 monedas → pares USD/{JPY,EUR,BRL,INR,
  ZAR,KRW,...} = oráculos por economía emergente vs desarrollada.
  `providers=bcu` queda como uno más (UYU es cobertura local, no prioridad).
- **Crypto**: Binance/CoinGecko listan cientos de pares → BTC, ETH, SOL,
  - altcoins por capitalización = oráculos por liquidez/riesgo.
- **Metales/índices**: XAU, XAG, S&P, Nasdaq, DAX, Nikkei (Stooq) =
  oráculos por clase de activo y región.
- **Desastres**: USGS/PocketWorld son globales por naturaleza — sismos,
  huracanes, incendios se predicen por región.
- **Deporte**: ESPN cubre las grandes ligas globales (no hay UY —
  irrelevante para un predictor global).
- **Espacio**: NeoWs/DONKI/SWPC son inherently globales.

La diversidad geográfica ES la ventaja: un predictor global con oráculos
en climas, economías y deportes distintos aprende patrones que un
predictor mono-país nunca vería. Uruguay aporta datos locales cuando
existan, pero no sesga el diseño.

## Cadencia vs delay del oráculo

| Fuente               | Frecuencia       | `BYEBUT_ORACLE_DELAY_SECS` sugerido |
| -------------------- | ---------------- | ----------------------------------- |
| Binance crypto       | segundos         | 900 (15min) — ya corre              |
| gold-api / xaus spot | segundos-minutos | 900-3600                            |
| Open-Meteo forecast  | modelos 1-6h     | 86400 (24h — predecir mañana)       |
| USGS quakes          | ~1min feeds      | 3600-86400 (conteo diario)          |
| NeoWs / DONKI        | diaria/eventos   | 86400                               |
| Frankfurter FX       | 1-2/día          | 86400 (cierre a cierre)             |
| Stooq                | EOD diario       | 86400                               |
| ESPN scores          | event-driven     | 7200-21600 según deporte            |

## Roadmap oráculos propuesto

1. **P0 inmediato** (mismo patrón que `outcome_oracles.rs`):
   - `finance_frankfurter_fxd` — USD/UYU + EUR/USD diario (provider BCU)
   - `finance_metals_xau` — oro XAU/USD (gold-api o xaus)
   - `environment_openmeteo_mvd` — temp máxima Montevideo mañana
   - `geography_usgs_quakes24h` — count sismos M≥4.5
   - `astronomy_neows_asteroid` — miss distance próximo acercamiento
2. **P1**: NOAA SWPC Kp, PocketWorld aggregator (volcanoes/storms/wildfires),
   Stooq índices, chartgoldprice/metalmetric backup, DONKI flares.
3. **P2 / evaluar**: ESPN sports (sin UY), ISS, UK carbon (geo-limitado),
   yfinance (ToS gris).

## Notas de honestidad

- APIs "unofficial" (ESPN, yfinance, CoinGecko keyless): pueden cambiar
  o bloquear sin aviso — el oráculo debe fallar suave (skip cycle, no crash).
- ToS: la mayoría permite uso personal/prototipo; atribución requerida en
  varias (CoinGecko, chartgoldprice, Sportscore). Revisar antes de producción.
- Stooq/yfinance: datos EOD o delayed — no sirven para intradía.
- Frankfurter = reference rates oficiales (BCE/BCU), no mercado spot —
  es exactamente lo que queremos para oráculo diario honesto.

---

## ESTADO DE IMPLEMENTACIÓN — Global Oracle Grid (actualizado 2026-12-13)

Implementado en `rust-prediction-sidecar/src/api/oracles/` (**24 oráculos**
registrados — `oracle_codes` 1-24; trait `Oracle` + registry en
`oracles/mod.rs`; engine generalizado en `api/outcome_oracles.rs`).
Endpoints verificados EN VIVO. Inventario consolidado completo
(oráculos internos, self-reported, tooling y gaps):
`docs/ORACLE_ECOSYSTEM_AUDIT_2026-12-13.md`.

| Oráculo                  | Estado                              | Scalar (`actual_impact`)                                        | Notas / desviaciones                                                                                                                                                                                                                                                |
| ------------------------ | ----------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `finance_binance_btc`    | ✅ migrado al grid                  | retorno % precio (delay 900s)                                   | Id nuevo `finance_binance_btc`; records viejos `oracle="binance_*"` siguen resolviendo vía `matches_legacy`.                                                                                                                                                        |
| `fx_frankfurter`         | ✅                                  | retorno % del par USD→quote (86400s)                            | Usa **v2** `api.frankfurter.dev/v2/rates?base=USD&quotes=...` (array `{date,base,quote,rate}`). Quotes default EUR,JPY,BRL,INR,ZAR,GBP (`BYEBUT_ORACLE_FX_QUOTES`).                                                                                                 |
| `weather_openmeteo`      | ✅                                  | delta °C = max real(target_date) − max forecast(hoy) (86400s)   | Grilla de **9 ciudades** (NYC, London, Tokyo, São Paulo, Cape Town, Sydney, Dubai, CDMX, **Montevideo**). UNA llamada multi-location; actual vía `archive-api.open-meteo.com` (fallback forecast). Override: `BYEBUT_ORACLE_WEATHER_CITIES` = `name\|lat\|lon;...`. |
| `metals_xau`             | ✅                                  | retorno % spot USD/oz (3600s)                                   | `xaus.com/api/v1/spot?currency=usd` verificado: `xau.price` + `silver_usd_oz` → instancias `XAUUSD` y `XAGUSD`. gold-api.com no hizo falta (fallback documentado en catálogo queda sin usar).                                                                       |
| `geo_usgs_quakes`        | ✅                                  | conteo de sismos M≥4.5 en ventana [T, T+24h]                    | FDSN `format=geojson&minmagnitude=4.5&limit=20000`. reference_value = conteo trailing-24h. resolve_at = fin de ventana +6h buffer (catalogación USGS).                                                                                                              |
| `astro_neows`            | ✅                                  | miss distance en **distancias lunares** (`miss_distance.lunar`) | DEMO_KEY con cooldown 1h en 429 (`BYEBUT_NASA_API_KEY` override). Elige el NEO de menor miss en feed 7d; resolve re-fetch ventana ±1d del approach y lee el miss del mismo `neo_id`.                                                                                |
| **`astro_donki_flares`** | ✅ **DESVIACIÓN**                   | conteo de flares clase **M/X por día UTC**                      | **DONKI migró el 2026-09-30**: `api.nasa.gov/DONKI/FLR` → 404. Nuevo endpoint oficial `ccmc.gsfc.nasa.gov/DONKI-API/get/FLR` — **sin api_key**. Target = mañana UTC; resolve_at = target 23:59 + 6h.                                                                |
| `indices_stooq`          | ⚠️ implementado, **upstream caído** | retorno % diario del Close (86400s)                             | `/q/l/` devuelve "page does not exist"/HTML desde 2026-11-19 (anti-bot); `/q/d/l/` tiene challenge JS. Oráculo fail-soft: skipea hasta que Stooq responda CSV o `BYEBUT_ORACLE_STOOQ_BASE` apunte a mirror. Symbols: `^spx,^ndq,^dji,^nkx,eurusd`.                  |
| `space_swpc_kp`          | ✅                                  | valor **Kp** del próximo slot 3h (0-9)                          | `noaa-planetary-k-index.json` (array de objetos `{time_tag,Kp,...}`). resolve = primera fila con `time_tag >` el último al predecir; si aún no publicó → retry.                                                                                                     |
| `disasters_pocketworld`  | ✅                                  | conteo de eventos activos por categoría                         | `pocketworld.org/api/{volcanoes,storms,wildfires}` — shapes verificados: `volcanoes[]`, `storms[]`+`count`, `fires[]`. 3 specs por generación (volcanoes/storms/wildfires).                                                                                         |
| `energy_solar_cf`        | ✅ (2026-12-01)                     | `capacity_factor` + `annual_generation_mwh` (dim extra)         | Open-Meteo `shortwave_radiation_sum` → CF = MJ/86.4. Sitios `BYEBUT_SOLAR_CF_LOCATIONS` (Madryn, San Juan, Atacama).                                                                                                                                                |
| `energy_eia_price`       | ⚠️ no-op sin key                    | `energy_price_usd_mwh` (dim extra)                              | Requiere `BYEBUT_EIA_API_KEY` (gratis eia.gov/opendata).                                                                                                                                                                                                            |
| `energy_nasa_power`      | ✅ (2026-12-09)                     | radiación diaria ALLSKY_SFC_SW_DWN (kWh/m²/día)                 | NASA POWER sin key; latencia ~4-6d → target = hoy+7d (`BYEBUT_POWER_LEAD_DAYS`), resolve_at = target+9d. Sitios `BYEBUT_POWER_SITES` (MVD, Madryn, San Juan, Atacama). Cross-validation independiente de `energy_solar_cf`.                                         |
| `env_airquality_pm25`    | ✅ (2026-12-09)                     | media diaria PM2.5 (μg/m³, modelo CAMS)                         | Open-Meteo air-quality API sin key; `past_days` para resolver contra reanalysis (honesto: modelo, no sensor). Sitios `BYEBUT_AIRQ_SITES` (MVD, BSAS).                                                                                                               |
| `finance_coingecko`      | ✅ (2026-12-09)                     | retorno % precio USD (delay 6h)                                 | CoinGecko `simple/price` sin key; ids `BYEBUT_COINGECKO_IDS` (default ethereum,solana). Mismo espacio escalar que binance → cross-venue crypto.                                                                                                                     |
| `code_npm_downloads`     | ✅ (2026-12-09)                     | descargas del día target (f64)                                  | npm downloads API `range` sin key; `BYEBUT_NPM_PACKAGES` (react,lodash,typescript,next,axios). DomainType::SoftwareEngineering.                                                                                                                                     |
| `code_crates_downloads`  | ✅ (2026-12-09)                     | delta downloads en ventana 7d                                   | crates.io sin serie diaria → label = delta del contador. `BYEBUT_CRATES_NAMES` (tokio,serde,axum,reqwest).                                                                                                                                                          |
| `code_github_repos`      | ✅ (2026-12-09)                     | delta stargazers en ventana 7d                                  | GitHub REST unauth (60/h alcanza); `BYEBUT_GITHUB_TOKEN` opcional. `BYEBUT_GITHUB_REPOS` (rust, tokio, next.js, react).                                                                                                                                             |
| `code_github_commits`    | ✅ (2026-12-09)                     | commits de la próxima semana completa                           | `stats/commit_activity` (52 semanas). `BYEBUT_GH_COMMITS_REPOS`.                                                                                                                                                                                                    |
| `code_github_activity`   | ✅ (2026-12-09)                     | eventos públicos en ventana 24h                                 | `/repos/{o}/{n}/events` paginado, cap 1000 (sesgo simétrico). `BYEBUT_GH_ACTIVITY_REPOS`.                                                                                                                                                                           |
| `code_gharchive_pulse`   | ✅ (2026-12-09)                     | eventos públicos globales en 1h                                 | GH Archive `data.gharchive.org/*.json.gz` + flate2; probe última hora publicada. `BYEBUT_GHARCHIVE_ENABLED=off` por banda ancha.                                                                                                                                    |
| `code_stackexchange`     | ✅ (2026-12-09)                     | delta `total_questions` en ventana 7d                           | Stack Exchange `/2.3/info?site=X` sin key (300 req/día; `BYEBUT_STACKEXCHANGE_KEY` → 10k). `BYEBUT_SE_SITES` (stackoverflow).                                                                                                                                       |
| `code_hackernews`        | ✅ (2026-12-09)                     | stories del topic en ventana predict→resolve                    | Algolia HN API `hitsPerPage=0` → `nbHits` exacto por `created_at_i`. `BYEBUT_HN_TOPICS` (rust,typescript,ai,llm), delay 7d.                                                                                                                                         |
| `tech_endoflife`         | ✅ (2026-12-09)                     | días hasta EOL del ciclo vigente                                | `endoflife.date/api/{product}.json` sin key; oráculo de calendario (tech radar). `BYEBUT_EOL_PRODUCTS` (rust,nodejs,python,postgresql,kubernetes,django), delay 30d.                                                                                                |
| `finance_binance_breadth` | ✅ (2026-12-27, spike)             | **nivel** breadth 0–100: % top-N pares `*USDT` con cambio 24h > 0 | `api.binance.com/api/v3/ticker/24hr` sin `symbols` (1 llamada, ~2000 tickers). Universo: sufijo USDT, excluye tokens apalancados (UP/DOWN/BULL/BEAR). Top-N por `quoteVolume` (`BYEBUT_BINANCE_BREADTH_TOP_N`, default 100). Scalar = nivel absoluto (no retorno); baseline persist = `reference_value`. Delay 3600s (`BYEBUT_ORACLE_BINANCE_BREADTH_*`). |
| `finance_binance_funding` | ✅ (2026-12-27, spike)             | **nivel** funding rate % de futuro perpetuo USDⓈ-M (BTCUSDT)      | `fapi.binance.com/fapi/v1/premiumIndex?symbol=` sin key. `lastFundingRate` (fracción 8h) ×100 → `funding_pct`; features incluyen `mark_price`. Scalar = nivel absoluto; baseline persist = `reference_value`. Delay 14400s (`BYEBUT_ORACLE_BINANCE_FUNDING_*`), símbolo `BYEBUT_BINANCE_FUNDING_SYMBOL`. Generado por CodeGenerationAgent (rep de entrenamiento). |

### Notas de diseño del grid

- **PendingOutcome** ganó `oracle_id`, `meta: HashMap<String,String>`
  (strings: pair, city, target_date, neo_id, ventanas ISO...) y
  `resolve_attempts` (cap 30 → drop). Backward-compatible: records viejos
  de binance (`oracle="binance_BTCUSDT"`, sin `oracle_id`) resuelven vía
  `matches_legacy`.
- **`features["oracle"]`** es un **código numérico estable** (1..21, orden
  del registry — los códigos viejos no se reciclan: oráculos nuevos se
  agregan al final) porque `features` es `HashMap<String,f64>`; el mapa
  id→code se expone en `GET /oracles/status` (`oracle_codes`). El id
  string completo queda en `method_id = "ensemble@{oracle_id}"` del
  `PredictionExecutionRecord` y en `meta.oracle_id` del pendiente.
- **Cadencia por oráculo** (`min_create_interval_secs`): binance crea por
  ciclo (legacy); daily oracles (fx/weather/quakes/stooq/donki/pocketworld)
  generan 1 tanda/día como máximo; neows/swpc/metals más seguido.
- **Status**: `GET /api/v1/predictions/oracles/status` ahora reporta
  `pending_by_oracle`, `oracle_codes`, `oracle_stats` (created/resolved/
  failed/dropped acumulados en memoria) y detalle por oráculo
  (enabled/delay/min_interval).
- **Fail-soft total**: cualquier error HTTP/parse/rate-limit → warn + skip;
  resolve fallido reintenta hasta 30 attempts y luego descarta.

### Pendiente / no implementado del catálogo

- Frankfurter **provider BCU** (`/v2/providers/bcu/rates`) — no implementado;
  la v2 genérica ya cubre USD→{EUR,JPY,BRL,INR,ZAR,GBP} y UYU no está en las
  quotes default (agregar "UYU" a `BYEBUT_ORACLE_FX_QUOTES` si se quiere).
- Stooq live: bloqueado upstream (ver arriba) — reconsiderar fuente EOD
  alternativa si se quiere cobertura de índices real.
- P2 del catálogo (ESPN sports, JPL SBDB, chartgoldprice, etc.) sin tocar.
- Oráculos de datos vivos locales UY (BCU, DGI, Agesic, datos.gub.uy) —
  fase C4 de `docs/ORACLE_INTELLIGENCE_SPEC.md`.

---

## Oráculos internos / self-reported / tooling (agregado 2026-12-13)

El catálogo de arriba cubre oráculos de **fuentes externas automáticas**.
El ecosistema completo tiene otras tres familias — inventario completo y
justificación en `docs/ORACLE_ECOSYSTEM_AUDIT_2026-12-13.md`:

### Self-reported (el humano/agente ES el oráculo)

| Oráculo | Archivo | Dominios | Loop |
|---|---|---|---|
| **Business Oracle** | `api/business_oracle.rs` | `Monetization` (MRR/ARR/usuarios/conversión + `custom:*`) | `POST /api/v1/business/predictions` → `POST /outcomes` → resuelve → `PredictionExecutionRecord` |
| **Viability Oracle** ✅ 2026-12-13 | `api/viability_oracle.rs` | **Cualquier `DomainType`** (~60: ingeniería, construcción, materiales, salud, legal...) | `POST /api/v1/viability/assess` (corre ensemble on-demand) o `/predictions` (manual) → `POST /outcomes` → mismo pipeline de aprendizaje |

Ambos comparten patrón (pending JSON + outcomes JSONL + `metric_dim` +
`learning_engine_shared().record_execution`) pero NO se fusionan: business
tiene allowlist de métricas y semántica monetización propios.

### Productores internos de outcomes (ground truth propia, sin API externa)

- **Dev-outcome stream** — `POST /api/v1/predictions/dev-outcome`: event_type
  arbitrario → dominio `dev:<event_type>`. Lo reportan los subagentes :8084.
- **Self-play medido v2** — `api/self_play.rs`: probes http/tcp/git/file
  cronometrados (scheduler).
- **Agent-performance** — `/api/v1/predictions/agent-performance[/record]`:
  :8084 reporta ejecuciones de agentes.
- **Timing/Fatigue** — predict+actualize propio en `prediction_modules/`.

### "Oráculos" de tooling (NO son predictivos — no confundir)

| Nombre | Qué es |
|---|---|
| `OracleScribeAgent` (Toth, :8084) | Agente que escribe actas de decisión en `docs/decisions/` |
| `scripts/deploy-oracle.mjs` | Oráculo pre-deploy: checks ponderados → GO/CAUTION/NO-GO |
| `scripts/training_oracle.py` | Loop RAG: preguntas → respuestas → battery canónica |
| `llm:quota` (`scripts/llm-quota-report.mjs`) | Reporte de consumo del LLM sidecar |
| `oracle_briefing` (`goal_pipeline.rs`) | Briefing LLM (:8092) inyectado en goals del swarm |

### Recomendaciones de fusión (decisión 2026-12-13)

- **NO fusionar los 24 del grid**: 1 fuente = 1 scalar = atribución limpia
  por dim en el ensemble.
- `energy_solar_cf` + `energy_nasa_power`: mantener separados
  (cross-validation deliberada de radiación solar).
- `code_*` ×8: mantener; son familia "señal de código" con env propia.
- business_oracle vs viability_oracle: patrón compartido, dominios
  distintos — migración futura posible (business → viability con
  `domain=Monetization`), no ahora.
- Outcome channels (4 caminos al learning engine): candidato a un
  "OutcomeBus"/contrato común — pendiente, no implementado.
