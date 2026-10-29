# VASP Licensing Checklist - ByeBut Chain

**Fecha de creación**: 2026-10-20
**Basado en**: Análisis de Binance, OKX, Kraken, BitMEX
**Estado**: Draft para implementación

---

## Resumen Ejecutivo

Este documento consolida los requisitos de licencias VASP (Virtual Asset Service Provider) identificados en los análisis competitivos. El error más costoso documentado es la operación sin licencias apropiadas, resultando en multas de $84M (OKX 2024), $100M (BitMEX), y contribuyendo a $4.3B total (Binance). ByeBut Chain debe obtener licencias en CADA jurisdicción objetivo antes de operar.

---

## Jurisdicciones Prioritarias para Licensing

### Tier 1 (Launch Initial - 12-18 meses)

| Jurisdicción               | Licencia Requerida                | Autoridad     | Estimación Costo | Timeline    |
| -------------------------- | --------------------------------- | ------------- | ---------------- | ----------- |
| **Dubai (VARA)**           | VASP License                      | VARA          | $50K-$100K       | 6-9 meses   |
| **Singapur (MAS)**         | Major Payment Institution License | MAS           | $100K-$200K      | 12-18 meses |
| **Malta (MFSA)**           | VASP License (Class 4)            | MFSA          | €25K-€50K        | 6-9 meses   |
| **Francia (AMF)**          | DASP Registration                 | AMF           | €10K-€30K        | 3-6 meses   |
| **España (Bank of Spain)** | VASP Registration                 | Bank of Spain | €5K-€15K         | 3-6 meses   |

### Tier 2 (Expansión - 18-36 meses)

| Jurisdicción     | Licencia Requerida   | Autoridad    | Referencia     |
| ---------------- | -------------------- | ------------ | -------------- |
| Italia           | OAM Registration     | OAM          | Binance obtuvo |
| Polonia          | KNF License          | KNF          | Binance obtuvo |
| Lituania         | FCIS License         | FCIS         | Binance obtuvo |
| Suecia           | FI Registration      | FI           | Binance obtuvo |
| Abu Dhabi (ADGM) | FSRA License         | FSRA         | Binance obtuvo |
| Bahrain          | CBB License          | Central Bank | Binance obtuvo |
| Japón            | JFSA Registration    | JFSA         | Binance obtuvo |
| Australia        | AUSTRAC Registration | AUSTRAC      | Binance obtuvo |
| India            | FIU Registration     | FIU-IND      | Binance obtuvo |
| Brasil           | CVM/Central Bank     | CVM/BACEN    | Binance obtuvo |
| Argentina        | CNV Registration     | CNV          | Binance obtuvo |
| Tailandia        | SEC License          | SEC          | Binance obtuvo |

### Jurisdicciones RESTRINGIDAS (Sin Operación)

- Afganistán, Bangladesh, Canadá, Cuba, El Salvador, Francia (territorios), Hong Kong, Irán, India, Japón, Malasia, Nepal, Nigeria, Corea del Norte, Siria, Crimea/Donetsk/Luhansk (Ucrania), EE.UU. y territorios, Uzbekistán
- **Nota**: OKX bloquea estas jurisdicciones completamente. ByeBut Chain debe implementar geo-blocking similar.

---

## Requisitos por Tipo de Licencia

### Money Service Business (MSB) - EE.UU.

**Referencia**: OKX US (NMLS ID: 1767779), Binance.US

**Requisitos**:

- [ ] Registro federal con FinCEN como MSB
- [ ] Licencia Money Transmitter estatal en CADA estado donde opera
- [ ] Programa AML efectivo conforme BSA
- [ ] KYC obligatorio para todos los usuarios
- [ ] Filing de SARs a FinCEN
- [ ] Designación de Compliance Officer
- [ ] Independent testing de programa AML

**Costo estimado**: $500K-$1M por jurisdicción (legal + fees + compliance setup)

---

### VASP License - Europa (MiCA Framework)

**Referencia**: Binance (21 licencias globales), OKX Europe

**Requisitos MiCA**:

- [ ] Capital mínimo: €350,000 para custodia, €125,000 para no-custodia
- [ ] Seguro de responsabilidad profesional mínimo
- [ ] Policies y procedimientos AML/CFT
- [ ] Sistema de gestión de riesgos
- [ ] Safeguarding de activos de clientes (segregación)
- [ ] Controles internos efectivos
- [ ] Due diligence de terceros
- [ ] Procedimientos de quejas y resolución
- [ ] Business continuity plan
- [ ] Auditoría anual de estados financieros

**Costo estimado**: €50K-€150K por licencia + ongoing compliance costs

---

### Payment Institution License - Singapur (MAS)

**Referencia**: Binance obtuvo licencia similar

**Requisitos**:

