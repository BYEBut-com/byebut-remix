# Política de Seguridad - ByeBut Chain

**Fecha efectiva:** 3 de Noviembre de 2026

**Versión:** 2.0

---

## 1. Visión General de Seguridad

ByeBut Chain implementa un enfoque de seguridad en capas (defense-in-depth) para proteger:

- Datos de usuarios
- Activos blockchain
- Infraestructura crítica
- Smart contracts
- APIs y endpoints

---

## 2. Principios de Seguridad

### 2.1 Zero Trust

Adoptamos el modelo Zero Trust:

- **Never trust, always verify:** Todas las solicitudes son verificadas
- **Least privilege:** Acceso mínimo necesario
- **Assume breach:** Monitoreo continuo para detectar compromisos
- **Encrypt everything:** Encriptación en reposo y en tránsito

### 2.2 Defense in Depth

Múltiples capas de seguridad:

- **Network:** Firewalls, WAF, DDoS protection
- **Application:** Input validation, authentication, authorization
- **Data:** Encriptación, backups, access controls
- **Physical:** Data centers con seguridad física
- **Human:** Training, background checks, policies

### 2.3 Security by Design

- Seguridad integrada desde el diseño
- Code reviews obligatorios
- Security testing automatizado
- Threat modeling antes de desarrollo
- Secure coding practices

---

## 3. Seguridad de Datos

### 3.1 Encriptación

**En Reposito (At Rest):**

- **Algoritmo:** AES-256-GCM
- **Key management:** AWS KMS / Google Cloud KMS
- **Key rotation:** Cada 90 días
- **Scope:** Todos los datos sensibles

**En Tránsito:**

- **Protocolo:** TLS 1.3
- **Cipher suites:** Solo suites aprobadas por NIST
- **Certificate management:** Auto-renewal con Let's Encrypt
- **HSTS:** Habilitado en todos los dominios

**Blockchain:**

- **Algoritmo:** secp256k1 (Elliptic Curve)
- **Signature schemes:** ECDSA
- **Hash functions:** SHA-256, Keccak-256

### 3.2 Key Management

- **Key generation:** HSMs (Hardware Security Modules)
- **Key storage:** KMS de cloud providers
- **Key access:** Role-based, audit logging
- **Key destruction:** Secure deletion after key rotation

### 3.3 Data Retention

- **KYC data:** 5 años (requerimiento AML)
- **Transaction logs:** 7 años (requerimiento fiscal)
- **Metadata:** 1 año
- **Audit logs:** 90 días
- **Blockchain data:** Inmutable (por diseño)

---

## 4. Seguridad de Aplicación

### 4.1 Secure Coding Practices

- **OWASP Top 10:** Mitigación de todas las vulnerabilidades OWASP
- **SAST:** Static Application Security Testing en cada commit
- **DAST:** Dynamic Application Security Testing en staging
- **Dependency scanning:** Scanning de vulnerabilidades en dependencies
- **Secrets management:** No secrets en código, uso de vaults

### 4.2 Authentication & Authorization

**Authentication:**

- **MFA:** Multi-factor authentication obligatorio para staff
- **Password policies:** Mínimo 12 caracteres, complexity requirements
- **Session management:** Secure cookies, CSRF tokens
- **OAuth 2.0 / OIDC:** Para integraciones third-party
- **WebAuthn:** Soporte para hardware keys (YubiKey, etc.)

**Authorization:**

- **RBAC:** Role-Based Access Control
- **ABAC:** Attribute-Based Access Control para casos complejos
- **Principle of least privilege:** Mínimo acceso necesario
- **Privileged access management:** Just-in-time access para roles críticos

### 4.3 Input Validation & Sanitization

- **Whitelist validation:** Solo inputs permitidos
- **Output encoding:** Para prevenir XSS
- **Parameterized queries:** Para prevenir SQL injection
- **File upload validation:** Tipo, tamaño, contenido
- **Rate limiting:** Para prevenir abuse

### 4.4 API Security

- **Authentication:** JWT / API keys
- **Rate limiting:** Por usuario, por IP, por endpoint
- **CORS:** Configuración estricta
- **API versioning:** Version control para breaking changes
- **API documentation:** OpenAPI/Swagger con security schemas

---

## 5. Seguridad de Infraestructura

### 5.1 Cloud Security

**Infrastructure as Code (IaC):**

- **Terraform:** Para provisioning de infraestructura
- **IaC scanning:** Security scanning de Terraform configs
- **Immutable infrastructure:** No changes en producción sin redeploy
- **Blue-green deployments:** Zero-downtime deployments

**Network Security:**

- **VPC isolation:** Redes privadas virtuales
- **Security groups:** Rules de firewall estrictas
- **Private endpoints:** Para servicios internos
- **Bastion hosts:** Para acceso administrativo

