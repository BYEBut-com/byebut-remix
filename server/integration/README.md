# GDPR & Security Integration

## Overview

Este módulo integra todos los componentes de seguridad y compliance GDPR en el servidor Express de ByeBut.

## Componentes Integrados

### 1. Verificación Parental (GDPR Art. 8)

- **Endpoint**: /api/verification/*
- **Funcionalidad**:
  - Generación de códigos de 6 dígitos
  - Expiración de 15 minutos
  - Bloqueo después de 3 intentos fallidos (5 min)
  - Comparación timing-safe

### 2. Data Export (GDPR Art. 20)

- **Endpoint**: /api/gdpr/export/*
- **Funcionalidad**:
  - Exportación en JSON y CSV
  - Streaming para grandes datasets
  - URLs firmadas con TTL de 5 minutos
  - Almacenamiento en R2

### 3. Data Deletion (GDPR Art. 17)

- **Endpoint**: /api/gdpr/deletion/*
- **Funcionalidad**:
  - Período de gracia de 7 días
  - Cancelación durante grace period
  - Procesamiento con cron job
  - Exponential backoff en reintentos

### 4. DPA Provider Validation (GDPR Art. 28)

- **Endpoint**: /api/dpa/*
- **Funcionalidad**:
  - Validación de DPA antes de operaciones sensibles
  - Cache Redis de estados DPA
  - Alertas de expiración
  - Middleware de validación

### 5. Ed25519 Verification (Device Security)

- **Middleware**: d25519VerificationMiddleware
- **Funcionalidad**:
  - Verificación de firmas en comandos de dispositivo
  - Comparación constant-time
  - Timeout protection (500ms)
  - Cache de public keys

### 6. SHA-256 Checksum (Binary Integrity)

- **Middleware**: checksumValidationMiddleware
- **Funcionalidad**:
  - Validación de checksums en descargas
  - Cache Redis de checksums (24h TTL)
  - Logging de validaciones

### 7. Replay Attack Prevention

- **Funcionalidad**:
  - Cache LRU para nonces (10,000 entradas)
  - TTL de 15 minutos
  - Validación de timestamps (5 min window)

## Uso

### Inicialización

` ypescript
import { integrateGDPRSecurity } from './integration/gdprSecurityIntegration.js';
import { initializeSecurityComponents } from './integration/initializeSecurity.js';

// En server/index.ts
await initializeSecurityComponents();
integrateGDPRSecurity(app);
`

### Health Check

`ash
curl http://localhost:3002/api/health/security
`

Respuesta:
`json
{
  \"ed25519\": \"healthy\",
  \"verification\": \"healthy\",
  \"cache\": \"healthy\",
  \"r2\": \"healthy\",
  \"database\": \"healthy\",
  \"timestamp\": \"2026-09-01T12:00:00Z\"
}
`

## Rutas Disponibles

| Endpoint                      | Método | Descripción                        |
| ----------------------------- | ------ | ---------------------------------- |
| /api/verification/send        | POST   | Enviar código de verificación      |
| /api/verification/verify      | POST   | Verificar código                   |
| /api/gdpr/export/request      | POST   | Solicitar exportación de datos     |
| /api/gdpr/export/download/:id | GET    | Descargar exportación              |
| /api/gdpr/deletion/request    | POST   | Solicitar eliminación de cuenta    |
| /api/gdpr/deletion/cancel/:id | POST   | Cancelar solicitud de eliminación  |
| /api/dpa/providers            | GET    | Listar proveedores DPA             |
| /api/dpa/providers/:id        | PUT    | Actualizar estado DPA              |
| /api/health/security          | GET    | Estado de componentes de seguridad |

## Variables de Entorno Requeridas

`ash

# Database

DATABASE_URL=postgresql://...

# Redis (opcional, fallback a LRU cache)

REDIS_URL=redis://...

# R2 Storage

R2_ACCOUNT_ID=your_account_id
R2_ACCESS_KEY_ID=your_access_key
R2_SECRET_ACCESS_KEY=your_secret_key
R2_BUCKET=byebut-storage

# SendGrid (Email)

SENDGRID_API_KEY=SG.xxx

# Ed25519

DEVICE_JWT_SECRET=your_secret_here
`

## Arquitectura

`server/
├── integration/
│   ├── gdprSecurityIntegration.ts  # Registro de rutas y middleware
│   └── initializeSecurity.ts       # Inicialización de componentes
├── middleware/
│   ├── ed25519Verification.ts      # Verificación Ed25519
│   └── checksumValidation.ts       # Validación de checksums
├── services/
│   ├── verificationCodeService.ts  # Servicio de verificación
│   └── storageR2.ts                # Almacenamiento R2
├── utils/
│   ├── ed25519.ts                  # Utilidades Ed25519
│   ├── r2Storage.ts                # Utilidades R2
│   └── cacheOperations.ts          # Operaciones de cache
└── routes/
    ├── verification.ts             # Rutas de verificación
    └── ...`

## Testing

`ash

# Tests de integración

npm run test server/integration/

# Tests de seguridad

npm run test tests/security/

# Coverage

npm run test:coverage
`

## Compliance

| GDPR Article                    | Status | Component                              |
| ------------------------------- | ------ | -------------------------------------- |
| Art. 8 - Parental Consent       | ✅     | verificationCodeService                |
| Art. 17 - Right to Erasure      | ✅     | deletion_requests table                |
| Art. 20 - Data Portability      | ✅     | R2 Storage + export endpoints          |
| Art. 28 - Processor Obligations | ✅     | DPA validation middleware              |
| Art. 32 - Security              | ✅     | Ed25519 + Checksum + Replay Prevention |

## Mantenimiento

- **Rotación de claves Ed25519**: Cada 90 días
- **Limpieza de códigos expirados**: Cron cada 6 horas
- **Procesamiento de eliminaciones**: Cron diario a las 02:00 UTC
- **Verificación de DPAs**: Cron diario a las 09:00 UTC

## Monitoreo

- Logs centralizados en udit_log table
- Métricas en /api/health/security
- Alertas para:
  - DPA expirado
  - Malware detectado
  - Ataques de timing detectados
  - Webhooks duplicados
