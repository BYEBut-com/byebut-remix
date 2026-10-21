# OKX - Análisis Competitivo

**Fecha de investigación**: 2026-10-20
**Investigador**: Subagente Rust (Explore Mode)
**Estado**: Complete

---

## Resumen Ejecutivo

OKX se posiciona como líder en seguridad y compliance en el ecosistema de criptoactivos, con un enfoque proactivo en certificaciones internacionales y monitoreo continuo. La plataforma ha obtenido certificaciones ISO/IEC 27001:2022, ISO/IEC 27017, ISO/IEC 27018 y CSA STAR Level 1, auditadas independientemente por BSI Group. Su programa de compliance de 3 capas (CIP, CDD, monitoreo continuo) se complementa con herramientas de IA avanzadas como SkyNet, TARDIS y EagleEye para detección de fraudes. El equipo de compliance global supera los 500 profesionales, incluyendo 120 legales y 475 especialistas en compliance. OKX ha implementado un sistema de Proof of Reserves open-source utilizando zk-STARK y Merkle Sum Trees, auditado mensualmente por Hacken. Sin embargo, la empresa enfrentó un caso de compliance en 2024 con una multa de $84M + $421M en fees forfeited por operar sin licencia como money transmitter en EE.UU. durante un periodo histórico, lo que demuestra la importancia crítica de obtener licencias VASP en cada jurisdicción antes de operar.

OKX mantiene una lista restrictiva de jurisdicciones que incluye Afganistán, Canadá, Cuba, Hong Kong, Irán, India, Japón, Malasia, Nepal, Corea del Norte, Siria, regiones de Ucrania (Crimea, Donetsk, Luhansk), EE.UU. y territorios, y Uzbekistán, con restricciones adicionales específicas por producto en Australia, Bahamas, Brasil, Eritrea, Rusia, Singapur, Corea del Sur y Reino Unido. Su Security Fund (Insurance Fund) es un pool segregado de miles de millones de dólares diseñado para mitigar riesgo de contraparte en trading apalancado, con mecanismo de Auto-Deleveraging (ADL) como último recurso. La estrategia de compliance de OKX se basa en el principio "WE Before Me", con estructura híbrida de equipos regionales para expertise local y equipos centralizados para frameworks globales.

---

## Requisitos Legales Identificados

### Certificaciones ISO

- [ ] **ISO/IEC 27001:2022** - Estándar internacional para sistemas de gestión de seguridad de la información (ISMS). Auditado por BSI Group. Requiere implementación de controles de seguridad, políticas y procedimientos para salvaguardar datos y activos.
- [ ] **ISO/IEC 27017** - Certificación para controles de seguridad en la nube. Valida controles de acceso cloud, monitoreo, responsabilidades operacionales y operación segura de workloads cloud. Obtenida el 14 de abril de 2026.
- [ ] **ISO/IEC 27018** - Certificación para protección de PII (Personally Identifiable Information) en la nube. Establece prácticas internacionalmente reconocidas para recolección, gestión, protección y divulgación de datos personales. Obtenida el 14 de abril de 2026.

### Certificaciones Cloud Security

- [ ] **CSA STAR Level 1** - Self-assessment basado en Cloud Controls Matrix (CCM) de Cloud Security Alliance. Incluye cuestionario CAIQ v4.1 con preguntas Yes/No sobre controles de seguridad para IaaS, PaaS y SaaS. Publicado en registro público STAR para transparencia.

### AML/ATF/Sanctions

- [ ] **Customer Identification Program (CIP)** - Primera capa del programa AML/ATF. Verificación de identidad de clientes (individuos y entidades) con documentos de identificación. Para entidades no naturales, obtención de beneficial owners conforme estándares FATF.
- [ ] **Customer Due Diligence (CDD)** - Segunda capa. Sistema basado en riesgo para due diligence adicional. Screening contra Hong Kong SAR Gazette, OFAC Sanctions Lists, UN Security Council Sanctions List y otras listas gubernamentales.
- [ ] **Ongoing Monitoring** - Tercera capa. Monitoreo continuo de actividad sospechosa. Filing de STR/SAR (Suspicious Transaction/Activity Reports) con reguladores locales cuando se detecta actividad inconsistente con negocio legítimo del cliente.
- [ ] **Enhanced Due Diligence (EDD)** - Para clientes de alto riesgo (volumen alto, PEPs). Requiere proof of address, source of funds/wealth (payslips, documentos de negocio).
- [ ] **Sanctions Screening** - Screening continuo contra OFAC, UN, EU, HK SAR Gazette y otras listas discrecionales.

