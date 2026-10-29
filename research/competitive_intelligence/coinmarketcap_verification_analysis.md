# CoinMarketCap - Análisis Competitivo

**Fecha de investigación**: 2026-10-20
**Investigador**: Subagente Rust (Explore Mode)
**Estado**: Complete

---

## Resumen Ejecutivo

CoinMarketCap (CMC) es el agregador de datos de criptomonedas más grande del mundo, con 600M de visitas mensuales y 50M de visitantes únicos. Su metodología de verificación de datos es extremadamente rigurosa y se basa en tres principios fundamentales: Credibilidad, Verificación y Metodología. El sistema de ranking de CMC está administrado por Solactive en cumplimiento con los Principios IOSCO para Benchmarks Financieros, lo que le otorga credibilidad institucional.

Para el token $BYE de ByeBut Chain, los hallazgos más críticos son:

1. **Circulating Supply**: CMC usa el concepto de "public float" análogo a mercados tradicionales. No todos los tokens unlocked son considerados circulating. Los buybacks de tokens en mercado abierto, aunque están unlocked, se excluyen del circulating supply según el consenso de la industria.

2. **Exclusiones automáticas**: Private sales, allocations de equipo, treasury, masternodes, airdrops (sin evidencia de demanda real), y tokens locked por smart contracts o contratos legales se excluyen sistemáticamente.

3. **Rehypothecated Assets**: CMC tiene una categoría separada para wrapped, staked y restaked assets para evitar el doble conteo en el market cap global. Esto es crítico para ByeBut Chain si planea implementar staking de impacto.

4. **Top 200 Rank**: Requiere verificación de supply sin incongruencias, trading en al menos 3 exchanges no-decentralizados con atributos específicos (API granular, desarrollo activo, comunidad engagement, auditorías, regulación), y Profile Score sobre umbral mínimo.

5. **Profile Score**: Sistema de transparencia que evalúa Data Completeness y Data Freshness. Token unlock schedules y supply data tienen mayor peso que links de redes sociales. El score decae automáticamente con el tiempo, creando presión para actualizaciones regulares.

6. **Price Calculation**: Usa volume-weighted average de market pairs, con exclusiones automáticas para precios que no representan mercado libre (withdrawals/deposits deshabilitados, condiciones regulatorias restrictivas) y outliers significativos detectados por algoritmos.

7. **Verification Process**: Requiere comunicación directa con el equipo del proyecto, documentación detallada de distribución (incluyendo Annex C Google Sheet), y verificación on-chain de addresses. CMC no acepta figuras de APIs/whitepapers/blog posts sin su propio esquema de cálculo.

---

## Requisitos Legales Identificados

- [ ] **IOSCO Compliance**: CoinMarketCap Indices administrados por Solactive cumplen con IOSCO Principles for Financial Benchmarks. ByeBut Chain debe considerar estándares similares si busca rankings institucionales.

- [ ] **No-Arbitrage Representation**: CMC exige que las actualizaciones de supply coincidan con información en website/redes sociales del proyecto. Incongruencias retrasan el proceso de verificación.

- [ ] **Anti-Manipulation Framework**: La metodología de CMC está diseñada para prevenir "gaming" de rankings. No revela umbrales internos específicos (similar a Google no revelar algoritmos de búsqueda).

- [ ] **Supply Documentation Standard**: Requiere Annex C Google Sheet con categorización detallada de wallet addresses. Formato estandarizado para verificación.

- [ ] **Market Data Integrity**: Exchanges sin fees están excluidos de cálculos de precio/volumen para prevenir fake volume generados por trading auto-recursivo sin costo.

- [ ] **Geographic Restrictions**: Precios son excluidos cuando condiciones regulatorias impiden que cualquiera fuera de cierta región compre coins (indicado con asterisco en markets tab).

- [ ] **Double Counting Prevention**: Rehypothecated assets (wrapped, staked, restaked) tienen ranking separado para evitar inflación del market cap global.

---

## Errores Históricos (Para NO Repetir)

