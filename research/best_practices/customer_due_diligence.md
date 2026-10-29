# Customer Due Diligence - ByeBut Chain

**Fecha de creación**: 2026-10-20
**Basado en**: Análisis de Kraken (CIP, CDD, EDD framework), Binance (KYC obligatorio), OKX (tiered KYC)
**Estándares**: FATF Recommendations, AML/CFT Best Practices
**Estado**: Draft para implementación

---

## Resumen Ejecutivo

Kraken implementa un framework de KYC extremadamente robusto con tres componentes: Customer Identification Program (CIP), Customer Due Diligence (CDD), y Ongoing Monitoring. Binance transformó su compliance post-$4.3B settlement con KYC obligatorio para todos los usuarios. OKX usa sistema tiered de KYC/KYB/EDD con continuous monitoring. ByeBut Chain debe implementar due diligence enterprise-class desde day 1, con verificación de Source of Wealth (SOW) y Source of Funds (SOF) para high-risk customers, y PEP screening obligatorio.

---

## Customer Identification Program (CIP)

### Verificación de Identidad Obligatoria

**Requisitos FATF**:

- [ ] Verificación de identidad obligatoria para TODOS los clientes
- [ ] Documento gubernamental válido (pasaporte, ID nacional, licencia de conducir)
- [ ] Selfie/photo verification con liveness detection
- [ ] Prueba de dirección (utility bill, bank statement)
- [ ] Para entidades: identificación de beneficial owners (≥25% ownership)
- [ ] Screen contra listas de sanciones, PEPs, adverse media

**Niveles de Verificación ByeBut Chain**:

**Tier 1 (Basic)**:

- Email + phone verification
- Exploración de plataforma (sin trading)
- Duration: 30 días, luego requiere upgrade

**Tier 2 (Intermediate - Mínimo para transacciones)**:

- ID document (pasaporte, ID nacional)
- Selfie con liveness detection
- Proof of address (utility bill, bank statement)
- Duration: Ilimitado

**Tier 3 (Advanced)**:

- Source of funds documentation
- Source of wealth documentation
- Para transacciones >$50,000 USD o equivalente

**Tier 4 (Institutional)**:

- Enhanced due diligence completo
- UBO verification (todos los beneficial owners)
- Legal opinion para entidad
- Corporate documentation (articles of incorporation, etc.)

**Implementación ByeBut Chain**:

- Tier 2 mínimo para cualquier transacción
- Tier 1 solo para exploración (sin staking, sin trading)
- Tier 3 para transacciones >$50,000 USD
- Tier 4 para clientes institucionales

---

## Customer Due Diligence (CDD)

### Risk-Based Approach

**Customer Risk Rating (CRR) Scoring System**:

**Factors**:

- Jurisdicción (low-risk, medium-risk, high-risk, sanctioned)
- Tipo de cliente (individual, corporate, PEP)
- Volumen de transacciones
- Industria (high-risk industries: gambling, crypto, real estate)
- Source of funds/wealth clarity

**Categorías de Riesgo**:

| Categoría       | Factors                                                                           | Due Diligence Requerido         |
| --------------- | --------------------------------------------------------------------------------- | ------------------------------- |
| **Low Risk**    | Residentes en low-risk jurisdictions, volumen bajo <€1,000/mes, individuos no-PEP | Standard CDD                    |
| **Medium Risk** | Jurisdicciones medium-risk, volumen €1,000-€10,000/mes, industries no-high-risk   | Enhanced CDD leve               |
| **High Risk**   | Jurisdicciones high-risk, volumen >€10,000/mes, PEPs, high-risk industries        | Enhanced CDD completo + SOW/SOF |
| **Prohibited**  | Jurisdicciones sancionadas, entidades en OFAC SDN list                            | Rechazo automático              |

**Scoring Algorithm**:

```rust
fn calculate_risk_score(customer: &Customer) -> RiskScore {
    let jurisdiction_score = match customer.jurisdiction {
        Jurisdiction::LowRisk => 10,
        Jurisdiction::MediumRisk => 30,
        Jurisdiction::HighRisk => 70,
        Jurisdiction::Sanctioned => 100,
    };

    let volume_score = match customer.monthly_volume {
        v if v < 1000 => 10,
        v if v < 10000 => 30,
        _ => 70,
    };

    let pep_score = if customer.is_pep { 50 } else { 0 };

    let total_score = jurisdiction_score + volume_score + pep_score;

    match total_score {
        s if s < 30 => RiskScore::Low,
        s if s < 60 => RiskScore::Medium,
        s if s < 100 => RiskScore::High,
        _ => RiskScore::Prohibited,
    }
}
```

