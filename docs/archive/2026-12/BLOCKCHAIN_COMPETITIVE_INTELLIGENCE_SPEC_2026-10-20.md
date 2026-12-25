> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Especificación de Investigación: Inteligencia Competitiva Blockchain ByeBut

**Fecha**: 2026-10-20
**Objetivo**: Investigación sistemática de plataformas blockchain, exchanges y marketplaces para:

1. Comprender requisitos legales y de compliance
2. Identificar errores comunes de competidores
3. Extraer mejores prácticas de seguridad y manejo de clientes
4. Analizar estrategias de marketing
5. Incorporar aprendizajes en ByeBut Chain L1

**Ejecutado por**: Subagentes de Rust (Rust Sidecar team)
**Referencia**: `docs/BYEBUT_BLOCKCHAIN_L1_ARCHITECTURE_2026-10-14.md`
**IP Status**: CONFIDENTIAL — Trade Secret

---

## 🎯 OBJETIVOS DE LA INVESTIGACIÓN

### Objetivo 1: Requisitos Legales para ByeBut Chain

Identificar TODOS los requisitos legales que debe cumplir una blockchain propia:

- **VASP Licensing**: Requisitos para obtener licencia como Virtual Asset Service Provider
- **AML/CFT**: Anti-Money Laundering y Counter-Terrorism Financing
- **KYC/KYB**: Know Your Customer y Know Your Business
- **Travel Rule**: Cumplimiento de la regla de viaje FATF
- **MiCA (EU)**: Markets in Crypto-Assets Regulation
- **GENIUS Act (US)**: Stablecoin regulation framework
- **GDPR/CCPA**: Protección de datos personales
- **Securities Laws**: Clasificación de tokens (Howey Test, ARIP, Swiss FINMA)
- **Tax Compliance**: Reporting fiscal en jurisdicciones clave
- **Sanctions Compliance**: OFAC, UN Security Council, EU sanctions

### Objetivo 2: Errores Comunes de Plataformas Competidoras

Investigar fallos históricos y multas para NO repetirlos:

- **Binance**: $4.3B en multas (CFTC, DOJ, FinCEN, OFAC) — causas específicas
- **Coinbase**: CFTC lawsuit sobre broker-dealer registration
- **BitMEX**: $100M fine por falta de KYC/AML
- **FTX**: Fraude, mezcla de fondos, falta de controles
- **Terra/Luna**: $40B wiped out por sobreapalancamiento
- **BlockFi**: $100M SEC fine por errores de reporting
- **OpenSea**: SEC investigations sobre NFT marketplace classification

### Objetivo 3: Mejores Prácticas de Seguridad y Manejo de Clientes

Extraer las mejores prácticas de cada plataforma:

- **Binance**: Compliance program (5 pillars), on-chain monitoring, Travel Rule
- **OKX**: ISO 27001, CSA STAR, on-chain monitoring, in-exchange monitoring
- **Kraken**: Proof of Reserves, cold storage, Source of Wealth/Funds, SOC 2
- **CoinMarketCap**: Verificación de circulating supply, ranking methodology
- **OpenSea**: Prohibited content policy, NFT moderation, wallet non-custody model
- **Jupiter**: MEV protection, slippage estimation, liquidity aggregation

### Objetivo 4: Estrategias de Marketing y Adopción

Analizar cómo las plataformas captan y retienen usuarios:

- **Binance**: Licensing en 21 jurisdicciones, compliance-first messaging
- **OKX**: Culture of compliance, 500+ compliance professionals globally
- **Kraken**: Proof of Reserves auditados, transparency campaigns
- **CoinMarketCap**: Data verification como valor de marca
- **Jupiter**: Best price across all routers, developer SDKs

### Objetivo 5: Requisitos Específicos para ByeBut Chain

Incorporar necesidades únicas de Proof-of-Impact:

