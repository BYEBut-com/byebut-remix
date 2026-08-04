# Services Documentation

**Generated automatically from code** - Last updated: 2026-08-02T05:53:39.813Z

## Overview

This document lists all backend services and their methods.

## Services

### pool

ByeBut Backend – PostgreSQL Connection Pool

- **File**: `dbPool.ts`

#### Methods

- `initializePool`
- `closePool`

### DeviceService

ByeBut Backend - Device Service

- **File**: `deviceService.ts`

#### Methods

- `getEnforcementStatus`

### logger

ByeBut Backend – Structured Logger

- **File**: `logger.ts`

#### Methods

- `sanitizeContext`
- `log`
- `info`
- `warn`
- `error`
- `debug`
- `audit`

### NonceStore

ByeBut Backend – Nonce Store

- **File**: `nonceStore.ts`

#### Methods

- `checkAndInsert`
- `forceEvict`
- `deviceNonceCount`
- `size`
- `destroy`
- `gc`

### backendPerformanceMonitor

Backend Performance Monitor

- **File**: `performanceMonitor.ts`

#### Methods

- `recordMetric`
- `isSlowOperation`
- `getMetrics`
- `getAverageMetric`
- `clear`
- `getSummary`

### RelayService

ByeBut Backend - Relay Service

- **File**: `relayService.ts`

#### Methods

- `getSessionStats`

### SidecarUnavailableError

Rust Sidecar Bridge - TypeScript/Node.js integration

- **File**: `rustBridge.ts`

#### Methods

- `generateCorrelationId`
- `createRelaySession`
- `getRelaySessionStats`
- `calculateCO2`
- `healthCheck`
- `getSidecarStatus`
- `runAgentCommand`
- `getAgentInsights`
- `getAgentStatus`
- `handleError`

### secretManager

Secret Manager Service

- **File**: `secretManager.ts`

#### Methods

- `initialize`
- `getSecret`
- `getRequiredSecret`
- `hasSecret`
- `generateSecret`
- `generateJwtSecret`
- `generateEncryptionKey`
- `hashSecret`
- `validateSecret`
- `getValidationErrors`
- `isValid`
- `getLoadedSecretNames`
- `generateSecret`
- `generateJwtSecret`
- `generateEncryptionKey`
- `hashSecret`
- `validateSecret`

### r2Config

ByeBut Storage - Cloudflare R2 (S3-compatible)

- **File**: `storageR2.ts`

#### Methods

- `keyFromUrl`
- `slice`
- `uploadFile`
- `getFile`
- `getUploadUrl`
- `getDownloadUrl`
- `deleteFile`
- `fileExists`

### supabaseAdmin

ByeBut Backend - Supabase Client (Service Role)

- **File**: `supabaseClient.ts`