### Travel Rule

- [ ] **Travel Rule Compliance** - Transmisión segura de información de usuario entre VASPs cuando es necesario, agregando capa extra de seguridad y trazabilidad a transacciones cripto.

### KYC/KYB

- [ ] **Tiered KYC/KYB/EDD** - Sistema escalonado de verificación: (1) Identity Verification con documento gubernamental + selfie/facial recognition, (2) Customer Due Diligence (ocupación, source of income, uso de plataforma), (3) Enhanced Due Diligence para alto riesgo, (4) Ongoing monitoring en tiempo real.
- [ ] **Continuous KYC** - Proceso continuo, no one-time. Requiere actualización periódica de información, documentos adicionales cuando patrones de actividad cambian significativamente, preguntas de follow-up para EDD.

### Jurisdicciones Restringidas

- [ ] **Restricted Locations (Bloqueo Total)**: Afganistán, Bangladesh, Canadá, Cuba, El Salvador, Francia y territorios de ultramar, Hong Kong, Irán, India, Japón, Malasia, Nepal, Nigeria, Corea del Norte, Siria, Crimea/Donetsk/Luhansk (Ucrania), EE.UU. y territorios (Puerto Rico, Samoa Americana, Guam, Islas Marianas del Norte, Islas Vírgenes), Uzbekistán.
- [ ] **Restricted Services (Por Producto)**: Australia (derivados, CEFI), Bahamas (retail), Brasil (derivados, P2P), Eritrea (P2P), Rusia (pagos fiat), Singapur (CEFI), Corea del Sur (derivados, P2P), Reino Unido (derivados, CEFI, P2P).

### VASP Licensing

- [ ] **Money Service Business (MSB) License** - OKX US opera como MSB federalmente registrado y money transmitter estatal (NMLS ID: 1767779). Requisito crítico para operar con fiat en EE.UU.
- [ ] **Local Licensing by Jurisdiction** - OKX opera bajo múltiples entidades legales por región: OKX Europe Limited (Malta), OKX Europe Markets Limited (Malta), OKX INC. (Delaware), OKX Australia Pty Ltd, OKX Bahamas FinTech Company Limited, OKX Middle East Fintech FZE.

---

## Errores Históricos (Para NO Repetir)

| Error                                                      | Año      | Costo/Multa                       | Causa Raíz                                                                                                                                                          | Mitigación en ByeBut                                                                                                                                                             |
| ---------------------------------------------------------- | -------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Operación sin licencia como Money Transmitter en EE.UU.    | 2024     | $84M multa + $421M fees forfeited | Legacy compliance gaps: ciertos clientes EE.UU. operaron en plataforma global sin licencia MSB. Aux Cayes FinTech (affiliate) no obtuvo licencia money transmitter. | Obtener licencias VASP/MSB en CADA jurisdicción antes de operar. Implementar geo-blocking estricto. Separar entidades legales por región. Compliance-first approach desde day 1. |
| Falta de KYC obligatorio para ciertos usuarios (histórico) | Pre-2024 | Parte del caso DOJ ($421M fees)   | Legacy gaps en KYC para usuarios institucionales y minoristas de EE.UU.                                                                                             | KYC obligatorio para TODOS los usuarios sin excepción. Sistema tiered pero con baseline mínimo universal.                                                                        |

---

## Mejores Prácticas a Incorporar

### Categoría: Seguridad

