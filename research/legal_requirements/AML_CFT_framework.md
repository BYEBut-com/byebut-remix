# AML/CFT Framework - ByeBut Chain

**Fecha de creación**: 2026-10-20
**Basado en**: Análisis de Binance, OKX, Kraken, BitMEX
**Estado**: Draft para implementación

---

## Resumen Ejecutivo

Este documento consolida el framework de Anti-Money Laundering (AML) y Counter-Financing of Terrorism (CFT) basado en mejores prácticas de Binance ($200M anual en compliance, 650 profesionales), OKX (500+ compliance staff), Kraken (framework de tres componentes), y lecciones de errores de BitMEX ($100M multa por fallas AML). ByeBut Chain debe implementar enterprise-wide AML/CFT desde day 1.

---

## Framework de Tres Componentes (Kraken Standard)

### Componente 1: Customer Identification Program (CIP)

**Requisitos FATF**:

- [ ] Verificación de identidad obligatoria para TODOS los clientes
- [ ] Documento gubernamental válido (pasaporte, ID nacional, licencia de conducir)
- [ ] Selfie/photo verification con liveness detection
- [ ] Prueba de dirección (utility bill, bank statement)
- [ ] Para entidades: identificación de beneficial owners (≥25% ownership)
- [ ] Screen contra listas de sanciones, PEPs, adverse media

**Niveles de Verificación**:

```
Tier 1 (Basic): Email + phone verification
Tier 2 (Intermediate): ID document + selfie + address proof
Tier 3 (Advanced): Source of funds + source of wealth documentation
Tier 4 (Institutional): Enhanced due diligence + UBO verification + legal opinion
```

**Implementación ByeBut Chain**:

- Integrar con proveedores KYC (Onfido, Jumio, Sumsub)
- Nivel mínimo: Tier 2 para cualquier transacción
- Tier 1 solo para exploración de plataforma (sin trading)
- Tier 3 para transacciones >$10,000 EUR
- Tier 4 para clientes institucionales

---

### Componente 2: Customer Due Diligence (CDD)

**Risk-Based Approach**:

- [ ] Customer Risk Rating (CRR) scoring system
- [ ] Factors: jurisdicción, industria, volumen de transacciones, tipo de cliente
- [ ] Categorías: Low, Medium, High, Prohibited

**Categorías de Riesgo**:

| Categoría       | Factores                                                                          | Due Diligence Requerido         |
| --------------- | --------------------------------------------------------------------------------- | ------------------------------- |
| **Low Risk**    | Residentes en low-risk jurisdictions, volumen bajo <€1,000/mes, individuos no-PEP | Standard CDD                    |
| **Medium Risk** | Jurisdicciones medium-risk, volumen €1,000-€10,000/mes, industries no-high-risk   | Enhanced CDD leve               |
| **High Risk**   | Jurisdicciones high-risk, volumen >€10,000/mes, PEPs, high-risk industries        | Enhanced CDD completo + SOW/SOF |
| **Prohibited**  | Jurisdicciones sancionadas, entidades en OFAC SDN list                            | Rechazo automático              |

**Enhanced Due Diligence (EDD) para High-Risk**:

- [ ] Source of Wealth (SOW) documentation
- [ ] Source of Funds (SOF) documentation
- [ ] PEP screening con self-declaration
- [ ] Senior management approval
- [ ] Ongoing monitoring incrementado (diario vs semanal)

**Source of Wealth Documentation** (Referencia Kraken):

- Ingresos: payslips, tax returns, employment contracts
- Ahorros: bank statements mostrando accumulation over time
- Inversiones: portfolio statements, dividend records
- Propiedades: property deeds, valuation reports
- Herencia: wills, probate documents

**Source of Funds Documentation** (Referencia Kraken):

- Bank statements mostrando origen de funds
- Crypto exchange withdrawal records
- Proof of sale de assets
- Gift letters con donor KYC

**Umbrales SOW/SOF** (basado en Kraken):