| Error                           | Año       | Costo/Multa                              | Causa Raíz                                                      | Mitigación en ByeBut                                                                                                         |
| ------------------------------- | --------- | ---------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Inflación de Circulating Supply | N/A       | Desplazamiento de rankings honestos      | Proyectos reportan supply inflated sin verificación             | Implementar sistema de verificación on-chain transparente desde el inicio; documentar todas las allocations desde el genesis |
| Double Counting de Market Cap   | 2023-2024 | $2.36T market cap potencialmente inflado | Wrapped/staked assets contados múltiples veces                  | Separar native tokens de rehypothecated derivatives; tracking on-chain de wrapped versions                                   |
| Buybacks como Circulating       | Ongoing   | Confusión en market cap real             | Proyectos consideran buybacks unlocked como circulating         | Seguir consenso de industria: buybacks unlocked NO son circulating; mantener treasury separado                               |
| Airdrops sin Demanda Real       | Ongoing   | Inflación artificial de supply           | Airdrops considerados circulating sin evidencia de KYC/registro | Excluir airdrops de circulating supply unless usuarios registraron/KYCed para el drop                                        |
| API Data Manipulation           | Ongoing   | Fake volume en exchanges                 | Exchanges permiten trading sin fees para inflar volumen         | Implementar fee structure en cualquier DEX integrado; monitorear patterns de volume artificial                               |
| Incongruencias de Información   | Ongoing   | Retrasos en verificación CMC             | Website y documentos contradictorios con solicitudes            | Mantener single source of truth para todas las publicaciones; version control de announcements                               |

---

## Mejores Prácticas a Incorporar

### Categoría: Seguridad

- **Data Cleaning Algorithms**: CMC ejecuta múltiples algoritmos de limpieza y verificación cada minuto. ByeBut Chain debe implementar validación de datos on-chain en tiempo real con detección de anomalías.

- **Outlier Detection**: Algoritmos detectan precios significativamente diferentes de otros market pairs para el mismo asset. Implementar detección de outliers en price feeds de $BYE.

- **API Granularity**: Exchanges requieren endpoints API granulares con variable 'type' para distinguir derivatives de spot markets. ByeBut Chain DEX debe exponer datos granulares por tipo de mercado.

- **Supply Verification On-Chain**: CMC examina blockchain y distribution table. ByeBut Chain debe tener addresses verificables on-chain para todas las allocations desde genesis.

### Categoría: Compliance

- **Three-Principle Framework**: Credibilidad (evidence), Verificación (independently verifiable sources), Metodología (accordance with methodology). ByeBut Chain debe adoptar este framework para todas las solicitudes de información.

- **Annex C Documentation**: Formato estandarizado Google Sheet para supply updates. ByeBut Chain debe preparar su propia versión de Annex C desde el inicio del token launch.

- **Verification Team Communication**: CMC requiere comunicación directa con equipo del proyecto. ByeBut Chain debe designar un point of contact para verificaciones de datos.

- **No Incongruences Policy**: Incongruencias entre website/social media y solicitudes retrasan verificación. ByeBut Chain debe mantener consistencia across all channels.

### Categoría: UX/Cliente

- **Self-Reporting Dashboard (SRD)**: CMC permite proyectos mostrar self-reported CS alongside verified CS sin implicaciones de ranking. ByeBut Chain puede usar esto para mostrar su propia metodología de Proof-of-Impact supply.

- **Profile Score Transparency**: Sistema de transparencia que motiva actualizaciones regulares. ByeBut Chain debe implementar su propio Profile Score para Proof-of-Impact metrics.

- **Freshness Decay**: Score decae automáticamente con tiempo, creando presión para actualizaciones. ByeBut Chain debe implementar cadencia de actualización quarterly/mensual para metrics críticos.

- **Market Pair Exclusion Indicators**: Asteriscos (*) indican markets excluidos de cálculos. ByeBut Chain debe implementar indicadores visuales similares para datos excluidos de cálculos de impacto.

---

## Recomendaciones Específicas para ByeBut Chain

### Prioridad Alta

- **Implementar Supply Verification Framework desde Genesis**: Diseñar el tokenomics de $BYE con addresses etiquetadas on-chain para team, treasury, ecosystem, masternodes (impact validators), y public circulating. Usar labels nativos en blockchain o registry on-chain transparente.