### 5.2 Container Security

- **Base images:** Minimal, official, scanned
- **Image scanning:** Vulnerability scanning antes de deploy
- **Runtime security:** Container runtime monitoring
- **Secrets injection:** No secrets en images
- **Non-root containers:** Containers corriendo como non-root user

### 5.3 Serverless Security

- **Function isolation:** Cada función aislada
- **Least privilege IAM:** Mínimos permisos
- **Environment variables:** Para secrets
- **Monitoring:** Lambda / Cloud Functions monitoring

---

## 6. Seguridad de Blockchain

### 6.1 Smart Contract Security

**Audits:**

- **Third-party audits:** Auditorías de smart contracts por firmas externas (CertiK, Trail of Bits, etc.) — en proceso de contratación
- **Internal audits:** Revisión por equipo de seguridad interno
- **Bug bounty:** Bug bounty program para smart contracts
- **Formal verification:** Verificación formal cuando sea posible

**Best Practices:**

- **Open source:** Código open source para transparencia
- **Upgradability:** Patrones de proxy para upgrades seguros
- **Access control:** Role-based access en smart contracts
- **Emergency pause:** Capacidad de pausar en emergencias
- **Timelocks:** Delays para cambios críticos

### 6.2 Wallet Security

- **Non-custodial:** ByeBut no custodia private keys
- **Hardware wallet support:** Soporte para Ledger, Trezor, etc.
- **Secure enclave:** Para signing en devices
- **Key derivation:** BIP-32, BIP-39, BIP-44 standards
- **Recovery mechanisms:** Social recovery cuando sea posible

### 6.3 Blockchain Security

- **51% attack mitigation:** Diversificación de miners/validators
- **Reorg protection:** Finality guarantees
- **Oracle security:** Oracle feeds encriptados y verificados
- **Bridge security:** Validación de cross-chain transactions
- **MEV protection:** Protección contra Maximal Extractable Value

---

## 7. Monitoreo y Detección

### 7.1 Security Monitoring

**SIEM (Security Information and Event Management):**

- **Tool:** Datadog Security / Splunk / Elasticsearch
- **Log aggregation:** Centralizado desde todos los servicios
- **Alerting:** Real-time alerts para eventos sospechosos
- **Retention:** 90 días de logs de seguridad

**Types of Events Monitored:**

- Failed authentication attempts
- Unusual access patterns
- Privilege escalation attempts
- Data access anomalies
- Blockchain transaction anomalies
- API rate limit violations

### 7.2 Intrusion Detection

- **IDS:** Network-based intrusion detection
- **HIDS:** Host-based intrusion detection
- **Anomaly detection:** ML-based anomaly detection
- **Behavioral analysis:** User and entity behavior analytics (UEBA)

### 7.3 Vulnerability Management

- **Continuous scanning:** Scanning continuo de vulnerabilidades
- **Prioritization:** CVSS scoring para priorización
- **Patch management:** Automated patching cuando sea posible
- **Risk acceptance:** Documentación para vulnerabilidades aceptadas

---

## 8. Incident Response

### 8.1 Incident Response Plan

**Phases:**

1. **Detection:** Identificación del incidente
2. **Containment:** Contención del incidente
3. **Eradication:** Eliminación de la causa raíz
4. **Recovery:** Recuperación de sistemas
5. **Lessons Learned:** Post-incident analysis

### 8.2 Response Times

| Severidad | Tiempo de Respuesta | Tiempo de Resolución |
| --------- | ------------------- | -------------------- |
| Critical  | 15 minutos          | 4 horas              |
| High      | 1 hora              | 8 horas              |
| Medium    | 4 horas             | 24 horas             |
| Low       | 24 horas            | 72 horas             |

### 8.3 Communication

- **Stakeholders:** Notificación a stakeholders afectados
- **Public:** Postmortem público post-incidente
- **Regulatory:** Reporte a autoridades según regulación
- **Customers:** Notificación a customers afectados

---

## 9. Seguridad de Personal

### 9.1 Background Checks

- **All staff:** Background checks para todo el personal
- **Contractors:** Checks para contractors con acceso a datos
- **Recurring:** Re-checks cada 2 años

### 9.2 Training

- **Onboarding:** Security training obligatorio en onboarding
- **Annual:** Annual security awareness training
- **Phishing simulations:** Simulaciones de phishing trimestrales
- **Role-specific:** Training específico por rol (devs, ops, etc.)

### 9.3 Access Management

- **Onboarding/offboarding:** Procesos formales para onboarding/offboarding
- **Access reviews:** Reviews trimestrales de accesos
- **Privileged access:** Justificación para acceso privilegiado
- **Contractor access:** Time-limited access para contractors

---

## 10. Compliance

### 10.1 Regulatory Compliance