- **Certificaciones ISO 27001:2022 + 27017 + 27018**: Framework multi-capa de seguridad que cubre ISMS general, controles cloud específicos, y protección de PII en cloud. Auditoría independiente por BSI Group u otro body acreditado.
- **CSA STAR Level 1 con self-assessment público**: Transparencia de controles cloud mediante Cloud Controls Matrix (CCM) y CAIQ v4.1. Publicación en registro STAR para due diligence simplificado de clientes institucionales.
- **Proof of Reserves open-source con zk-STARK**: Sistema PoR v2 utilizando zk-STARK (Zero-Knowledge Scalable Transparent Argument of Knowledge) y Merkle Sum Trees. Código open-source en GitHub para verificación independiente. Auditoría mensual por terceros (Hacken).
- **Security Fund (Insurance Fund) multi-millonario**: Pool segregado de activos para mitigar riesgo de contraparte en trading apalancado. Auto-sustentable con profits de liquidaciones. Previene Auto-Deleveraging (ADL) como último recurso.
- **SkyNet - AI blockchain scanning**: Herramienta IA que monitorea actividad blockchain para identificar direcciones de scammers y actores maliciosos conocidos. Análisis de patrones on-chain, velocidad de transacciones, clustering de direcciones, anomalías en flujo de fondos.
- **TARDIS - Advanced fraud detection**: IA y machine learning para analizar comportamiento de usuario y patrones de transacción. Detección proactiva de actividades sospechosas y potenciales scams en tiempo real.
- **EagleEye - AI face recognition**: Tecnología de reconocimiento facial IA que detecta usuarios con múltiples cuentas en OKX. Anti-spoofing avanzado que incluso si el usuario altera su apariencia, el sistema lo detecta.
- **OCR + Machine Translation para fraud detection**: OCR para detectar texto en imágenes y comparar con documentos oficiales (300,000+ imágenes procesadas, 800+ fraudes prevenidos). Machine translation para analizar comportamiento de usuario en múltiples idiomas (chino, inglés, otros) y detectar patrones de fraude en P2P (1,000+ casos alertados).
- **MPC Wallet technology**: Multi-Party Computation custody asegura que ninguna private key exista en forma completa, mitigando riesgo de compromiso de key.
- **SOC 1 Type II & SOC 2 Type II compliance**: Controles de sistema y organización para reporting financiero y seguridad/disponibilidad/procesamiento de datos.

### Categoría: Compliance

- **3-layer AML/ATF/Sanctions Program**: (1) CIP stringente con verificación de identidad + beneficial owners, (2) CDD basado en riesgo con screening contra listas de sanciones, (3) Ongoing monitoring con STR/SAR filing. "Glue" conectando capas: leadership team y staff AML/Risk.
- **Tiered KYC/KYB/EDD con continuous monitoring**: Sistema escalonado que escala profundidad de due diligence basado en riesgo. KYC no es one-time sino proceso continuo con actualizaciones periódicas y EDD cuando patrones cambian.
- **Global sanctions controls**: Screening contra múltiples listas (OFAC, UN, EU, HK SAR Gazette) + listas discrecionales adicionales. Integración en cada etapa del lifecycle del cliente.
- **On-chain behavioral analysis**: Monitoreo continuo de blockchain con reconocimiento de patrones de comportamiento para identificar tipologías emergentes de fraude y money laundering.
- **Continuous transaction monitoring**: Sistemas IA para monitoreo 24/7 de transacciones, detección de anomalías, identificación de actividad sospechosa en tiempo real.
- **STR/SAR processes**: Procesos establecidos para filing de Suspicious Transaction/Activity Reports con reguladores locales cuando se detecta actividad sospechosa.
- **Market surveillance for anomalies, manipulation, abuse**: Monitoreo de mercado para detectar anomalías, manipulación de precios, abuso de mercado.
- **Strong margin and liquidity-risk models**: Modelos robustos de riesgo de margen y liquidez para prevenir cascadas de liquidaciones.
- **Local law compliance strategy por jurisdicción**: Adaptación de prácticas a requisitos únicos de cada jurisdicción. Compliance con leyes locales en cada mercado operativo.
- **Cooperation con law enforcement**: Colaboración proactiva con autoridades. Caso 2023: OKX + Tether proveyeron inteligencia que identificó $250M en USDT de fraudes, llevando a seizure de $225M y desmantelamiento de red criminal.
- **Compliance Program Testing (CPT)**: Testing regular del programa de compliance para asegurar efectividad continua.

### Categoría: UX/Cliente