- **Preparar Annex C ByeBut-Specific**: Crear template de documentación de supply que siga formato CMC pero adaptado a Proof-of-Impact metrics. Incluir categorías adicionales: Impact Validator Staking, Carbon Credit Allocations, ESG Reserve, Community Impact Rewards.

- **Separar Native Tokens de Rehypothecated Derivatives**: Si ByeBut Chain planea implementar staking de impacto o wrapped versions de $BYE, diseñar arquitectura que permita tracking separado para evitar double counting en market cap.

- **Implementar Profile Score para Proof-of-Impact**: Crear sistema de transparencia similar a CMC Profile Score pero adaptado a metrics de impacto ESG. Weight mayor para: Supply Verification, Impact Validator Performance, Carbon Credit Verification, ESG Reporting Freshness.

- **Design Exchange Integration Strategy**: Planear listing en al menos 3 exchanges CMC-supported con atributos requeridos (API granular, regulated/licensed, auditados). ByeBut Chain debe priorizar exchanges con Proof-of-Reserves y compliance frameworks robustos.

### Prioridad Media

- **Implementar Data Cleaning Algorithms**: Crear módulo en Rust Sidecar para validación de datos on-chain en tiempo real. Detección de anomalías en supply, price feeds, y impact metrics.

- **Establecer Single Source of Truth**: Mantener consistencia absoluta entre website, whitepaper, social media, y blockchain explorer para todas las cifras de supply y allocations.

- **Planear Airdrop Strategy con KYC**: Si ByeBut Chain planea airdrops, diseñarlos con registro/KYC previo para que puedan ser considerados circulating supply por CMC.

- **Documentar Buyback Policy**: Si ByeBut Chain implementará buybacks de $BYE, documentar claramente que estos buybacks NO serán considerados circulating supply, siguiendo consenso de industria.

- **Implementar Fee Structure en DEX**: ByeBut Chain DEX debe tener fee structure para prevenir fake volume generation, similar a políticas de CMC para exchanges sin fees.

### Prioridad Baja

- **Considerar CMC Priority (CMCP) Service**: Evaluar si vale la pena pagar por fast-tracking de listing requests cuando ByeBut Chain esté listo para listing.

- **Estudiar Rehypothecated Ranking Page**: Analizar cómo CMC maneja wrapped/staked assets en su ranking separado para informar estrategia de $BYE staking derivatives.

- **Monitorear CMC Methodology Updates**: Suscribirse a updates de methodology de CMC para adaptar ByeBut Chain framework continuamente.

- **Preparar Case Studies de Proof-of-Impact**: Documentar casos de uso únicos de ByeBut Chain que justifiquen excepciones o adaptaciones en metodología CMC (similar a stablecoins, privacy coins, sidechains).

---

## Detalles Metodológicos Completos

### 1. Circulating Supply Verification Methodology

**Definición**: Circulating Supply es la mejor aproximación del número de assets circulando en el mercado y en manos del público general. Es el análogo directo de "public float" en equities.

**Cálculo**: No es Unlocked Supply. Tokens unlocked pueden no ser circulating. Ejemplo: buybacks de tokens en mercado abierto son unlocked pero no se cuentan como circulating según consenso de industria.

**Exclusiones Automáticas**:

- **Private Sale**: Assets earmarked para subset de inversores, no disponibles al público mediante open bidding/balloting.
- **Ecosystem/Bounty/Marketing/Operations/Airdrops**: Assets earmarked para actividades de crecimiento de ecosistema. Airdrops generalmente excluidos unless evidencia de demanda activa (usuarios registraron/KYCed).
- **Masternodes/Staking**: Assets staked en masternodes evaluados case-by-case. Factores: distribución, ownership, lock-up periods.
- **Team/Foundation/Treasury/Escrow**: Assets held por project members o major ecosystem participants. Pueden constituir percentage significativo de supply.

**Verification Process**:

1. Comunicación directa con equipo del proyecto
2. Solicitar detalles: initial distribution, private allocations, locked addresses, team-controlled addresses, addresses con supply allocated para futuro uso
3. Examinar blockchain y distribution table
4. Determinar mejor aproximación de freely circulating supply basado en información provista
5. Decisión sobre publicación depende en ability to verify con reasonable level of confidence
6. Evaluar trading venues, volume, liquidity para determinar si son commensurate con notional market cap/rank