---

## Enhanced Due Diligence (EDD)

### Requisitos para High-Risk Customers

**Source of Wealth (SOW) Documentation**:

**Definition**: Documentación que demuestra cómo el cliente acumuló su riqueza a lo largo del tiempo.

**Documentos Aceptables**:

- Ingresos: payslips, tax returns, employment contracts
- Ahorros: bank statements mostrando accumulation over time
- Inversiones: portfolio statements, dividend records
- Propiedades: property deeds, valuation reports
- Herencia: wills, probate documents
- Business ownership: company accounts, shareholder agreements

**Referencia Kraken**: Kraken requiere SOW documentation para high-risk customers y balances altos.

---

**Source of Funds (SOF) Documentation**:

**Definition**: Documentación que demuestra el origen legítimo de fondos para transacciones específicas.

**Documentos Aceptables**:

- Bank statements mostrando origen de funds
- Crypto exchange withdrawal records
- Proof of sale de assets
- Gift letters con donor KYC
- Inheritance documentation

**Referencia Kraken**: Kraken requiere SOF documentation para transacciones específicas.

---

**Umbrales SOW/SOF**:

| Jurisdicción | Threshold                  | Referencia          |
| ------------ | -------------------------- | ------------------- |
| Francia      | >€100,000                  | Kraken              |
| Polonia      | >€50,000                   | Kraken              |
| ByeBut Chain | >$50,000 USD o equivalente | Alineado con Kraken |

---

### PEP (Politically Exposed Persons) Screening

**Definition**: Individuos con funciones públicas prominentes o familiares cercanos.

**PEP Categories** (FATF alignment):

- Heads of state, government ministers
- Senior executives de state-owned enterprises
- Diplomatic officials
- Political party leaders
- Judicial officials
- Military officials
- Family members y close associates

**Screening Process**:

- [ ] Self-declaration process en KYC
- [ ] Screening contra PEP databases
- [ ] Enhanced due diligence para PEPs
- [ ] Senior management approval para PEP accounts
- [ ] Ongoing monitoring incrementado (diario vs semanal)

**Referencia Kraken**: PEP screening obligatorio para todos los applicants y UBOs.

---

## Ongoing Monitoring

### Monitoreo Contino de Transacciones

**KYT (Know Your Transaction) System**:

- [ ] Sistema en tiempo real de monitoreo de transacciones
- [ ] Integración con Chainalysis KYT o TRM Labs
- [ ] Reglas de detección de patrones sospechosos
- [ ] AI-assisted anomaly detection
- [ ] Alertas automáticas para high-risk patterns

**Patrones Sospechosos a Detectar**:

- Structuring (smurfing) - transacciones múltiples just below reporting thresholds
- Rapid movement de funds - transferencias inmediatas sin lógica económica
- Mixing services - integración con tumblers/mixers
- Jurisdicciones sancionadas - transacciones con Irán, Corea del Norte, Siria, Crimea
- High-risk counterparties - exchanges sin compliance, darknet markets
- Unusual volume - picos inexplicables en volumen
- Circular transactions - loops que no tienen propósito económico

**Referencia Binance**: Binance integró Chainalysis KYT y TRM Labs post-$4.3B settlement.

---

### Periodic Customer Reviews

**Frequency por Risk Level**:

- Low risk: revisión anual
- Medium risk: revisión semestral
- High risk: revisión trimestral

**Trigger Events**:

- Cambio de comportamiento transaccional
- Aumento significativo de volumen
- Cambio de jurisdicción
- Nuevas screenings de sanciones/PEP
- Request de features adicionales

**Review Process**:

- [ ] Re-evaluación de risk score
- [ ] Updated screening contra sanciones/PEP
- [ ] Review de transaction patterns
- [ ] Request de SOW/SOF adicional si necesario
- [ ] Decision: maintain, upgrade EDD, or terminate

---

## Corporate Due Diligence (KYB)

### Know Your Business

**Para Entidades Legales**:

**Requisitos**:

- [ ] Verificación de entidad legal (registration number, jurisdiction)
- [ ] Identificación de beneficial owners (≥25% ownership)
- [ ] Screening de beneficial owners contra sanciones/PEP
- [ ] Corporate documentation (articles of incorporation, bylaws)
- [ ] Authorization de signatories
- [ ] Business purpose verification