- **ESG Compliance**: GRI, SASB, TCFD, ESRS reporting nativo
- **Carbon Credits**: Verra VCS, Gold Standard, EU CRCF methodologies
- **Impact Verification**: IoT devices, energy meters, third-party oracles
- **Validator Eligibility**: Criterios de reputación para validadores de impacto
- **Governance DAO**: Regulatory framework para decentralized governance

---

## 📋 ESTRUCTURA DE INVESTIGACIÓN POR PLATAFORMA

### 1. Binance (Exchange - Foco: Compliance & AML)

**Áreas a investigar**:

- [ ] Historial de multas y violaciones (CFTC $1.35B + $1.35B, DOJ, FinCEN, OFAC)
- [ ] 5 pillars del compliance program (Governance, Risk Assessment, Controls, Testing, Training)
- [ ] KYC obligatorio para todos los usuarios
- [ ] On-chain monitoring tools y methodologies
- [ ] Travel Rule implementation
- [ ] Licencias actuales (21 jurisdictions mencionadas)
- [ ] Restricted jurisdictions list
- [ ] Risk-based AML scoring
- [ ] Sanctions screening (OFAC, UN, EU)
- [ ] Cooperation con law enforcement

**Output esperado**:

- Documento `research/competitive_intelligence/binance_compliance_analysis.md`
- Lista de errores específicos a evitar
- Checklist de compliance implementable
- Taxonomía de riesgo (low/medium/high categorías)

---

### 2. OKX (Exchange - Foco: Security & Monitoring)

**Áreas a investigar**:

- [ ] ISO/IEC 27001:2022 certification details
- [ ] CSA STAR Level 1 certification
- [ ] On-chain monitoring system (qué patterns detectan)
- [ ] In-exchange monitoring (behavioral analysis)
- [ ] Local law compliance strategy por jurisdicción
- [ ] AML/ATF/Sanctions Program (3 layers: CIP, CDD, ongoing monitoring)
- [ ] Restricted locations list
- [ ] Proof of Reserves methodology
- [ ] Insurance fund structure
- [ ] 500+ compliance professionals structure

**Output esperado**:

- Documento `research/competitive_intelligence/okx_security_analysis.md`
- Framework de monitoreo on-chain para ByeBut Chain
- Certificaciones requeridas y roadmap
- Structure de equipo compliance

---

### 3. Kraken (Exchange - Foco: Customer Due Diligence)

**Áreas a investigar**:

- [ ] KYC Questionnaire structure y requirements
- [ ] Source of Wealth (SOW) documentation requirements
- [ ] Source of Funds (SOF) documentation requirements
- [ ] 3 components of KYC: CIP, CDD, Ongoing Monitoring
- [ ] Enhanced Due Diligence para high-risk customers
- [ ] Sanctions screening lists (OFAC, UN, HK SAR Gazette)
- [ ] Proof of Reserves audit methodology
- [ ] Cold storage vs hot wallet architecture
- [ ] ISO/IEC 27001:2022 y SOC 2 Type 1
- [ ] GDPR, UK GDPR, CCPA compliance

**Output esperado**:

- Documento `research/competitive_intelligence/kraken_kyc_analysis.md`
- Checklist de KYC/KYB para ByeBut Chain
- Proceso de Source of Wealth/Funds verificación
- Privacy compliance framework

---

### 4. CoinMarketCap (Data Aggregator - Foco: Verification)

**Áreas a investigar**:

- [ ] Circulating Supply verification methodology
- [ ] Private sale, ecosystem, masternode exclusion criteria
- [ ] Team/Foundation/Treasury address verification
- [ ] Data admissibility guidelines (Credibility, Verification, Methodology)
- [ ] Listings criteria (Top 200 Cryptoasset Rank requirements)
- [ ] Market data verification algorithms
- [ ] Price calculation methodology (trustability scoring)
- [ ] Exchange integration requirements (API endpoints, granularity)
- [ ] Profile Score calculation
- [ ] Wrapped/staked asset handling

