# Architecture Overview

**Generated automatically from code** - Last updated: 2026-08-02T05:53:39.814Z

## Statistics

- **API Routes**: 137
- **Backend Services**: 10
- **Frontend Components**: 115

## Architecture Layers

### Frontend Layer (React + TypeScript)

- **Components**: 115
- **Framework**: React 19 + Vite
- **Styling**: Tailwind CSS
- **State Management**: React hooks + Supabase client

### Backend Layer (Node.js + Express)

- **API Routes**: 137
- **Services**: 10
- **Authentication**: Supabase Auth
- **Database**: PostgreSQL (Supabase)

### Sidecar Layer (Rust)

- **Framework**: Actix-web
- **Runtime**: Tokio
- **Purpose**: Heavy computations (CO₂, curfew, sentiment)

## Data Flow

```
Frontend (React, port 3000)
    ↓ HTTP/WebSocket
Backend (Express, port 3001)
    ↓ HTTP
Rust Sidecar (Actix-web, port 8080)
    ↓ SQLx
PostgreSQL (Supabase)
```

## Key Services

- **pool**: ByeBut Backend – PostgreSQL Connection Pool
- **DeviceService**: ByeBut Backend - Device Service
- **logger**: ByeBut Backend – Structured Logger
- **NonceStore**: ByeBut Backend – Nonce Store
- **backendPerformanceMonitor**: Backend Performance Monitor
