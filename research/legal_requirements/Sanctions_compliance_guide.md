# Sanctions Compliance Guide - ByeBut Chain

**Fecha de creación**: 2026-10-20
**Basado en**: Análisis de Binance (1,667,153 violaciones OFAC, $968.6M multa), OKX, Kraken (3ra certificación OFAC)
**Regulaciones**: OFAC (EE.UU.), UN Security Council, EU Consolidated List, HK SAR Gazette
**Estado**: Draft para implementación

---

## Resumen Ejecutivo

El compliance de sanciones es crítico para plataformas blockchain. Binance fue multado $968.6M por OFAC por 1,667,153 violaciones de sanciones, permitiendo transacciones con Irán, Corea del Norte, Siria y Crimea. Kraken completó su tercera certificación OFAC, demostrando madurez en controles de sanciones. ByeBut Chain debe implementar screening multi-lista en tiempo real con fuzzy matching, GeoIP firewalls, y VPN detection desde day 1. El costo de non-compliance es devastador: multas masivas, reputación destruida, y potencial criminal liability.

---

## Listas de Sanciones Requeridas

### 1. OFAC SDN List (EE.UU.)

**Office of Foreign Assets Control - Specially Designated Nationals List**

**Cobertura**:

- [ ] Individuos y entidades sancionadas por OFAC
- [ ] Terroristas, narcotraficantes, proliferadores de WMD
- [ ] Jurisdicciones sancionadas (Irán, Corea del Norte, Siria, Crimea, Cuba, etc.)

**Requisitos**:

- [ ] Screening en onboarding (KYC)
- [ ] Screening continuo (daily/weekly updates)
- [ ] Fuzzy matching usando Levenshtein distance
- [ ] Review manual de potential matches
- [ ] Filing de reportes a OFAC para hits confirmados

**Referencia**: Binance integró screening OFAC post-$968.6M settlement.

---

### 2. UN Security Council Consolidated List

**Naciones Unidas - Lista Consolidada de Sanciones**

**Cobertura**:

- [ ] Individuos y entidades sancionadas por UN Security Council
- [ ] Terroristas (Al-Qaeda, ISIS)
- [ ] Proliferadores de WMD
- [ ] Violators de human rights

**Requisitos**:

- [ ] Screening en onboarding
- [ ] Screening continuo
- [ ] Compliance con UN Security Council resolutions

**Referencia**: Kraken screening incluye UN list.

---

### 3. EU Consolidated List of Sanctions

**Unión Europea - Lista Consolidada de Sanciones**

**Cobertura**:

- [ ] Individuos y entidades sancionadas por EU
- [ ] Jurisdicciones sancionadas (Rusia, Bielorrusia, etc.)
- [ ] Terroristas, proliferadores de WMD

**Requisitos**:

- [ ] Screening en onboarding para EU users
- [ ] Screening continuo
- [ ] Compliance con EU sanctions regulations

**Referencia**: OKX screening incluye EU consolidated list.

---

### 4. HK SAR Gazette (Hong Kong)

**Hong Kong Special Administrative Region - Gazette of Sanctions**

**Cobertura**:

- [ ] Individuos y entidades sancionadas por Hong Kong
- [ ] Terroristas
- [ ] Connected a sanctioned activities

**Requisitos**:

- [ ] Screening en onboarding para HK users
- [ ] Screening continuo
- [ ] Compliance con HKMA sanctions guidance

**Referencia**: Kraken screening incluye HK SAR Gazette.

---

### 5. Listas Regionales Adicionales

**UK Sanctions List**:

- [ ] OFSI (Office of Financial Sanctions Implementation)
- [ ] Screening obligatorio para UK users

**Canada Sanctions List**:

- [ ] Global Affairs Canada sanctions
- [ ] Screening obligatorio para Canada users

**Australia DFAT List**:

- [ ] Department of Foreign Affairs and Trade
- [ ] Screening obligatorio para Australia users