**Output esperado**:

- Documento `research/competitive_intelligence/coinmarketcap_verification_analysis.md`
- Framework de verificación de datos para ByeBut Chain
- Criterios para token listing en CMC
- Metodología de circulating supply reporting

---

### 5. OpenSea (NFT Marketplace - Foco: Non-Custody Model)

**Áreas a investigar**:

- [ ] Non-custody model legal structure (wallet liability)
- [ ] SEC broker-dealer analysis (mere display vs solicitation)
- [ ] Prohibited Content & Disputed Items Policy
- [ ] NFT moderation actions (delisting, limited discovery, fee removal)
- [ ] Terms of Service structure (peer-to-peer web3 platform)
- [ ] Third-party wallet integration requirements
- [ ] Account security responsibilities
- [ ] NFT volatility risk disclosures
- [ ] Intellectual property rights enforcement
- [ ] Stolen items handling

**Output esperado**:

- Documento `research/competitive_intelligence/opensea_nft_analysis.md`
- Framework de NFT marketplace non-custodial
- Moderation policy para ByeBut NFT marketplace
- Legal structure para marketplace

---

### 6. Jupiter (DEX Aggregator - Foco: MEV & Routing)

**Áreas a investigar**:

- [ ] Meta-Aggregator vs Router paths (`/order`+`/execute` vs `/build`+`/submit`)
- [ ] Metis routing engine algorithm (multi-hop-multi-split)
- [ ] RTSE (Real-Time Slippage Estimator)
- [ ] Gasless swaps implementation
- [ ] MEV protection mechanisms
- [ ] DEX integration prerequisites (code health, security audit, traction, team)
- [ ] Jupiter AMM Interface implementation
- [ ] Test kit para quote parity verification
- [ ] Transaction validity windows (lastValidBlockHeight, expireAt)
- [ ] Priority fees y compute units optimization

**Output esperado**:

- Documento `research/competitive_intelligence/jupiter_dex_analysis.md`
- Framework de routing optimizado para ByeBut Chain
- MEV protection implementation
- DEX integration process

---

## 🔍 ESTRUCTURA DE ERRORES A IDENTIFICAR

Por cada plataforma, identificar:

### Errores Técnicos

- Security vulnerabilities (hacks, exploits)
- Smart contract bugs
- Custody failures
- Oracle manipulation
- Front-running/MEV issues

### Errores Legales

- Lack of licensing
- Token misclassification (security vs utility)
- AML/CFT violations
- Sanctions screening failures
- GDPR breaches
- Tax reporting errors

### Errores Operacionales

- Fund segregation failures
- Liquidity mismanagement
- Customer support failures
- Disclosure inadequacies
- Governance issues

### Errores de Marketing

- Misleading claims
- Non-compliant advertising
- Unsubstantiated performance metrics
- False ecosystem growth claims

---

## 📊 FORMATO DE OUTPUT PARA CADA PLATAFORMA

### Template de Documento

