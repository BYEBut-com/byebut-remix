# Landing Generator SaaS

Herramienta SaaS para generar landing pages procedimentales con preview en tiempo real.

## Características

- **Generación procedimental**: Crea landing pages completas a partir de un blueprint
- **Preview en tiempo real**: Visualiza la landing mientras la configuras
- **Export HTML/CSS**: Descarga la landing como archivo HTML listo para deploy
- **Integración Mercado Pago**: Pagos SaaS en Uruguay ($29/mo)
- **Freemium**: 3 landings gratis, luego suscripción mensual

## Tech Stack

- **Frontend**: Next.js 14, React, TypeScript, Tailwind CSS
- **Backend**: Rust con Axum (módulo landing_generator de ByeBut)
- **Pagos**: Mercado Pago (Uruguay)

## Setup

### Prerrequisitos

- Node.js 18+
- Rust 1.70+
- Cuenta de Mercado Pago (Uruguay)

### Instalación

1. **Clonar el repo**:

```bash
cd generated_apps/landing_generator
```

2. **Setup del backend (Rust)**:

```bash
cd backend
cargo build
cargo run
```

El backend correrá en `http://localhost:3001`

3. **Setup del frontend (Next.js)**:

```bash
cd frontend
npm install
npm run dev
```

El frontend correrá en `http://localhost:3100`

### Variables de Entorno

**Frontend** (`.env.local`):

```env
NEXT_PUBLIC_BACKEND_URL=http://localhost:3001
```

**Backend** (en `src/main.rs` o variables de entorno):

```env
MERCADOPAGO_ACCESS_TOKEN=tu_access_token
MERCADOPAGO_PUBLIC_KEY=tu_public_key
MERCADOPAGO_WEBHOOK_SECRET=tu_webhook_secret
```

## Integración Mercado Pago

### 1. Crear preferencia de pago

El backend expone el endpoint `/api/subscription/create` que crea una preferencia de pago:

```bash
curl -X POST http://localhost:3001/api/subscription/create \
  -H "Content-Type: application/json" \
  -d '{
    "email": "usuario@example.com",
    "plan": "pro"
  }'
```

Respuesta:

```json
{
  "id": "preference_id",
  "init_point": "https://mercadopago.com.uy/checkout?preference_id=...",
  "sandbox_init_point": "https://sandbox.mercadopago.com.uy/checkout?preference_id=..."
}
```

### 2. Configurar Webhook

Configura el webhook en Mercado Pago apuntando a:

```
https://tu-dominio.com/api/mercado-pago/webhook
```

El webhook reenvía las notificaciones al backend en `/api/payments/webhook`.

### 3. Estados de pago

- `pending`: Pago pendiente
- `approved`: Pago aprobado (activar suscripción)
- `rejected`: Pago rechazado

## Pricing

- **Free**: 3 landings gratis
- **Pro**: $29/mo (landings ilimitadas)

## Deployment

### Frontend (Vercel)

1. Conectar el repo a Vercel
2. Configurar variable `NEXT_PUBLIC_BACKEND_URL`
3. Deploy automático en cada push

### Backend (Railway/Fly.io)

1. Crear proyecto en Railway/Fly.io
2. Configurar variables de entorno de Mercado Pago
3. Deploy del servicio Rust

### Mercado Pago

1. Crear aplicación en Mercado Pago Developers
2. Configurar webhook URL
3. Copiar ACCESS_TOKEN y PUBLIC_KEY al backend

## Desarrollo

### Backend

```bash
cd backend
cargo run
```

### Frontend

```bash
cd frontend
npm run dev
```

## Estructura del Proyecto

```
landing_generator/
├── frontend/          # Next.js frontend
│   ├── src/
│   │   ├── app/
│   │   │   ├── api/mercado-pago/webhook/  # Webhook proxy
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx                  # Landing generator UI
│   │   │   └── globals.css
│   │   ├── components/
│   │   └── lib/
│   ├── package.json
│   ├── tsconfig.json
│   └── next.config.js
├── backend/           # Rust backend
│   ├── src/
│   │   └── main.rs    # Landing generator + Mercado Pago
│   └── Cargo.toml
└── README.md
```

## Licencia

Copyright © 2026 ByeBut. Todos los derechos reservados.