**Implementación ByeBut Chain**: Integrar screening multi-lista con proveedor (ComplyAdvantage, Nectar, LexisNexis).

---

## Screening Process

### Onboarding Screening

**Workflow**:

1. Usuario completa KYC (nombre, DOB, address, documento ID)
2. Sistema extrae datos relevantes para screening
3. Screening automático contra todas las listas (OFAC, UN, EU, HK SAR)
4. Fuzzy matching con Levenshtein distance threshold
5. Si hit: flag para review manual
6. Review manual por sanctions specialist
7. Si match confirmado: rechazo de onboarding + reporte a autoridad

**Timeline**: Screening debe completarse en <5 minutos para no afectar UX.

---

### Ongoing Screening

**Frecuencia**:

- [ ] Daily screening para high-risk users
- [ ] Weekly screening para medium-risk users
- [ ] Monthly screening para low-risk users
- [ ] Real-time screening para new list updates

**Triggers**:

- [ ] Cambio en nombre/DOB/address del usuario
- [ ] Nueva adición a sanciones list
- [ ] Transaction pattern sospechoso
- [ ] Jurisdiction change

**Implementación**: Módulo `sanctions_screening.rs` en Rust Sidecar con scheduled jobs.

---

### Fuzzy Matching Algorithm

**Levenshtein Distance**:

- Mide número de edits (insertions, deletions, substitutions) para transformar un string en otro
- Threshold: 2-3 edits para potential match
- Weighted scoring para phonetic similarity

**Algoritmo mejorado**:

```rust
// Levenshtein distance con scoring
fn fuzzy_match(input: &str, target: &str) -> i32 {
    let distance = levenshtein_distance(input, target);
    let phonetic_score = phonetic_similarity(input, target);
    let combined_score = distance - phonetic_score;
    combined_score
}
```

**False Positive Rate Tracking**:

- Track rate de false positives vs true positives
- Adjust threshold basado en accuracy
- Review manual de todos los potential matches

**Referencia**: Binance usa fuzzy matching que genera false positives pero asegura detección completa.

---

## GeoIP Firewalls

### IP-Based Blocking

**Jurisdicciones Sancionadas (Bloqueo Total)**:

- [ ] Afganistán
- [ ] Irán
- [ ] Corea del Norte
- [ ] Siria
- [ ] Crimea, Donetsk, Luhansk (Ucrania)
- [ ] Cuba
- [ ] Regiones específicas según listas OFAC

**Implementación**:

- GeoIP database (MaxMind, IP2Location)
- Blocklist de IP ranges por jurisdicción
- Middleware en Express backend para check IP en cada request
- Logging de attempts de acceso desde IPs bloqueadas

**Referencia**: OKX bloquea estas jurisdicciones completamente. ByeBut Chain debe implementar similar.

---

### VPN Detection

**Challenge**: Usuarios pueden usar VPN para evadir geo-blocking.

**Implementation**:

- [ ] Detection de VPN IPs usando databases (IP2Proxy, ipinfo.io)
- [ ] Port scanning para detectar VPN protocols (OpenVPN, WireGuard)
- [ ] Behavior analysis (connection patterns, latency)
- [ ] NO bloqueo automático de VPNs (legitimate use exists)
- [ ] Flagging para enhanced KYC verification si VPN detected

**Referencia**: Binance detecta VPNs sin asumir que todo uso es malicioso.

---

### Location vs KYC Address Mismatch

**Detection**:

- [ ] Comparar GeoIP location con KYC address
- [ ] Flag mismatches significativos (diferente país/continente)
- [ ] Require additional verification (proof of address recent)
- [ ] Enhanced monitoring para mismatched accounts

**Threshold**: Mismatch de país/continente triggers enhanced due diligence.

---

## Sanctions Screening Workflows

### High-Risk Jurisdiction Screening

**Jurisdicciones High-Risk**:

- Jurisdicciones con sanctions activas
- Jurisdicciones con high AML/CFT risk (FATF grey/black list)
- Jurisdicciones con high corruption risk