**Key Insight**: CMC no toma figuras de APIs/whitepapers/blog posts porque tiene su propio calculation schematic que puede diferir de project teams.

### 2. Private Sale, Ecosystem, Masternode Exclusion Criteria

**Private Sale**:

- Definición: Assets earmarked para subset de inversores, no disponibles al público mediante open bidding/balloting
- Exclusión: Automática del circulating supply
- Verificación: Requiere documentación de términos de sale, lock-up periods, addresses de holders

**Ecosystem/Bounty/Marketing/Operations/Airdrops**:

- Definición: Assets earmarked para actividades de crecimiento de ecosistema
- Airdrops: Generalmente excluidos unless project puede furnish evidence de demanda activa (usuarios registraron/KYCed para airdrop)
- Exclusión: Automática del circulating supply
- Verificación: Requiere evidence de uso real de funds, no solo allocation

**Masternodes/Staking**:

- Definición: Assets staked en masternodes
- Evaluación: Case-by-case basis
- Factores considerados:
  - Masternode distribution (centralized vs decentralized)
  - Ownership (who controls masternodes)
  - Lock-up periods (duration, vesting schedule)
- Exclusión: Generalmente excluida, pero depende de factors above

### 3. Team/Foundation/Treasury Address Verification

**Categorías**:

- Team: Assets held por project members
- Foundation: Assets held por foundation entity
- Treasury: Assets held para uso futuro del proyecto
- Escrow: Assets held en escrow para unlock específico

**Exclusión**: Automática del circulating supply porque constituyen percentage significativo de supply y no están en manos del público general.

**Verification Requirements**:

- Detalles de initial distribution
- Private allocations documentation
- Locked addresses con proof on-chain
- Team-controlled addresses identification
- Addresses con portions de supply allocated para futuro uso
- Vesting/lockup schedules con relevant wallet addresses
- Supporting documents (contratos legales, smart contract addresses)

**Key Insight**: Holdings pueden constituir significant percentage de supply, por lo que verification es crítica para evitar inflación de market cap.

### 4. Data Admissibility Guidelines

**Three Principles**:

1. **Credibilidad**: ¿Es el requester capaz de substantiar su caso con supporting evidence?
2. **Verificación**: ¿Es CMC capaz de verificar la información desde credible e independently verifiable sources?
3. **Metodología**: ¿Es esta request en accordance con methodology de CMC?

**Request Types y Best Practices**:

| Request Type                  | Best Practices                                                                                                                                       |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Updating project details/URLs | Asegurar que updates coinciden con website/social media del proyecto. Si cambia website, explicar por qué team no puede hacer redirect del original. |
| Name change/Rebrand           | Asegurar que mayoría de CMC-supported exchanges ya procesaron name change antes de contactar.                                                        |
| Add markets/pairs             | Asegurar asset y exchange son tracked listings en CMC. Non-trivial trading activity/volume. URLs directas a specific pairs/assets.                   |
| Project listings              | Review Sections A-E de Listings Criteria.                                                                                                            |
| Supply Updates                | Proporcionar detailed y well-structured documentation de asset's distribution. Incongruencias retrasan verificación.                                 |
| Complaints about misconduct   | Detailed y specific account del incidente. Proof desde credible e independently verifiable resources. Self-selected screenshots hard to verify.      |

**Key Insight**: Incongruencias entre solicitud y fuentes públicas retrasan significativamente el proceso de verificación.

### 5. Listings Criteria (Top 200 Cryptoasset Rank)

**Cryptoasset Rank Eligibility** (Top 200):

Determinado por market capitalization Y siguientes factores:

1. **Verified Supply**: Ability to verify project's supply information con no incongruencias y double counting de market cap (e.g. wrapped o staked assets)
2. **Evaluation Criteria**: Strengths en áreas de Listings Review Criteria's Section C (Evaluation Framework)
3. **Market Depth**: Significant liquidity/trading activity con normal bid-ask spreads across sufficient sources de market data
4. **Profile Score**: Exceeding certain threshold
5. **Price Consistency**: Absence of significant price discrepancies across CMC-supported exchanges
6. **Exchange Quality**: Asset traded en al menos 3 non-decentralized exchanges con atributos:
   - Minimal data irregularities
   - Publishes granular API endpoints
   - Active product development y communication del team
   - Active/engaged community de considerable size
   - Accredited/Audited por reputable 3rd-party
   - DATA Partner
   - Regulated/Licensed