- **Scenario-Based Learning para empleados**: Módulos interactivos que replican desafíos de compliance del mundo real (identificar transacciones sospechosas, evaluar riesgos regulatorios en nuevas features).
- **Continuous learning opportunities**: Capacitación continua específica por rol, no solo onboarding.
- **"WE Before Me" culture**: Principio cultural que influye estructura de equipo, toma de decisiones, estándares éticos. Compliance como responsabilidad compartida across product, engineering, operations, support.
- **Get Things Done + Do The Right Thing**: Valores que equilibran ejecución con integridad.
- **Transparency through open-source PoR**: Código PoR open-source para verificación independiente por comunidad. Repositorios GitHub para tools de verificación (VerifyAddress, CheckBalance, zkSTARKValidator, MerkleValidator).
- **Monthly PoR audits**: Auditorías mensuales de Proof of Reserves por terceros (Hacken) para mantener confianza continua.
- **Public wallet address disclosures**: Divulgación pública de direcciones de wallet de reservas para verificación on-chain.
- **Auto-Deleveraging (ADL) como último recurso**: Mecanismo de último recurso que protege Security Fund cuando no puede absorber más posiciones bancarrotadas. Ranking de posiciones por leverage PnL% para fairness.
- **Multi-jurisdictional entity structure**: Estructura de múltiples entidades legales por región para compliance local específico (OKX EU, OKX US, OKX Australia, OKX Bahamas, OKX Middle East).

---

## Recomendaciones Específicas para ByeBut Chain

### Prioridad Alta

1. **Obtener certificaciones ISO 27001:2022 + 27017 + 27018 antes de launch**
   - **Implementación sugerida**:
     - Contratar BSI Group u otro body acreditado para auditoría ISMS.
     - Implementar controles de seguridad según ISO 27001 Annex A (93 controles).
     - Implementar controles cloud específicos según ISO 27017 (access management, monitoring, operational responsibilities).
     - Implementar controles PII según ISO 27018 (data collection, management, protection, disclosure).
     - Timeline: 12-18 meses pre-launch.
     - Costo estimado: $50K-$150K para auditoría + costos de implementación interna.

2. **Implementar 3-layer AML/ATF/Sanctions Program desde day 1**
   - **Implementación sugerida**:
     - Layer 1 (CIP): KYC obligatorio para TODOS los usuarios con documento gubernamental + selfie + liveness detection. Beneficial owners para entidades.
     - Layer 2 (CDD): Sistema de risk scoring (Customer Risk Rating - CRR). Screening contra OFAC, UN, EU, HK SAR. Enhanced Due Diligence para high-risk.
     - Layer 3 (Ongoing Monitoring): Monitoreo continuo de transacciones con AI/ML. STR/SAR filing workflow integrado con reguladores locales.
     - Integrar Chainalysis TRM o similar para on-chain analytics.
     - Timeline: 6-9 meses pre-launch.
     - Costo estimado: $200K-$500K anuales (software + personal).

3. **Implementar sistema de monitoreo on-chain tipo SkyNet + TARDIS**
   - **Implementación sugerida**:
     - Desarrollar SkyNet-equivalent: IA para escanear blockchain, identificar direcciones de scammers conocidos, analizar patrones de transacción, detectar anomalías de flujo de fondos.
     - Desarrollar TARDIS-equivalent: IA/ML para analizar comportamiento de usuario, secuencias de transacción, detectar fraud patterns en tiempo real.
     - Integrar con blockchain explorer propio de ByeBut Chain.
     - Usar graph databases para address clustering.
     - Timeline: 9-12 meses desarrollo.
     - Costo estimado: $300K-$600K (desarrollo + infraestructura).

4. **Obtener licencias VASP/MSB en CADA jurisdicción objetivo antes de operar**
   - **Implementación sugerida**:
     - Identificar jurisdicciones objetivo (LatAm, Europa, Asia).
     - Contratar counsel local en cada jurisdicción para licensing.
     - Separar entidades legales por región (similar a OKX structure).
     - Implementar geo-blocking estricto IP-based + KYC-based.
     - Timeline: 18-24 meses (licensing es proceso largo).
     - Costo estimado: $500K-$1M por jurisdicción (legal + fees + compliance setup).