- **GDPR:** Controles alineados con el Reglamento General de Protección de Datos (derechos de acceso, portabilidad y supresión implementados en la plataforma)
- **CCPA:** Controles alineados con la California Consumer Privacy Act
- **SOC 2 Type II:** Estos son controles implementados, no una certificación. ByeBut no ostenta certificación SOC 2 a la fecha
- **ISO 27001:** Controles de gestión de seguridad de la información implementados; ByeBut no ostenta certificación ISO 27001 a la fecha
- **PCI DSS:** Los pagos con tarjeta se procesan a través de Mercado Pago, que actúa como procesador PCI DSS; ByeBut no almacena datos de tarjetas

_Cabe aclarar: las referencias a estándares en esta política describen controles de seguridad implementados o en evaluación, no certificaciones formales obtenidas._

### 10.2 Industry Standards

- **NIST Cybersecurity Framework:** Adopción de framework NIST
- **OWASP:** Adopción de OWASP guidelines
- **CIS Controls:** Implementación de CIS Critical Security Controls
- **Cloud Security Alliance:** Adopción de CSA best practices

---

## 11. Penetration Testing

### 11.1 Regular Testing

- **Frequency:** Penetration testing anual
- **Scope:** Todos los sistemas críticos
- **Third-party:** Testing por firmas externas
- **Types:** Black box, white box, gray box

### 11.2 Bug Bounty Program

- **Platform:** HackerOne / Immunefi
- **Scope:** Smart contracts, web application, APIs
- **Rewards:** Según severidad (hasta $100,000+ para critical)
- **Responsible disclosure:** Policy de responsible disclosure

---

## 12. Third-Party Risk Management

### 12.1 Vendor Assessment

- **Due diligence:** Due diligence antes de onboarding vendors
- **Security questionnaire:** Security questionnaire para vendors críticos
- **Contract terms:** Security clauses en contratos
- **Monitoring:** Continuous monitoring de vendor security

### 12.2 Supply Chain Security

- **Dependency scanning:** Scanning de dependencies por vulnerabilidades
- **SBOM:** Software Bill of Materials para dependencies críticas
- **Vendor monitoring:** Monitoring de security incidents de vendors
- **Diversification:** Diversificación de vendors críticos

---

## 13. Disaster Recovery & Business Continuity

### 13.1 Backup Strategy

- **Frequency:** Daily backups incrementales, weekly full
- **Retention:** 30 días
- **Locations:** Multi-region (3+ regions)
- **Testing:** Monthly restore tests
- **Encryption:** Backups encriptados

### 13.2 Disaster Recovery Plan

- **RTO (Recovery Time Objective):** 4 horas
- **RPO (Recovery Point Objective):** 1 hora
- **DR sites:** Active-active or active-passive configurations
- **Testing:** Quarterly DR testing

---

## 14. Physical Security

### 14.1 Data Center Security

- **Certificaciones:** Los data centers de nuestros proveedores cloud cuentan con certificaciones SOC/ISO; ByeBut como organización no ostenta certificaciones propias de este tipo a la fecha
- **Access control:** Biometric access, badge readers
- **Surveillance:** 24/7 video surveillance
- **Environmental controls:** Fire suppression, climate control
- **Power redundancy:** UPS, generators

### 14.2 Office Security

- **Access control:** Badge access to offices
- **Clean desk policy:** Mandatory clean desk policy
- **Device security:** Device encryption for laptops
- **Visitor management:** Visitor logs and escorts

---

## 15. Continuous Improvement

### 15.1 Security Metrics

- **MTTD (Mean Time to Detect):** Tiempo promedio de detección
- **MTTR (Mean Time to Respond):** Tiempo promedio de respuesta
- **Vulnerability backlog:** Count de vulnerabilidades abiertas
- **Patch compliance:** Porcentaje de sistemas patched
- **Training completion:** Porcentaje de staff con training completado

### 15.2 Security Reviews

- **Quarterly:** Security reviews trimestrales
- **Annual:** Annual security assessment
- **Post-incident:** Post-incident reviews después de cada incidente
- **Architecture reviews:** Security reviews para nuevas arquitecturas

---

## 16. Contacto

Para reportar vulnerabilidades de seguridad:

- **Email:** security@byebut.com
- **PGP Key:** Disponible en https://byebut.com/pgp-key
- **Bug Bounty:** https://hackerone.com/byebut

Para incidentes de seguridad:

- **Email:** incident@byebut.com
- **Hotline:** (disponible para clientes Enterprise)

Para asuntos legales:

- **Email:** legal@byebut.com

---

_Esta política de seguridad es específica para ByeBut Chain, la blockchain L1 de ByeBut. Para información sobre el ecosistema ByeBut (control parental, bienestar digital), consulta nuestra política de seguridad general._