**UBO (Ultimate Beneficial Owner) Identification**:

- [ ] Identificar todos los individuals con ≥25% ownership
- [ ] Screening de cada UBO contra sanciones/PEP
- [ ] Enhanced due diligence para UBOs high-risk
- [ ] Ongoing monitoring de UBO changes

**Referencia Binance**: Binance requiere beneficial owners verification para entidades.

---

## Integración Tecnológica

### Módulos Rust Sidecar

- `kyc_verification_engine.rs` - Integración con proveedores KYC (Onfido, Jumio, Sumsub)
- `customer_risk_scoring.rs` - CRR scoring algorithm
- `sow_sof_verification.rs` - Source of Wealth/Funds document verification
- `pep_screening.rs` - PEP screening y monitoring
- `kyt_monitoring.rs` - Know Your Transaction en tiempo real
- `periodic_review_scheduler.rs` - Scheduled customer reviews

### Proveedores Recomendados

- **KYC**: Onfido, Jumio, Sumsub, Trulioo
- **Blockchain Analytics**: Chainalysis KYT, TRM Labs, Elliptic
- **PEP Screening**: ComplyAdvantage, Nectar, LexisNexis
- **Document Verification**: Onfido, Jumio, IDnow

---

## Compliance Checklist para ByeBut Chain

### Fase 1: KYC Foundation (Meses 1-3)

- [ ] Integrar proveedor KYC (Onfido, Jumio, Sumsub)
- [ ] Implementar Tier 1-4 verification levels
- [ ] CIP con documento ID + selfie + proof of address
- [ ] Screening contra sanciones/PEP en onboarding
- [ ] CRR scoring system
- [ ] Módulo `kyc_verification_engine.rs`

### Fase 2: Enhanced Due Diligence (Meses 3-6)

- [ ] SOW/SOF documentation workflow
- [ ] PEP screening y self-declaration
- [ ] KYB para entidades (UBO identification)
- [ ] Threshold de $50,000 USD para SOW/SOF
- [ ] Módulo `sow_sof_verification.rs`
- [ ] Módulo `pep_screening.rs`

### Fase 3: Ongoing Monitoring (Meses 6-12)

- [ ] KYT integration (Chainalysis/TRM)
- [ ] Transaction pattern detection
- [ ] Periodic customer reviews (annual/semi-annual/quarterly)
- [ ] Trigger events monitoring
- [ ] Módulo `kyt_monitoring.rs`
- [ ] Módulo `periodic_review_scheduler.rs`

---

## Errores Históricos a Evitar

| Error                                     | Plataforma         | Costo               | Lección                              |
| ----------------------------------------- | ------------------ | ------------------- | ------------------------------------ |
| Falta de KYC para usuarios de alto riesgo | Binance            | Parte de $4.3B      | KYC obligatorio desde day 1          |
| Screening de sanciones insuficiente       | BitMEX             | Parte de $100M      | Screening multi-lista en tiempo real |
| Falta de EDD para PEPs                    | Kraken (histórico) | Riesgo reputación   | PEP screening obligatorio            |
| Documentación SOW/SOF insuficiente        | Kraken (histórico) | Multas regulatorias | Umbrales claros para SOW/SOF         |
| Monitoreo de transacciones básico         | Varios             | Riesgo regulatorio  | KYT con AI-assisted detection        |

---

## Recursos y Referencias

### Regulación

- FATF Recommendations: https://www.fatf-gafi.org/
- FATF Virtual Assets Guidance: https://www.fatf-gafi.org/publications/virtual-assets/

### Casos de Estudio

- Kraken KYC Requirements: https://support.kraken.com/articles/201352206-verification-level-requirements
- Binance KYC Requirements: https://www.binance.info/en/support/faq/detail/360027287111
- OKX KYC/KYB: https://www.okx.com/en-us/learn/okx-commitment-to-compliance

---

## Próximos Pasos para ByeBut Chain

1. **Integrar proveedor KYC** - Mes 1-2
2. **Implementar Tier 1-4 verification** - Mes 2-3
3. **CRR scoring system** - Mes 3-4
4. **SOW/SOF workflow** - Mes 4-5
5. **PEP screening** - Mes 5-6
6. **KYT integration** - Mes 6-8
7. **Periodic reviews** - Mes 8-10

---

**IP Status**: CONFIDENTIAL — Trade Secret