5. **Implementar Proof of Reserves open-source con zk-STARK**
   - **Implementación sugerida**:
     - Fork/adapt código OKX PoR v2 (GitHub: okx/proof-of-reserves-v2).
     - Implementar Merkle Sum Tree con Plonky2 para ZK proofs.
     - Publicar código open-source para verificación comunitaria.
     - Contratar auditor externo (Hacken o similar) para auditorías mensuales.
     - Implementar tools de verificación: VerifyAddress, CheckBalance, zkSTARKValidator, MerkleValidator.
     - Timeline: 6-9 meses.
     - Costo estimado: $100K-$200K (desarrollo) + $20K-$50K/mes (auditoría).

### Prioridad Media

6. **Obtener CSA STAR Level 1 certification**
   - **Implementación sugerida**:
     - Completar CAIQ v4.1 self-assessment basado en Cloud Controls Matrix.
     - Publicar en registro STAR público para transparencia.
     - Considerar Valid-AI-ted enhancement ($595 fee) para validación AI-powered.
     - Timeline: 3-6 meses post-ISO 27001.
     - Costo estimado: $595-$5K (CSA fees) + tiempo interno.

7. **Implementar Security Fund (Insurance Fund) multi-millonario**
   - **Implementación sugerida**:
     - Crear pool segregado de activos para mitigar riesgo de contraparte en trading apalancado.
     - Alimentar con profits de liquidaciones (similar a OKX model).
     - Implementar Auto-Deleveraging (ADL) como último recurso con ranking por leverage PnL%.
     - Size inicial: $10M-$50M dependiendo de volumen esperado.
     - Timeline: 6-9 meses (si se ofrecen derivados).
     - Costo estimado: Capital del fund ($10M-$50M).

8. **Construir equipo compliance de 50-100 profesionales (escala OKX: 500+)**
   - **Implementación sugerida**:
     - Estructura híbrida: equipos regionales para expertise local + equipos centralizados para frameworks globales.
     - Roles clave: Chief Compliance Officer, MLROs por región, AML Investigations, Transaction Monitoring, Trade Compliance, Market Surveillance, Product Compliance, Regulatory Compliance.
     - Timeline: 12-18 meses (hiring gradual).
     - Costo estimado: $5M-$10M anuales (salaries + benefits).

9. **Implementar MPC Wallet technology**
   - **Implementación sugerida**:
     - Adoptar Multi-Party Computation para custody de private keys.
     - Asegurar que ninguna private key exista en forma completa.
     - Mitigar riesgo de key compromise.
     - Timeline: 6-9 meses.
     - Costo estimado: $200K-$400K (desarrollo o licensing).

10. **Implementar EagleEye-equivalent para anti-sybil**
    - **Implementación sugerida**:
      - Desarrollar sistema de reconocimiento facial IA para detectar múltiples cuentas.
      - Anti-spoofing avanzado.
      - Integrar con KYC onboarding.
      - Timeline: 6-9 meses.
      - Costo estimado: $150K-$300K.

### Prioridad Baja

11. **Obtener SOC 1 Type II & SOC 2 Type II**
    - **Implementación sugerida**:
      - Certificación para controles de reporting financiero (SOC 1) y seguridad/disponibilidad/procesamiento (SOC 2).
      - Auditoría por firmas Big 4 (Deloitte, PwC, EY, KPMG).
      - Timeline: 12-18 meses post-launch.
      - Costo estimado: $50K-$150K por auditoría anual.

12. **Implementar OCR + Machine Translation para fraud detection**
    - **Implementación sugerida**:
      - OCR para detección de documentos falsificados en KYC.
      - Machine translation para análisis de comportamiento multi-idioma (P2P, chat).
      - Timeline: 3-6 meses.
      - Costo estimado: $50K-$100K.

13. **Desarrollar tools de verificación PoR para usuarios**
    - **Implementación sugerida**:
      - CLI tools para que usuarios verifiquen inclusión en Merkle tree.
      - Web UI para verificación simple.
      - Timeline: 3-6 meses post-PoR implementation.
      - Costo estimado: $50K-$100K.

---

## Referencias

### Fuentes Oficiales OKX