- Francia: >€100,000 requiere SOW/SOF
- Polonia: >€50,000 EUR requiere SOW/SOF
- ByeBut Chain: >$50,000 USD o equivalente requiere SOW/SOF

---

### Componente 3: Ongoing Monitoring

**Monitoreo de Transacciones**:

- [ ] Sistema KYT (Know Your Transaction) en tiempo real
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

**Filing de SAR/STR**:

- [ ] Suspicious Activity Reports (SAR) para EE.UU. (FinCEN)
- [ ] Suspicious Transaction Reports (STR) para otras jurisdicciones
- [ ] Timeline: 30 días desde detección para SAR filing
- [ ] Threshold: >$5,000 USD para transacciones sospechosas
- [ ] Integration con APIs de reguladores locales cuando disponible

**Periodic Customer Reviews**:

- [ ] Revisión periódica basada en risk rating
- [ ] Low risk: revisión anual
- [ ] Medium risk: revisión semestral
- [ ] High risk: revisión trimestral
- [ ] Trigger events: cambio de comportamiento, aumento de volumen, cambio de jurisdicción

---

## Enterprise-Wide Risk Assessment (EWRA)

**Requisito**: Evaluación anual obligatoria (Referencia Binance - implementado Nov 2022)

**Componentes de EWRA**:

- [ ] AML/CFT risk assessment
- [ ] Sanctions risk assessment
- [ ] Anti-bribery/corruption risk assessment
- [ ] ESG risk assessment
- [ ] Cybersecurity risk assessment
- [ ] Third-party risk assessment

**Metodología**:

- [ ] Horizon scanning usando AI/GenAI para cambios regulatorios
- [ ] Typology research de scams/frauds emergentes
- [ ] Análisis de cambios en business model
- [ ] Evaluation de new products vs AML/CFT requirements
- [ ] Gap analysis vs FATF recommendations

**Implementación ByeBut Chain**:

- Módulo `risk_assessment_engine.rs` en Rust Sidecar
- Base de datos de typologies de scams/frauds
- Reports para board oversight
- Integration con regulatory update feeds

---

## Sanctions Screening

**Listas de Sanciones** (Referencia Binance, OKX, Kraken):

- [ ] OFAC SDN List (EE.UU.)
- [ ] UN Security Council Consolidated List
- [ ] EU Consolidated List of Sanctions
- [ ] HK SAR Gazette (Hong Kong)
- [ ] Listas regionales adicionales (UK, Canada, Australia)

**Screening Process**:

- [ ] Screening en onboarding (KYC)
- [ ] Screening continuo (daily/weekly updates)
- [ ] Fuzzy matching usando Levenshtein distance
- [ ] Review manual de potential matches
- [ ] False positive rate tracking
- [ ] Audit logs para regulatorias

**GeoIP Firewalls**:

- [ ] Bloqueo de IPs desde jurisdicciones sancionadas
- [ ] VPN detection con non-blocking de legítimo uso
- [ ] Verificación de location vs KYC address
- [ ] Alertas para location mismatches

---

## Five Pillars Framework (Binance Standard)

**Referencia**: Binance transformó su compliance con five pillars framework post-$4.3B settlement

### Pillar 1: Governance

- [ ] Board oversight de compliance
- [ ] Chief Compliance Officer (CCO) reporting directo a CEO/Board
- [ ] Compliance committee con senior leadership
- [ ] Policies y procedimientos documentados
- [ ] Accountability framework

### Pillar 2: Risk Assessment

- [ ] Enterprise-Wide Risk Assessment anual
- [ ] Product-level risk assessments
- [ ] Jurisdiction-specific risk assessments
- [ ] Third-party risk assessments
- [ ] Emerging risk identification

### Pillar 3: Controls

- [ ] KYC/CDD/EDD procedures
- [ ] Transaction monitoring (KYT)
- [ ] Sanctions screening
- [ ] Travel Rule implementation
- [ ] Segregation de customer funds

### Pillar 4: Testing

- [ ] CMAT (Compliance Monitoring Assurance Testing)
- [ ] Independent testing de controles
- [ ] Scenario-based testing
- [ ] Gap analysis vs regulatory requirements
- [ ] Remediation plans