**Enhanced Due Diligence**:

- [ ] Screening contra todas las listas de sanciones
- [ ] Adverse media screening
- [ ] Source of funds/wealth documentation
- [ ] Senior management approval
- [ ] Ongoing monitoring diario

**Referencia**: Kraken enhanced due diligence para high-risk customers.

---

### PEP (Politically Exposed Persons) Screening

**Definition**: Individuos con funciones públicas prominentes o familiares cercanos.

**Screening**:

- [ ] Self-declaration process en KYC
- [ ] Screening contra PEP databases
- [ ] Enhanced due diligence para PEPs
- [ ] Senior management approval para PEP accounts
- [ ] Ongoing monitoring incrementado

**PEP Categories** (FATF alignment):

- Heads of state, government ministers
- Senior executives de state-owned enterprises
- Diplomatic officials
- Political party leaders
- Judicial officials
- Military officials
- Family members y close associates

**Referencia**: Kraken PEP screening obligatorio para todos los applicants y UBOs.

---

## Adverse Media Screening

**Purpose**: Detectar mala reputación en news/media no capturada en sanciones list.

**Implementation**:

- [ ] NLP analysis de news articles, social media
- [ ] Keywords: fraud, money laundering, corruption, terrorism
- [ ] Sentiment analysis para negative sentiment
- [ ] Flagging para review manual
- [ ] Integration con providers (LexisNexis, Factiva)

**Reference**: Binance usa adverse media screening como parte de enterprise-wide risk assessment.

---

## Transaction Screening

### On-Chain Address Screening

**Address Blacklisting**:

- [ ] Blacklist de addresses de sanctioned entities
- [ ] Blacklist de addresses de mixers/tumblers
- [ ] Blacklist de addresses de darknet markets
- [ ] Screening en cada transacción on-chain

**Implementation**:

- Integration con Chainalysis KYT o TRM Labs
- Módulo `on_chain_monitoring.rs` en Rust Sidecar
- Real-time screening de counterpart addresses
- Alertas automáticas para high-risk patterns

**Referencia**: Binance usa Chainalysis KYT y TRM Labs para on-chain monitoring.

---

### Transaction Pattern Detection

**Patterns Sospechosos**:

- [ ] Structuring (smurfing) - múltiples transacciones just below thresholds
- [ ] Rapid movement de funds - transferencias inmediatas sin lógica económica
- [ ] Mixing services - integración con tumblers
- [ ] Circular transactions - loops sin propósito económico
- [ ] High-risk counterparties - exchanges sin compliance

**Implementation**:

- AI-assisted anomaly detection
- Rules engine con thresholds configurables
- Machine learning para detectar nuevos patterns
- Alertas automáticas para suspicious patterns

**Referencia**: OKX TARDIS system para advanced fraud detection.

---

## OFAC Compliance Specifics

### OFAC Licensing

**When Required**:

- [ ] Si ByeBut Chain necesita procesar transacciones con jurisdicciones sancionadas bajo license específico
- [ ] Humanitarian exceptions
- [ ] Journalism/academic exceptions

**Process**:

- [ ] Application a OFAC para specific license
- [ ] Justificación detallada de need
- [ ] Compliance con términos de license
- [ ] Reporting regular a OFAC

**Mitigación**: ByeBut Chain NO operará en jurisdicciones sancionadas, eliminando need para OFAC licenses.

---

### OFAC Reporting

**When Required**:

- [ ] Hit confirmado en OFAC SDN list
- [ ] Blocked property (assets de sanctioned entity)
- [ ] Rejected transaction debido a sanctions

**Reporting Requirements**:

- [ ] Reporte dentro de 10 días business days
- [ ] Formulario OFAC específico
- [ ] Detalles completos de transaction
- [ ] Evidencia de screening process

**Implementation**:

- Workflow automatizado para OFAC reporting
- Módulo `ofac_reporting.rs` en Rust Sidecar
- Integration con legal counsel para filing

---

## Errores Históricos a Evitar