- [ ] Capital base mínimo: SGD 250,000 (Major Payment Institution)
- [ ] SGD 100,000 en safeguards para e-money issuance
- [ ] Compliance Officer designado
- [ ] Sistema de gestión de riesgos robusto
- [ ] Controles internos efectivos
- [ ] Auditoría anual
- [ ] Business continuity plan
- [ ] Security measures para sistemas críticos

**Costo estimado**: SGD 100K-200K + ongoing compliance

---

## Checklist de Preparación para Licensing

### Fase 1: Due Diligence Pre-Licensing (Meses 1-3)

- [ ] Identificar jurisdicciones objetivo basado en market fit
- [ ] Contratar counsel local en cada jurisdicción
- [ ] Realizar gap analysis de compliance vs requisitos locales
- [ ] Definir estructura legal (entidades separadas por región)
- [ ] Establecer budget de licensing ($2M-$5M para Tier 1)
- [ ] Crear roadmap de licensing con milestones

### Fase 2: Implementación de Compliance (Meses 4-9)

- [ ] Implementar KYC obligatorio universal
- [ ] Establecer programa AML/CFT enterprise-wide
- [ ] Implementar screening de sanciones multi-lista
- [ ] Crear políticas y procedimientos documentados
- [ ] Designar CCO y MLRO
- [ ] Implementar sistema de monitoreo de transacciones
- [ ] Establecer procesos SAR/STR filing
- [ ] Implementar segregación de fondos de clientes
- [ ] Configurar geo-blocking por jurisdicción

### Fase 3: Aplicación de Licencias (Meses 6-18)

- [ ] Preparar application packages por jurisdicción
- [ ] Someter aplicaciones con counsel local
- [ ] Responder queries de reguladores
- [ ] Completar due diligence regulatorio
- [ ] Obtener aprobaciones formales
- [ ] Implementar condiciones específicas de licencia

### Fase 4: Post-Licensing (Ongoing)

- [ ] Mantener compliance con ongoing obligations
- [ ] Reportes periódicos a reguladores
- [ ] Auditorías externas regulares
- [ ] Actualización de políticas según cambios regulatorios
- [ ] Renovación de licencias según

---

## Errores Históricos a Evitar

| Error                                         | Plataforma | Costo                | Lección                                         |
| --------------------------------------------- | ---------- | -------------------- | ----------------------------------------------- |
| Operación sin licencia MSB en EE.UU.          | OKX        | $84M + $421M fees    | Obtener licencias ANTES de operar               |
| Operación como FCM no registrado              | Binance    | $2.7B (CFTC)         | Clarificar clasificación regulatoria            |
| Operación sin licencia Money Transmitter      | BitMEX     | $100M                | Licencias en CADA jurisdicción                  |
| Usuarios US en plataforma global sin licencia | OKX        | Parte de $505M total | Geo-blocking estricto + separación de entidades |

---

## Estructura Legal Recomendada para ByeBut Chain

### Entidades Separadas por Región

```
ByeBut Global Foundation (Suiza/Panamá) - IP y roadmap
├── ByeBut Europe Limited (Malta) - Operaciones UE
├── ByeBut MENA FZE (UAE/Dubai) - Operaciones Medio Oriente
├── ByeBut Asia Pte Ltd (Singapur) - Operaciones Asia
├── ByeBut LatAm LLC (Delaware) - Operaciones LatAm (sin EE.UU.)
└── ByeBut Holdings Inc (Delaware) - Holding corporativo
```

**Rationale**: OKX usa estructura similar (OKX Europe, OKX US, OKX Australia, OKX Bahamas, OKX Middle East). Esto permite compliance local específico y firewalls regulatorios.

---

## Recursos y Referencias

### Reguladores Globales

- **FATF**: https://www.fatf-gafi.org/ (Virtual Assets Guidance)
- **IOSCO**: https://www.iosco.org/ (Principles for Financial Benchmarks)
- **VARA**: https://www.varadubai.ae/ (Dubai Virtual Asset Regulatory Authority)
- **MAS**: https://www.mas.gov.sg/ (Monetary Authority of Singapore)
- **MiCA**: https://digital-strategy.ec.europa.eu/en/policies/markets-crypto-assets (UE Regulation)

### Casos de Estudio

- Binance Licenses: https://www.binance.com/en/legal/licenses
- OKX Commitment to Compliance: https://www.okx.com/en-us/learn/okx-commitment-to-compliance
- Kraken Licensing: https://support.kraken.com/articles/where-is-kraken-licensed-or-regulated

---

## Próximos Pasos para ByeBut Chain

1. **Contratar legal counsel internacional** para 3-5 jurisdicciones objetivo (Dubai, Singapur, Malta, Francia, España)
2. **Crear budget de licensing** de $2M-$5M para primeras 3-5 licencias
3. **Implementar compliance baseline** (KYC, AML/CFT, sanctions screening) antes de aplicar
4. **Establecer estructura legal** con entidades separadas por región
5. **Iniciar proceso de licensing** 12-18 meses antes de launch previsto en cada jurisdicción

---

**IP Status**: CONFIDENTIAL — Trade Secret
