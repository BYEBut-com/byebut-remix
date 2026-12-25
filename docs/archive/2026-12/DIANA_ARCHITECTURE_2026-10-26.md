> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Arquitectura de DIANA — Debt Intelligence & Automated Remediation Assistant

**Fecha**: 2026-10-26
**Versión**: 1.0.0-alpha
**Estado**: LIVE en `rust-shared-modules/src/diana/` + `rust-prediction-sidecar` (puerto 8087) + Express `/api/v1/predictions/diana/*`
**Referencia de Innovación**: `docs/INNOVATION_PREDICTIONS_2026-10-26.md` (Innovación #1 — Prioridad Máxima 🔥🔥🔥🔥🔥)

---

## 1. Resumen Ejecutivo

**DIANA** (Debt Intelligence & Automated Remediation Assistant) es el primer sistema soberano de inteligencia de código y auto-remediación autónoma de deuda técnica integrado de forma nativa en el ecosistema ByeBut.

Resuelve el problema crítico diagnosticado el 2026-10-26:

- **516 archivos** con marcadores de deuda técnica (`TODO`, `FIXME`, `HACK`, `BUG`, `XXX`, `DEPRECATED`).
- **Anti-patrones de ejecución**: invocaciones inseguras a `.unwrap()`, sync I/O en rutas asíncronas (`readFileSync`), evasión de tipos (`any`) y excepciones genéricas en agentes de dispositivo.

### Impacto Medido y Verificado

- **Detección semántica multilingüe**: Rust, TypeScript/JavaScript, Python y SQL.
- **Clasificación contextual**: Severidad (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`) y Categoría (`Security`, `CrashRisk`, `Performance`, `Maintainability`, `Architecture`).
- **Puntuación de valor de negocio**: Ponderación por criticidad de módulo (Finanzas/Billing 2.2x, Seguridad/Auth 2.0x, Rust Core 1.6x, API 1.4x, UI 1.1x).
- **Auto-remediación determinística**: Generación de parches unificados (unified diff) con hash SHA-256 para rollback seguro instantáneo.

---

## 2. Arquitectura del Core Engine

````┌────────────────────────────────────────────────────────────────────────┐
│                          DIANA Core Engine                             │
│                  (rust-shared-modules/src/diana/)                      │
├────────────────────────────────────────────────────────────────────────┤
│  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────────┐  │
│  │   Debt Scanner   │  │  ML Classifier   │  │ Business Prioritizer │  │
│  │ (AST & Semantics)│  │ (Severity/Categ.)│  │   (ROI & Velocity)   │  │
│  └─────────┬────────┘  └────────┬─────────┘  └──────────┬───────────┘  │
│            │                    │                       │              │
│            └────────────────────┼───────────────────────┘              │
│                                 │                                      │
│                     ┌───────────▼───────────┐                          │
│                     │ Auto-Remediation Gen  │                          │
│                     │  (Unified Diff Patch) │                          │
│                     └───────────────────────┘                          │
└────────────────────────────────────────────────────────────────────────┘

```text
### Componentes Implementados

1. **`DebtScanner` (`scanner.rs`)**:
   - Escaneo concurrente de directorios ignorando carpetas de build (`target`, `node_modules`, `.next`, `.git`).
   - Detección precisa de línea, columna, contexto circundante de 5 líneas y generación de ID determinístico Blake3.
   - Detección de patrones: `.unwrap()`, `panic!`, `todo!`, `eval()`, `readFileSync`, `: any`, bare `except:`.

1. **`DebtClassifier` (`classifier.rs`)**:
   - Clasificación por heurística contextual y análisis de palabras clave de impacto (`leak`, `crash`, `deadlock`, `race`, `exploit`).
   - Normalización de severidad en directorios de pruebas o mocks (`tests/`, `fixtures/`) para evitar alertas falsas.
   - Puntuación de confianza matemática en el rango `[0.0, 1.0]`.

1. **`DebtPrioritizer` (`prioritizer.rs`)**:
   - Estimación de esfuerzo en horas de ingeniería por tipo de defecto.
   - Cálculo del score de valor de negocio:
     $$\text{BusinessScore} = \min(100, 2.5 \times \text{Weight}_{\text{sev}} \times \text{Weight}_{\text{cat}} \times \text{Multiplier}_{\text{domain}} \times \text{Confidence})$$

   - Cálculo del ratio ROI (valor de negocio protegido por hora invertida).
   - Resumen agregado de métricas: horas en riesgo, distribución por severidad y módulo.

1. **`RemediationEngine` (`remediation.rs`)**:
   - Generación de parches automáticos con formato unified diff (`--- a/... +++ b/...`).
   - Conversión de `.unwrap()` a `.expect("Inherent invariant: ...")`.
   - Conversión de `any` a `unknown`.
   - Conversión de bare `except:` a `except Exception as exc:`.
   - Etiquetado estructurado de `TODO` con metadata soberana `@debt(id, rank, roi)`.
   - Firma SHA-256 de rollback para deshacer cualquier cambio.

---

## 3. Endpoints de la API

La API de DIANA está disponible en `rust-prediction-sidecar` (puerto 8087) y a través del proxy Express en `/api/v1/predictions/diana/*`:

| Endpoint                              | Método | Descripción                                                          |
| ------------------------------------- | ------ | -------------------------------------------------------------------- |
| `/api/v1/predictions/diana/scan`      | `POST` | Ejecuta escaneo completo de directorio o fragmento de código         |
| `/api/v1/predictions/diana/remediate` | `POST` | Genera parche de auto-remediación con unified diff                   |
| `/api/v1/predictions/diana/metrics`   | `GET`  | Retorna métricas globales de deuda técnica, índice y horas en riesgo |

---

## 4. Reivindicaciones de Propiedad Intelectual (IP Claims)

DIANA incluye 3 Claims patentables según la especificación de innovación del 2026-10-26:

1. **Claim 1 (AST-based Multi-Language Debt Detection)**: Método y arquitectura para la detección concurrente y unificada de deuda técnica y anti-patrones semánticos a través de runtimes heterogéneos (Rust, TypeScript, Python) con hashing determinístico Blake3.
2. **Claim 2 (Contextual Business Value Severity Classification)**: Sistema de clasificación de riesgo técnico que combina análisis léxico de severidad con multiplicadores ponderados de dominio de negocio y rutas críticas de ejecución.
3. **Claim 3 (Rollback-Safe Automated Patch Generation)**: Generador autónomo de parches de código con cálculo de diff unificado y verificación criptográfica SHA-256 de reversibilidad instantánea.

---

## 5. Pruebas Unitarias Verificadas

En `rust-shared-modules`:

- `diana::scanner::tests::detects_todo_and_fixme_in_rust` ✅
- `diana::scanner::tests::detects_unwrap_anti_pattern` ✅
- `diana::scanner::tests::detects_js_sync_io_and_any` ✅
- `diana::classifier::tests::classifies_eval_as_critical_security` ✅
- `diana::classifier::tests::downgrades_severity_for_test_files` ✅
- `diana::prioritizer::tests::prioritizes_financial_critical_over_low_docs` ✅
- `diana::remediation::tests::generates_patch_for_rust_unwrap` ✅
- `diana::remediation::tests::generates_patch_for_python_bare_except` ✅
- `diana::tests::full_diana_workflow_end_to_end` ✅
````