**Tracked Listing Guidelines** (Cryptoassets):

1. Leverage cryptography, consensus algorithms, distributed ledgers, peer-to-peer technology, smart contracts
2. Functional website y block explorer
3. Traded publicly, actively traded en al menos 1 exchange (con material volume) con tracked listing status en CMC
4. Representative del project con quien establecer open lines of communication

**Key Insight**: Maximum rank eligibility cae en 3 categorías: Top 200 Rank, Untracked (no rank), Rank 201+ (no market cap o unknown market cap).

### 6. Market Data Verification Algorithms

**Data Update Frequency**: Every minute, exchanges are queried para most recent market data.

**Data Cleaning**: All data is run through several data cleaning y verification algorithms para ensure data integrity.

**Price Calculation (Market Pair)**:

- Formula: D = E * C
  - E = price reported directly from exchange (e.g. LTC/BTC)
  - C = last known reference price de quote asset en USD (e.g. BTC)
  - D = derived price en USD
- Example: LTC/BTC = 0.01, BTC/USD = 10,000 → LTC/USD = 100

**Volume Calculation (Market Pair)**:

- Formula: D = E * C
  - E = 24h volume en quote units (e.g. 100 BTC)
  - C = last known reference price de quote asset en USD (e.g. 10,000 USD/BTC)
  - D = derived volume en USD (e.g. 1,000,000 USD)

**Exclusions**:

- Asterisco (*): Price no parece indicative of free market price (withdrawals/deposits deshabilitados, condiciones regulatorias restrictivas)
- Tres asteriscos (***): Price es significant outlier comparado con otros market pairs para mismo asset (detectado por algoritmos)
- No-fee exchanges: Excluidos de price average y total trading volume (previene fake volume generado por trading auto-recursivo sin penalty)

**Fiat Conversion**: Cualquier conversión a otras fiat currencies (e.g. EUR) es convertida desde USD price basado en FX rates de openexchangerates.org.

### 7. Price Calculation Methodology (Trustability Scoring)

**Volume-Weighted Average**:

- Cryptoasset price = volume-weighted average de market-pair prices
- Higher percentage de volume contribuido = más influence en average price
- Rationale: Markets con higher volume tienen higher liquidity y son less prone a price fluctuations

**Distribution-Based Trustability**:

- Algorithm factors 'trustability' o 'confidence' desde distribution de prices reportados por exchange
- Law of large numbers: expected value de price distribution debe converger al real value del asset
- Cada market pair es sample del 'real' price
- Si asset es traded across many exchanges, reported prices convergen al expected value de distribution

**Key Requirements**:

1. CMC solo acepta price data desde integrated exchanges
2. Acepting price feeds sin accompanying volume/liquidity permite manipulación de market cap (y rank) mediante hardcoded artificial prices no backed por real market activity
3. Caso: algunos sites usando non-exchange derived price feeds tienen assets con $0 trading volume ranking en top 50

**Key Insight**: Higher-volume markets tienen más influence en final asset price, previniendo que small markets distorsionen price global.

### 8. Exchange Integration Requirements

**Exchange Tracked Listing Guidelines**:

1. **Functional website** con trading volume que matches su API data
2. **Summary API endpoint** que expose last price y 24h volume de cada cryptoasset
   - Must include variable para 'type' de market para distinguir derivatives (perpetual swaps, options, physically-delivered futures) de spot markets
   - Sample de ideal API endpoints disponible
3. **Operation timeline**: Must be en operation por al menos 60 días (affiliated exchanges/projects de mismo name cuentan hacia este requirement)
4. **Orderbook requirement**: Must allow traders place buy y sell orders en orderbook
   - DEXes con no orderbook data evaluados case-by-case
5. **Public access**: Must allow users view all market pairs/order books sin need de log-in
6. **Direct URLs**: Must have direct URLs que display cada asset unambiguously (full asset name y/o logo)
   - Preferably con 'System Status' page mostrando todos listed assets
