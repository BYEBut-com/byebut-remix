# 🚫 Guía ESLint Cross-Module Rules

## El Problema

Con 3 arquitecturas diferentes (frontend Next.js, backend Node.js, sidecar Rust), el código puede mezclarse:

```typescript
// ❌ FORBIDDEN en landing-next:
import { mercadoPagoService } from 'server/services'; // Backend code en frontend!
import { swarmAI } from 'rust-sidecar'; // Rust en frontend!

// ❌ FORBIDDEN en server:
import { UserProfile } from 'landing-next/src/components'; // Frontend en backend!
import { MobileUI } from 'landing-next/src/components/mobile'; // SPA code en API!
```

**Resultado**: Archivos que no se pueden ejecutar, builds rotos, confusión en desarrollo.

## Solución Implementada

### Landing-Next (Frontend)

```json
{
  "rules": {
    "no-restricted-imports": [
      "error",
      {
        "patterns": [
          {
            "group": ["../server/**", "../../server/**"],
            "message": "❌ FORBIDDEN: Cannot import from server in frontend. Use API calls instead."
          },
          {
            "group": ["server/*", "rust-sidecar/*"],
            "message": "❌ FORBIDDEN: Cannot import from backend modules in frontend."
          }
        ]
      }
    ]
  }
}
```

**Bloqueados**:

- ❌ `import { authService } from 'server/services'`
- ❌ `import { API } from '../../server/api'`
- ❌ `import { rustModule } from 'rust-sidecar'`

**Permitidos**:

- ✅ `import { API } from '@/lib/api'` (HTTP calls)
- ✅ `import { Button } from '@/components/ui'` (local imports)
- ✅ `import axios from 'axios'` (external)

### Server (Backend)

```json
{
  "rules": {
    "no-restricted-imports": [
      "error",
      {
        "patterns": [
          {
            "group": ["../landing-next/**", "../../landing-next/**"],
            "message": "❌ FORBIDDEN: Cannot import from landing-next in backend. Use types only."
          },
          {
            "group": ["landing-next/*", "rust-sidecar/*"],
            "message": "❌ FORBIDDEN: Cannot import from other modules in backend."
          }
        ]
      }
    ]
  }
}
```

**Bloqueados**:

- ❌ `import { Button } from 'landing-next/src/components'`
- ❌ `import { themes } from 'landing-next/src/lib/theme'`
- ❌ `import { rustModule } from 'rust-sidecar'`

**Permitidos**:

- ✅ `import type { User } from 'landing-next/src/types'` (types only)
- ✅ `import { auth } from '@/services'` (local services)
- ✅ `import axios from 'axios'` (external)

## ¿Cómo Funciona?

### 1. Detecta patterns prohibidos

```typescript
import { Button } from 'server/services'; // ❌ Match!
```

### 2. ESLint valida en save

```
❌ FORBIDDEN: Cannot import from server in frontend. Use API calls instead.
```

### 3. Previene el error en runtime

```bash
npm run lint  # Falla antes de build

# Output:
# landing-next/src/pages/dashboard.tsx
# Line 5: ❌ Cannot import from server in frontend
# Fix: Use HTTP API calls instead
```

## Casos de Uso

### ✅ Correcto en Frontend

```typescript
// landing-next/src/pages/dashboard.tsx

// Importar del frontend
import { DashboardLayout } from '@/components/layouts';
import { useAuth } from '@/hooks/useAuth';
import { apiClient } from '@/lib/api';

// Llamar backend vía HTTP
const response = await apiClient.post('/api/payments', { ... });
const data = response.data; // Tipado si tienes @types response
```

### ❌ Incorrecto (ESLint lo bloquea)

```typescript
// landing-next/src/pages/dashboard.tsx

// ❌ No puedes hacer esto:
import { mercadoPago } from 'server/services'; // FORBIDDEN
import { paymentProcessor } from '../../server/routes'; // FORBIDDEN

// Tienes que hacer esto:
const response = await fetch('/api/payments', { ... });
```

### ✅ Correcto en Backend

```typescript
// server/routes/payments.ts

// Importar del backend
import { mercadoPago } from '@/services';
import { validateAuth } from '@/middleware';
import type { User } from 'landing-next/src/types'; // Tipos OK

// Implementar la lógica
export const handlePayment = async (userId: User['id']) => {
  const result = await mercadoPago.process(...);
  return result;
};
```

### ❌ Incorrecto (ESLint lo bloquea)

```typescript
// server/routes/payments.ts

// ❌ No puedes hacer esto:
import { DashboardComponent } from 'landing-next/src/components'; // FORBIDDEN
import { Button } from 'landing-next/src/components/ui'; // FORBIDDEN

// Tienes que hacer esto:
import type { PaymentStatus } from 'landing-next/src/types'; // Solo tipos
const status: PaymentStatus = 'completed';
```