`````markdown
# [Plataforma] - Análisis Competitivo

**Fecha de investigación**: [YYYY-MM-DD]
**Investigador**: [Subagente Rust]
**Estado**: [Draft/Review/Complete]

---

## Resumen Ejecutivo

[3-5 párrafos con hallazgos clave]

---

## Requisitos Legales Identificados

- [ ] Requisito 1 con descripción
- [ ] Requisito 2 con descripción
      ...

---

## Errores Históricos (Para NO Repetir)

| Error | Año | Costo/Multa | Causa Raíz | Mitigación en ByeBut |
| ----- | --- | ----------- | ---------- | -------------------- |
| ...   | ... | ...         | ...        | ...                  |

---

## Mejores Prácticas a Incorporar

### Categoría: Seguridad

- Práctica 1
- Práctica 2

### Categoría: Compliance

- Práctica 1
- Práctica 2

### Categoría: UX/Cliente

- Práctica 1
- Práctica 2

---

## Recomendaciones Específicas para ByeBut Chain

### Prioridad Alta

- Recomendación 1 con implementación sugerida
- Recomendación 2 con implementación sugerida

### Prioridad Media

- ...

### Prioridad Baja

- ...

---

## Referencias

- Links a fuentes
- Documentos regulatorios
- Casos de estudio

---

## Metadata

- Tiempo de investigación: X horas
- Fuentes consultadas: N
- Profundidad: [Shallow/Medium/Deep]

````text
---

## 🗂️ ESTRUCTURA DE DIRECTORIOS PARA OUTPUT

```research/
├── competitive_intelligence/
│   ├── README.md (este documento)
│   ├── binance_compliance_analysis.md
│   ├── okx_security_analysis.md
│   ├── kraken_kyc_analysis.md
│   ├── coinmarketcap_verification_analysis.md
│   ├── opensea_nft_analysis.md
│   ├── jupiter_dex_analysis.md
│   └── common_errors_synthesis.md
├── legal_requirements/
│   ├── VASP_licensing_checklist.md
│   ├── AML_CFT_framework.md
│   ├── KYC_KYB_requirements.md
│   ├── Travel_Rule_implementation.md
│   ├── MiCA_compliance_guide.md
│   ├── GENIUS_Act_analysis.md
│   ├── GDPR_CCPA_compliance.md
│   ├── Securities_law_classification.md
│   ├── Tax_compliance_checklist.md
│   └── Sanctions_compliance_guide.md
└── best_practices/
    ├── security_framework.md
    ├── customer_due_diligence.md
    ├── monitoring_systems.md
    ├── proof_of_reserves.md
    ├── marketing_strategies.md
    └── governance_framework.md

```text
---

## ⚙️ METODOLOGÍA DE INVESTIGACIÓN

### Fase 1: Documentación Oficial (48 horas)

- Documentar cada plataforma desde fuentes oficiales
- Licencias, whitepapers, términos de servicio
- Compliance reports, audit reports
- Blog posts técnicos

### Fase 2: Casos de Estudio (48 horas)

- Investigar multas y violaciones regulatorias
- Casos de hacks y exploits
- Newsletters y press releases
- Regulatory filings

### Fase 3: Best Practices Extraction (48 horas)

- Extraer patrones comunes
- Identificar frameworks reusable
- Mapear a requisitos de ByeBut Chain
- Priorizar por impacto

### Fase 4: Síntesis y Recomendaciones (24 horas)

- Consolidar hallazgos
- Crear checklists implementables
- Priorizar por costo/beneficio
- Roadmap de implementación

**Total estimado**: 168 horas (7 días) para investigación completa

---

## 🎯 CRITERIOS DE ÉXITO

### Deliverables

- [ ] 6 análisis de plataformas completos
- [ ] 10 documentos de requisitos legales
- [ ] 6 documentos de mejores prácticas
- [ ] 1 documento de síntesis de errores comunes
- [ ] Roadmap de implementación para ByeBut Chain

### Calidad

- [ ] Todas las fuentes citadas con URLs
- [ ] Errores históricos con fechas y montos
- [ ] Recomendaciones implementables con timeline
- [ ] Priorización por riesgo/impacto
- [ ] Mapeo a arquitectura ByeBut Chain existente

---

## 🔒 CONFIDENCIALIDAD

- Todos los documentos son CONFIDENTIAL
- Trade Secret status aplicable
- No compartir fuera del equipo ByeBut
- Referencia a IP Registration: `docs/IP_REGISTRATION_BYEBUT_CHAIN_2026-10-14.md`

---

## 📞 PUNTOS DE CONTACTO

**Lead Técnico**: [Nombre]
**Lead Legal**: [Nombre]
**Product Owner**: [Nombre]

---

**ESPECIFICACIÓN COMPLETA**: 2026-10-20
**PRÓXIMO PASO**: Asignar tareas a subagentes de Rust
````
`````

```

```