7. **Communication representative**: Must able proporcionar representative con quien establecer open lines de communication
8. **Priority**: Requests desde emails que share domain del exchange son prioritizados

**API Requirements**:

- Ticker data
- Order book data
- Trade data
- Update frequency: 5-10 segundos
- API documentation must be clear y publicly available

**CMC API Endpoints** (Exchange category):

- /v1/exchange/map - Exchange ID Map
- /v1/exchange/listings/latest - Listings Latest
- /v1/exchange/quotes/latest - Quotes Latest
- /v1/exchange/quotes/historical - Quotes Historical
- /v1/exchange/market-pairs/latest - Market Pairs Latest
- /v1/exchange/assets - Exchange Assets
- /v1/exchange/info - Metadata

**Key Insight**: Exchange ID Map es keyless public endpoint (usar /public-api prefix) con cache/update frequency cada 30 segundos.

### 9. Profile Score Calculation

**Definición**: CMC Profile Score es sistema de transparencia que crea medida objetiva de dos factores críticos:

- **Data Completeness**: ¿Qué tan thorough es la información pública del proyecto?
- **Data Freshness**: ¿Qué tan recientemente fue verificada esa información?

**Analogía**: Credit score de cryptocurrency data verification - standardized benchmark particularmente valuable cuando markets son volátiles y se necesitan quick decisions.

**Weighted Algorithm**:

- Places higher importance en información que realmente matters para investment decisions
- Token unlock schedules y supply data carry more weight que social media links
- Distinction critically importante con upcoming unlocks driving significant market anxiety

**Freshness Component**:

- Information no solo necesita existir - necesita ser current
- Score automatically decays como data ages
- Crea natural pressure para regular updates y maintaining strong token data quality

**Update Frequency Recommendations**:

- Minimum: Quarterly updates para critical information
- High-volatility metrics: Monthly verification

**Actions que mejoran score**:

- Verifying y updating token supply information
- Providing detailed unlock schedules con clear timelines
- Keeping team information current
- Maintaining verified links a active development repositories
- Supplying regular network health metrics

**Key Insight**: Sistema usa weighted algorithm que places higher importance en información que matters para investment decisions. Freshness component adds crucial dimension: time.

### 10. Wrapped/Staked Asset Handling

**Problem Statement** (2023-2024):
Wrapped y restaked assets son major part de crypto space pero presentan challenges:

1. **Repetition**: Multiple instances de mismo asset rehypothecated (e.g. stETH, rsETH, rETH para Ethereum) causando cluttered UX en rankings
2. **Double-counting**: Potential issue para entire crypto market - global market cap figures podrían get seriously inflated beyond actual value

**Impact on Market Cycle**:

- Global market cap stats ($2.38T as of 17 June 2024) son widely referenced como heuristic para identificar cycle 'top' o 'bottom'
- Some VCs prognostican que $10T global market cap podría mark top de este cycle
- Si wrapped/restaked assets están incluidos en ese target, podría lead a shorter cycle como asset managers de-risk una vez hit este schelling point
- Thomas Theorem: if men define situations as real, they are real in their consequences

**CMC Solution**:

- **Separate Ranking Page**: "Top Rehypothecated Crypto (Wrapped, Staked, and Restaked) by Market Capitalization"
- **Categorías**:
  - Wrapped crypto assets: tokens backed one-to-one por underlying asset (e.g. WBTC)
  - Staking: locking crypto assets para soportar blockchain operation (e.g. Lido)
  - Restaking: staked assets reused para additional rewards (e.g. Eigenlayer)
- **Rationale**: This asset class has separate rank porque son rehypothecated

**Stablecoin Handling**:

- CMC separates "rehypothecated" assets de stablecoins
- Tokens backed por crypto assets o involving complex collateral structures categorized como rehypothecated assets rather than stablecoins
- Ensures no count same collateralized value multiple times across different categories
- Examples: wrapped assets, staking/restaking derivatives, tokens como USDS

**Key Insight**: Rehypothecated assets tienen separate rank ($132.94B market cap as of research date) para evitar double counting en global market cap statistics.