### Pillar 5: Training

- [ ] Mandatory compliance training para todos los empleados
- [ ] Role-specific training (AML, KYC, sanctions)
- [ ] Annual refresh training
- [ ] New hire onboarding training
- [ ] Testing de knowledge retention

---

## Three Lines of Defense (Kraken Standard)

**Line 1: Business Units**

- Owners de riesgo operational
- Implementan controles en daily operations
- First responders a issues

**Line 2: Compliance/Risk**

- Oversight y monitoring
- Policy development
- Second-level review de issues
- Reporting a senior management

**Line 3: Internal Audit**

- Independent assurance
- Audit de compliance program
- Reporting a Board/Audit Committee
- External audit coordination

---

## Recursos y Team Structure

**Team Size Referencia**:

- Binance: 650 compliance professionals, $200M annual spending
- OKX: 500+ compliance staff (120 legal, 475 compliance)
- Kraken: Escala no especificada pero madura

**ByeBut Chain Recommendation (Year 1)**:

- [ ] Chief Compliance Officer (CCO)
- [ ] Money Laundering Reporting Officer (MLRO)
- [ ] AML Investigations Lead (2-3 analysts)
- [ ] Transaction Monitoring Lead (2-3 analysts)
- [ ] KYC Operations Lead (3-5 staff)
- [ ] Sanctions Counsel (1-2 lawyers)
- [ ] Training Manager (1 staff)
- [ ] Total: 10-15 professionals Year 1
- [ ] Budget: $5M-$10M Year 1

**ByeBut Chain Recommendation (Year 2-3)**:

- Escalar a 30-50 professionals
- Expandir a regional MLROs
- Añadir Trade Compliance
- Añadir Market Surveillance
- Budget: $15M-$25M anual

---

## Errores Históricos a Evitar

| Error                                         | Plataforma | Costo               | Lección                              |
| --------------------------------------------- | ---------- | ------------------- | ------------------------------------ |
| Falta de reporte de transacciones sospechosas | Binance    | $3.4B (FinCEN)      | Implementar KYT desde day 1          |
| No implementó programa AML efectivo           | BitMEX     | Parte de $100M      | Enterprise-wide AML desde inicio     |
| Falta de enterprise-wide risk assessment      | Binance    | Contribuyó a $4.3B  | EWRA anual obligatorio               |
| Insuficiente personal de compliance           | Binance    | Contribuyó a multas | Contratar senior team desde day 1    |
| Screening de sanciones insuficiente           | BitMEX     | Parte de $100M      | Screening multi-lista en tiempo real |

---

## Integración Tecnológica

**Proveedores Recomendados**:

- **KYC**: Onfido, Jumio, Sumsub, Trulioo
- **Blockchain Analytics**: Chainalysis KYT, TRM Labs, Elliptic
- **Sanctions Screening**: ComplyAdvantage, Nectar, LexisNexis
- **Transaction Monitoring**: Feedzai, FICO, SAS

**Módulos Rust Sidecar**:

- `kyc_verification_engine.rs` - Integración con proveedores KYC
- `aml_monitoring_engine.rs` - Monitoreo de transacciones
- `sanctions_screening.rs` - Screening multi-lista
- `risk_assessment_engine.rs` - EWRA y risk scoring
- `sar_filing_workflow.rs` - Filing automatizado de SAR/STR

---

## Próximos Pasos para ByeBut Chain

1. **Implementar three-component KYC framework** (CIP, CDD, Ongoing Monitoring) - 6-9 meses
2. **Integrar blockchain analytics** (Chainalysis/TRM) - 3-6 meses
3. **Establecer sanctions screening multi-lista** - 3-6 meses
4. **Contratar compliance team senior** (10-15 profesionales) - 6-12 meses
5. **Realizar primer EWRA** - Mes 12 y luego anual
6. **Implementar Five Pillars framework** - 12-18 meses
7. **Obtener certificaciones ISO 27001** - 12-18 meses

---

**IP Status**: CONFIDENTIAL — Trade Secret
