> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# GUARDIAN — Security & Compliance Autonomous Sentinel

## Documento de Arquitectura y Patentes (2026-10-26)

**Innovación #6**: GUARDIAN — Sexta Prioridad Estratégica
**Estado**: LIVE Alpha en `rust-shared-modules/src/guardian/` y `rust-prediction-sidecar` (puerto 8087)
**Clasificación**: CONFIDENTIAL — BYEBUT TRADE SECRET & PATENT PENDING

---

## 1. Visión Ejecutiva

GUARDIAN automatiza la postura de seguridad y el cumplimiento regulatorio en todas las verticales del ecosistema ByeBut (financiera, médica, gubernamental y educativa). Combina análisis estático de vulnerabilidades (SAST), síntesis de parches correctivos con rollback criptográfico SHA-256, evaluación continua de marcos regulatorios (SOC2, GDPR, IAEA Nuclear Safety, ESG Merkle) y detección de anomalías de comportamiento en tiempo de ejecución.

---

## 2. Componentes del Motor (`rust-shared-modules/src/guardian/`)

````┌────────────────────────────────────────────────────────┐
│                 GUARDIAN Core Engine                   │
├────────────────────────────────────────────────────────┤
│  ┌─────────────────┐  ┌─────────────────────────────┐  │
│  │   SastScanner   │  │       SecurityPatcher       │  │
│  │(Secrets/SQLi/Cmd│  │  (Unified Diff & Rollback)  │  │
│  └─────────────────┘  └─────────────────────────────┘  │
│           │                          │                 │
│  ┌────────▼────────┐  ┌──────────────▼──────────────┐  │
│  │ComplianceChecker│  │     BehavioralAnomaly       │  │
│  │ (SOC2/GDPR/ESG) │  │  (Privilege/Token Abuse)    │  │
│  └─────────────────┘  └─────────────────────────────┘  │
└────────────────────────────────────────────────────────┘

```text
### 2.1 `sast_scanner.rs` (Escáner de Vulnerabilidades)

- Detecta secretos en texto plano (`api_key`, `token`, `secret`, `password`).
- Identifica inyecciones SQL dinámicas (`CWE-89`).
- Localiza ejecución insegura de comandos del sistema operativo (`CWE-78`).
- Señaliza primitivas de ejecución arbitraria de código (`eval()`, `CWE-95`).
- Advierte el uso de algoritmos criptográficos débiles o deprecados (MD5, DES, `CWE-327`).

### 2.2 `security_patcher.rs` (Generador Quirúrgico de Parches)

- Reemplaza automáticamente credenciales hardcodeadas por referencias seguras a variables de entorno (`process.env` o `std::env::var`).
- Transforma queries SQL concatenadas en sentencias parametrizadas.
- Genera parches en formato estándar _unified diff_ acompañados del hash de rollback SHA-256.

### 2.3 `compliance_checker.rs` (Centinela Regulatorio en Tiempo Real)

- Evalúa 4 pilares regulatorios:
  - **SOC2**: Cifrado en reposo (AES-256-GCM) y registros de auditoría inmutables.
  - **GDPR**: Derecho al olvido y endpoints de supresión de datos personales (Art. 17).
  - **IAEA Safety**: Determinismo estricto y contención de fallas en módulos de energía.
  - **ESG Merkle**: Trazabilidad y no repudio de créditos de carbono en ByeBut Chain L1.

### 2.4 `behavioral_anomaly.rs` (Detección de Intrusiones y Abuso)

- Monitorea la velocidad de quema de tokens de LLM por minuto.
- Detecta ataques de fuerza bruta en autenticación (>10 intentos fallidos/min).
- Dispara contramedidas automáticas (KillSwitch y revocación de tokens) ante intentos de escalada no autorizada de privilegios.

---

## 3. Endpoints REST Activos

### Prediction Sidecar (Puerto 8087)

- `POST /api/v1/predictions/guardian/audit`: Auditoría integral de seguridad en código y verificación de cumplimiento.
- `POST /api/v1/predictions/guardian/remediate`: Generación de parche de seguridad con rollback.

### Express Backend Proxy (Puerto 3002)

- Mapeado en `server/routes/prediction-learning.ts`:
  - `POST /api/v1/predictions/guardian/audit`
  - `POST /api/v1/predictions/guardian/remediate`

---

## 4. Reclamaciones de Patente (3 Claims)

1. **Claim 1 (Surgical AST Security Patch Generator with SHA-256 State Reversion)**: Método automatizado para reemplazar vulnerabilidades estáticas en código fuente mediante diffs unificados y rollback criptográfico.
2. **Claim 2 (Continuous Multi-Jurisdiction Regulatory Matrix Engine)**: Sistema de verificación en tiempo real de conformidad cruzada GDPR, SOC2 y certificados ESG Merkle en plataformas autónomas.
3. **Claim 3 (Autonomous Privilege Escalation KillSwitch Trigger)**: Mecanismo de defensa en tiempo real que aísla subagentes o procesos comprometidos mediante corte atómico sin interrumpir servicios adyacentes.
````