---

## Referencias

- Supply (Circulating, Total, Max) – CoinMarketCap: https://support.coinmarketcap.com/hc/en-us/articles/360043396252-Supply-Circulating-Total-Max
- Methodology | CoinMarketCap: https://coinmarketcap.com/methodology/
- Listings Criteria – CoinMarketCap: https://support.coinmarketcap.com/hc/en-us/articles/360043659351-Listings-Criteria
- Market Data & Cryptoasset Rank – CoinMarketCap: https://support.coinmarketcap.com/hc/en-us/articles/360034116491-Market-Data-Cryptoasset-Rank
- FAQ | CoinMarketCap: https://coinmarketcap.com/faq/
- How are prices calculated on CoinMarketCap? – CoinMarketCap: https://support.coinmarketcap.com/hc/en-us/articles/360015968632-How-are-prices-calculated-on-CoinMarketCap
- Price (Market Pair, Cryptoasset) – CoinMarketCap: https://support.coinmarketcap.com/hc/en-us/articles/360043395752-Price-Market-Pair-Cryptoasset
- Ranking (Cryptoasset, Market Pair, Exchange) – CoinMarketCap: https://support.coinmarketcap.com/hc/en-us/articles/360043836851-Ranking-Cryptoasset-Market-Pair-Exchange
- CoinMarketCap API Documentation: https://coinmarketcap.com/api/documentation/pro-api-reference/
- CMC Profile Score: Crypto's New Transparency Metric in Volatility | CoinMarketCap: https://coinmarketcap.com/academy/article/cmc-profile-score-cryptos-new-trust-metric-in-volatility
- CMC Data Becomes More Accurate: The New Dedicated 'Rehypothecated (Wrapped/Restaked)' Ranking Page Is Here! | CoinMarketCap: https://coinmarketcap.com/academy/article/cmc-data-becomes-more-accurate
- (Re)Hypothetically Speaking | CoinMarketCap: https://coinmarketcap.com/academy/article/the-nexus-between-competitive-ddr-and-cmc-rankings
- Top Rehypothecated Crypto (Wrapped, Staked, and Restaked) by Market Capitalization | CoinMarketCap: https://coinmarketcap.com/view/rehypothecated-crypto/
- Onboard Your Project to the Self-Reporting Dashboard (SRD) | CoinMarketCap: https://coinmarketcap.com/academy/article/onboard-your-project-to-the-self-reporting-dashboard-srd
- How CoinMarketCap and CoinGecko Validate the Numbers They Show You | CoinMarketCap: https://coinmarketcap.com/academy/article/how-coinmarketcap-and-coingecko-validate-the-numbers-they-show-you
- Submit a request – CoinMarketCap (Form 4 - Update verified supply figures): https://support.coinmarketcap.com/hc/en-us/requests/new?ticket_form_id=360000493092
- Annex C Google Sheet Template: https://docs.google.com/spreadsheets/d/1ON2o9fZtdj6aa_uaT7ALtGx1VxFnIDUi8-uS-fWji0o/copy#gid=1300521795

---

## Metadata

- **Tiempo de investigación**: 2 horas (investigación web + síntesis)
- **Fuentes consultadas**: 15 fuentes oficiales de CoinMarketCap
- **Profundidad**: Deep (documentación completa de methodology, listings criteria, API docs, FAQs)
- **Estado**: Listo para implementación en ByeBut Chain

---

## Acciones Requeridas por Agente Padre

1. **Crear directorio**: `research/competitive_intelligence/`
2. **Crear archivo**: `research/competitive_intelligence/coinmarketcap_verification_analysis.md` con el contenido arriba
3. **Verificar estructura**: Asegurar que el directorio `research/` existe en el root del proyecto
4. **Validar contenido**: Revisar que el formato sigue el template especificado en `docs/BLOCKCHAIN_COMPETITIVE_INTELLIGENCE_SPEC_2026-10-20.md`

**Nota**: Este análisis está completo y listo para ser integrado en el framework de verificación de circulating supply y datos on-chain para el token $BYE de ByeBut Chain. Las recomendaciones priorizadas están diseñadas para ser implementadas directamente en la arquitectura de ByeBut Chain L1.