| Error                                        | Plataforma | Costo             | Lección                                 |
| -------------------------------------------- | ---------- | ----------------- | --------------------------------------- |
| Transacciones con jurisdicciones sancionadas | Binance    | $968.6M (OFAC)    | Geo-blocking robusto + screening KYC    |
| Falta de screening multi-lista               | BitMEX     | Parte de $100M    | Screening OFAC, UN, EU, HK SAR          |
| 1,667,153 violaciones OFAC                   | Binance    | $968.6M           | Screening en tiempo real desde day 1    |
| No fuzzy matching                            | Varios     | False negatives   | Fuzzy matching con Levenshtein distance |
| Falta de adverse media screening             | Varios     | Riesgo reputación | Adverse media screening complementario  |

---

## Compliance Checklist para ByeBut Chain

### Fase 1: Screening Foundation (Meses 1-3)

- [ ] Integrar proveedor de sanctions screening (ComplyAdvantage, Nectar)
- [ ] Implementar screening en onboarding (OFAC, UN, EU, HK SAR)
- [ ] Configurar GeoIP database (MaxMind)
- [ ] Implementar geo-blocking de jurisdicciones sancionadas
- [ ] VPN detection middleware
- [ ] Location vs KYC address mismatch detection

### Fase 2: Advanced Screening (Meses 3-6)

- [ ] Implementar fuzzy matching con Levenshtein distance
- [ ] Ongoing screening (daily/weekly/monthly por risk level)
- [ ] PEP screening con self-declaration
- [ ] Adverse media screening
- [ ] On-chain address screening (Chainalysis/TRM)
- [ ] Transaction pattern detection (AI-assisted)

### Fase 3: Reporting and Monitoring (Meses 6-12)

- [ ] OFAC reporting workflow automatizado
- [ ] False positive rate tracking
- [ ] Threshold tuning basado en accuracy
- [ ] Sanctions specialist team (2-3 analysts)
- [ ] Annual sanctions risk assessment
- [ ] Third-party audit de sanctions program

---

## Integración Tecnológica

### Módulos Rust Sidecar

- `sanctions_screening.rs` - Screening multi-lista con fuzzy matching
- `geoip_firewall.rs` - Geo-blocking y VPN detection
- `on_chain_monitoring.rs` - On-chain address screening
- `ofac_reporting.rs` - OFAC reporting workflow
- `adverse_media_screening.rs` - NLP analysis de news/media

### Proveedores Recomendados

- **Sanctions Screening**: ComplyAdvantage, Nectar, LexisNexis
- **GeoIP**: MaxMind, IP2Location, ipinfo.io
- **Blockchain Analytics**: Chainalysis KYT, TRM Labs, Elliptic
- **Adverse Media**: LexisNexis, Factiva, Dow Jones

---

## Recursos y Referencias

### Regulación Oficial

- OFAC: https://ofac.treasury.gov/
- UN Sanctions: https://www.un.org/securitycouncil/sanctions/
- EU Sanctions: https://sanctionsmap.eu/
- HKMA Sanctions: https://www.hkma.gov.hk/

### Casos de Estudio

- Binance OFAC Settlement: https://ofac.treasury.gov/recent-actions/20231121
- Kraken Sanctions Compliance: https://blog.kraken.com/news/strengthening-sanctions-compliance
- OKX Sanctions Controls: https://www.okx.com/en-us/learn/okx-commitment-to-compliance

---

## Próximos Pasos para ByeBut Chain

1. **Integrar proveedor sanctions screening** - Mes 1-2
2. **Implementar geo-blocking de jurisdicciones sancionadas** - Mes 2-3
3. **Screening en onboarding** - Mes 3-4
4. **Fuzzy matching algorithm** - Mes 4-5
5. **VPN detection** - Mes 5-6
6. **On-chain address screening** - Mes 6-8
7. **OFAC reporting workflow** - Mes 8-10

---

**IP Status**: CONFIDENTIAL — Trade Secret