## Comunicación Entre Módulos

### Frontend → Backend

```typescript
// landing-next/src/lib/api.ts
export const apiClient = {
  post: (endpoint: string, data: any) =>
    fetch(`/api${endpoint}`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};

// landing-next/src/components/PaymentForm.tsx
import { apiClient } from '@/lib/api';

const handlePayment = async (amount: number) => {
  const response = await apiClient.post('/payments', { amount });
  return response.json();
};
```

### Backend → Frontend (SSR/SSG)

```typescript
// server/routes/user.ts
export const getUserData = (userId: string) => {
  // Implementación backend
  return { id: userId, name: '...' };
};
```

```typescript
// landing-next/src/app/profile/page.tsx (SSR)
import { getUserData } from '@/lib/server-calls'; // Server call

export default async function ProfilePage({ params }) {
  const user = await getUserData(params.id);
  return <div>{user.name}</div>;
}
```

## Validación

### Ejecutar lint

```bash
# Validar frontend
cd landing-next && npm run lint

# Validar backend
npm run lint
```

### Pre-commit hook

```bash
#!/bin/bash
# .husky/pre-commit

npm run lint  # Falla si hay imports prohibidos
```

### CI/CD

```yaml
# .github/workflows/ci.yml
- name: ESLint Check
  run: npm run lint
  # Falla el build si hay imports prohibidos
```

## Excepciones Permitidas

### En Frontend (Importar SOLO tipos del backend)

```typescript
// landing-next/src/types/api.ts
import type { User, Product } from 'server/types'; // ✅ Types OK

export interface DashboardData {
  user: User;
  products: Product[];
}
```

### Tipos compartidos (Recomendado)

Crear carpeta compartida para tipos:

```
shared/
├── types/
│   ├── user.ts
│   ├── payment.ts
│   └── index.ts
```

```typescript
// landing-next/src/components/Profile.tsx
import type { User } from '@/../shared/types'; // ✅

// server/routes/user.ts
import type { User } from '@/../shared/types'; // ✅
```

## Patrones de Comunicación

```
Frontend (landing-next/)
    ↓ HTTP/REST (importar types/api.ts)
    ↓
Backend (server/)
    ↓ HTTP/WebSocket
    ↓
Rust Sidecar (rust-sidecar/)
```

**Cada módulo es independiente**:

- Frontend: React, Next.js, client-side
- Backend: Node.js, Express, server-side
- Rust: Actix, high-performance

## Configuración Completa

### landing-next/.eslintrc.json

```json
{
  "rules": {
    "no-restricted-imports": [
      "error",
      {
        "patterns": [
          {
            "group": ["../server/**", "../../server/**"],
            "message": "❌ Cannot import from server in frontend"
          },
          {
            "group": ["server/*", "rust-sidecar/*"],
            "message": "❌ Cannot import from backend modules"
          }
        ]
      }
    ]
  }
}
```

### .eslintrc.json (Backend)

```json
{
  "rules": {
    "no-restricted-imports": [
      "error",
      {
        "patterns": [
          {
            "group": ["../landing-next/**", "../../landing-next/**"],
            "message": "❌ Cannot import from landing-next in backend"
          },
          {
            "group": ["landing-next/*", "rust-sidecar/*"],
            "message": "❌ Cannot import from other modules"
          }
        ]
      }
    ]
  }
}
```

## Troubleshooting

### Problema: "Cannot import server module"

```typescript
// ❌ Intento:
import { service } from 'server/services';

// ✅ Solución:
const data = await fetch('/api/service').then((r) => r.json());
```

### Problema: Necesito una función del backend

```typescript
// ❌ NO PUEDES:
import { mercadoPago } from 'server/services';

// ✅ HAZLO:
// 1. Crea endpoint en server/routes/
export const POST = async (req) => {
  const result = await mercadoPago.process(...);
  return new Response(JSON.stringify(result));
};

// 2. Llama desde frontend
const response = await fetch('/api/mercado-pago', { method: 'POST' });
```

### Problema: Necesito tipos compartidos

```typescript
// ✅ Crea archivo compartido:
// shared/types/payment.ts
export interface Payment {
  id: string;
  amount: number;
  status: 'pending' | 'completed' | 'failed';
}

// landing-next - importa tipos
import type { Payment } from '@/../shared/types';

// server - importa tipos
import type { Payment } from '@/../shared/types';
```

---

**Resultado**: Arquitectura clara, módulos independientes, errores detectados antes del build.