- [ISO/IEC 27001:2022 Certification](https://www.okx.com/learn/iso-27001-okx)
- [ISO/IEC 27001 + CSA STAR Level 1](https://www.okx.com/learn/iso-27001-csa-okx)
- [Expanded ISO Certifications (27017, 27018)](https://www.okx.com/en-us/learn/okx-expands-its-iso-certifications)
- [OKX Commitment to Compliance](https://www.okx.com/en-us/learn/okx-commitment-to-compliance)
- [Building the Next Era of Trust: Compliance Blueprint](https://www.okx.com/en-us/learn/building-the-next-era-of-trust)
- [AI vs Crypto Fraud](https://www.okx.com/en-eu/learn/ai-versus-crypto-fraud)
- [DOJ Investigation Resolution](https://www.okx.com/learn/aux-cayes-fintech-resolves-investigation)
- [Law Enforcement Partnership](https://www.okx.com/en-us/learn/deepening-trust-through-partnership)
- [Risk & Compliance Disclosure](https://www.okx.com/en-us/help/risk-compliance-disclosure)
- [U.S. Risk & Compliance Disclosures](https://www.okx.com/en-us/help/us-risk-compliance-disclosures)
- [KYC Explained](https://www.okx.com/en-us/help/whats-kyc-what-to-expect-and-why-it-matters)
- [Security Fund](https://www.okx.com/help/understanding-okxs-security-fund)
- [Auto-Deleveraging](https://www.okx.com/en-us/help/iv-introduction-to-auto-deleveraging-adl)
- [Compliance Culture](https://www.okx.com/en-us/learn/compliance-culture-okx)
- [Leadership & Security](https://www.okx.com/en-us/learn/bolstering-leadership-and-strengthening-security)
- [Security Features](https://www.okx.com/learn/how-does-okx-trading-platform-provide-security)

### Proof of Reserves

- [OKX Proof-of-Reserves GitHub](https://github.com/okx/proof-of-reserves/)
- [OKX Proof-of-Reserves v2 GitHub](https://github.com/okx/proof-of-reserves-v2/)
- [Technical Spec v2](https://github.com/okx/proof-of-reserves-v2/blob/main/docs/technical_spec.md)
- [CheckBalance Documentation](https://github.com/okx/proof-of-reserves/blob/main/docs/checkbalance.md)
- [Hacken PoR Audit Case Study](https://hacken.io/case-studies/okx-por/)

### On-Chain Monitoring Tools

- [Large Transfer Monitor](https://web3.okx.com/explorer/large-transfer-monitor)
- [DEX Trades API](https://web3.okx.com/onchainos/dev-docs/market/market-portfolio-address-tracker-trades)
- [Smart Money Signal](https://web3.okx.com/signal)
- [Address Tracker WebSocket](https://web3.okx.com/onchainos/dev-docs/market/websocket-address-activity-channel)
- [Token Transaction List API](https://web3.okx.com/onchainos/dev-docs/market/onchaindata-transaction-token-transaction-list-multi)

### Cloud Security Alliance

- [CSA STAR Registry](https://cloudsecurityalliance.org/star/)
- [STAR Level 1: CAIQ v4.1](https://cloudsecurityalliance.org/artifacts/star-level-1-security-questionnaire-caiq-v4-1)
- [Submit to STAR Registry](https://next.cloudsecurityalliance.org/star/submit)

### Organizational Structure

- [OKX Compliance Operations - The Org](https://theorg.com/org/okx/teams/compliance-operations)
- [Jonathan Brockmeier - CCO](https://theorg.com/org/okx/org-chart/jonathan-brockmeier)
- [Head of Compliance EU/UK Job Posting](https://job-boards.greenhouse.io/okx/jobs/8016752003)

### Security CLI Reference

- [OKX OnChainOS Security CLI](https://github.com/okx/onchainos-skills/blob/main/skills/okx-agentic-wallet/references/security-cli-reference.md)

### Third-Party Coverage

- [LianPR: Ouyi Protect Launch](https://www.lianpr.com/en/news/detail/140304)

---

## Metadata

- **Tiempo de investigación**: 2 horas (búsqueda web + síntesis)
- **Fuentes consultadas**: 25+ fuentes oficiales OKX + GitHub repos + CSA documentation + third-party audits
- **Profundidad**: Deep (cobertura completa de 10 áreas especificadas en requirements)
- **Limitaciones**: No se tuvo acceso a documentación interna no pública de OKX. La investigación se basa exclusivamente en fuentes públicas oficiales y repositorios open-source.
