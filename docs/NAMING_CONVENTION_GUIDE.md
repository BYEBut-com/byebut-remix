# Naming Convention Guide

**Version**: 1.0  
**Date**: 2026-11-04  
**Status**: Active

## Overview

Este documento define convenciones de naming para el codebase de ByeBut Remix, asegurando coherencia, legibilidad y mantenibilidad en todos los lenguajes y tipos de artefactos.

---

## 1. Convenciones por Lenguaje

### 1.1 Rust Modules

**Convención**: `snake_case`

- Nombres de módulos: `user_service`, `payment_processor`, `database_connection`
- Nombres de archivos: `user_service.rs`, `payment_processor.rs`, `mod.rs`
- Nombres de funciones: `calculate_total()`, `get_user_by_id()`, `process_payment()`
- Nombres de structs: `PascalCase` — `UserAccount`, `PaymentTransaction`, `DatabaseConfig`
- Nombres de enums: `PascalCase` — `ErrorType`, `Status`, `Priority`
- Nombres de constantes: `SCREAMING_SNAKE_CASE` — `MAX_RETRIES`, `DEFAULT_TIMEOUT`, `API_VERSION`

**Motor Naming**:

- **Suffixes**:
  - `...Engine` para motores generales: `UnifiedPredictionEngine`, `IntelligenceEngine`, `CompressionEngine`
  - `...Predictor` para motores especializados en predicción: `TimingPredictor`, `FatiguePredictor`, `OomPredictor`
  - `...Orchestrator` para orquestadores: `MetaOrchestrator`, `TaskOrchestrator`, `ServiceOrchestrator`

**Métodos Estándar**:

- `new()` — Constructor principal
- `execute()` — Ejecutar lógica principal
- `get_*()` — Obtener valor/recurso
- `set_*()` — Actualizar valor/recurso
- `remove_*()` — Eliminar valor/recurso
- `from_*()` — Constructor alterno desde tipo específico
- `to_*()` — Conversión a tipo específico

### 1.2 TypeScript / JavaScript

**Convención**: `kebab-case` para archivos, `camelCase` para variables/funciones, `PascalCase` para tipos/clases

- Nombres de archivos: `user-service.ts`, `payment-processor.tsx`, `dashboard-page.ts`
- Nombres de componentes React: `UserProfile.tsx`, `PaymentForm.tsx`, `DashboardLayout.tsx`
- Nombres de funciones: `calculateTotal()`, `getUserById()`, `processPayment()`
- Nombres de variables: `userId`, `paymentAmount`, `isAuthenticated`
- Nombres de tipos: `PascalCase` — `UserAccount`, `PaymentTransaction`, `DatabaseConfig`
- Nombres de interfaces: `PascalCase` con prefijo `I` (opcional): `IUserService`, `IPaymentProcessor`

**Motor Naming**:

- Usar sufijos `...Engine` y `...Predictor` como en Rust
- Hooks: `use{Feature}()` — `useUserAuth()`, `usePredictions()`, `usePaymentProcessor()`

### 1.3 Python

**Convención**: `snake_case` para todo (PEP 8)

- Nombres de módulos: `user_service.py`, `payment_processor.py`, `database.py`
- Nombres de funciones: `calculate_total()`, `get_user_by_id()`, `process_payment()`
- Nombres de clases: `PascalCase` — `UserAccount`, `PaymentTransaction`, `DatabaseConnection`
- Nombres de constantes: `SCREAMING_SNAKE_CASE` — `MAX_RETRIES`, `DEFAULT_TIMEOUT`

---

## 2. Convenciones por Artefacto

### 2.1 Archivos de Tipo Datos

- **Rust**: `*_types.rs` — `drift_detector_types.rs`, `tech_debt_types.rs` (o inlcuir en módulo principal)
- **TypeScript**: `*.types.ts` — `user.types.ts`, `payment.types.ts`
- **Python**: `*_types.py` o usar `dataclass` inline

### 2.2 Configuración

- **Rust**: `Config` struct — `VerifierConfig`, `RegisterConfig`, `ExcellenceConfig`
- **TypeScript**: `Config` interface — `IVerifierConfig`, `IRegisterConfig`
- **.env**: `SCREAMING_SNAKE_CASE` — `DATABASE_URL`, `API_KEY`, `SERVICE_TIMEOUT`

### 2.3 Directorios de Sidecars

**Formato**: `rust-{dominio}-sidecar`

- `rust-sidecar-core` — Core services (5 Superpoderes)
- `rust-media-sidecar` — Media generation
- `rust-autonomous-sidecar` — Autonomous development
- `rust-prediction-sidecar` — Prediction engines
- `rust-dev-core-gateway` — Central routing
- `rust-game-dev-sidecar` — Game development

### 2.4 Módulos de Verificación

- `build_verifier` — Verificación de builds
- `drift_detector` — Detección de drift documentation/code
- `tech_debt_register` — Registro de deuda técnica
- `excellence_standard` — Quality gate

---

## 3. Criterios de Módulos Críticos

Los siguientes módulos son críticos y requieren cobertura mínima del **80% de cobertura de líneas**:

- `auth*` — Autenticación
- `devices*` — Gestión de dispositivos
- `payments*` — Procesamiento de pagos
- `storage*` — Almacenamiento de datos

Si un módulo crítico tiene:

- **Sin pruebas**: Marcar como `SIN_COBERTURA_CRITICA`
- **Cobertura <80%**: Marcar como `COBERTURA_INSUFICIENTE`

---

## 4. Documentación de Naming

Cuando se crear o renombra un símbolo importante:

1. Usar sufijos `Engine`, `Predictor`, `Orchestrator` según tipo
2. Usar métodos estándar: `new`, `execute`, `get_*`, `set_*`, `remove_*`
3. Validar con linter:
   - **Rust**: Script de validación de naming (ver Task 14.3)
   - **TypeScript**: ESLint rules personalizadas (ver Task 14.2)
4. Actualizar este documento si se introduce nuevo patrón

---

## 5. Violaciones y Remedios

### Violación: Nombre incorrecto de Engine

**Encontrado**: `PredictionAnalyzer`  
**Esperado**: `PredictionPredictor` o `PredictionEngine`  
**Acción**: Renombrar y actualizar imports

### Violación: Archivo TypeScript en `snake_case`

**Encontrado**: `user_service.ts`  
**Esperado**: `user-service.ts`  
**Acción**: Renombrar y actualizar imports

### Violación: Método sin estándar

**Encontrado**: `calculate_and_process_payment()`  
**Esperado**: `execute()` o `process()` (más genérico)  
**Acción**: Refactorizar para usar métodos estándar

---

## 6. Validación Automática

Los linters y scripts de validación ejecutan estas reglas:

- **ESLint** (TypeScript): Valida `kebab-case` en archivos, sufijos Engine/Predictor
- **Rust Script** (Task 14.3): Valida `snake_case` en módulos, sufijos Engine/Predictor
- **Pre-commit hooks**: Validan naming antes de commit

**Ejecución**:

```bash
# TypeScript
npm run lint -- --fix

# Rust
cargo run --bin naming-validator -- --fix
```

---

## 7. Referencias

- [Rust Naming Conventions](https://rust-lang.github.io/api-guidelines/naming.html)
- [PEP 8 — Python Style Guide](https://pep8.org/)
- [Airbnb JavaScript Style Guide](https://github.com/airbnb/javascript)
- AGENTS.md — Motor naming patterns
