# Guía de Gestión de Pagos Recibidos para ByeBut

## 📋 APIs de Gestión de Pagos

Mercado Pago ofrece APIs específicas para buscar, filtrar y obtener información detallada de pagos recibidos, lo cual es fundamental para:

- Reconciliación de pagos
- Analytics financieros
- Dashboard administrativo
- Soporte al cliente
- Reportes y auditoría

## 🔧 APIs Disponibles

### 1. Obtener Pago por ID

**Endpoint:** `GET /v1/payments/<payment_id>`

**Uso en ByeBut:** Obtener detalles completos de un pago específico

```typescript
// server/services/mercadoPago.ts
export async function getPaymentById(paymentId: string) {
  try {
    const payment = await paymentClient.get({ id: paymentId });
    return payment;
  } catch (error) {
    console.error('[MercadoPago] Error fetching payment:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Failed to fetch payment'
    );
  }
}
```

**Endpoint Backend:**

```typescript
// server/routes/payments.ts
router.get('/payment/:paymentId', requireAuth, async (req: Request, res: Response) => {
  try {
    const { paymentId } = req.params;
    
    const payment = await getPaymentById(paymentId);
    
    res.status(200).json({
      success: true,
      payment,
    });
  } catch (error) {
    console.error('[Payments] Error fetching payment:', error);
    res.status(500).json({
      error: 'PAYMENT_FETCH_FAILED',
      message: error instanceof Error ? error.message : 'Failed to fetch payment',
    });
  }
});
```

### 2. Buscar Pagos (Payment Search)

**Endpoint:** `GET /v1/payments/search`

**Uso en ByeBut:** Búsqueda avanzada con múltiples filtros

```typescript
// server/services/mercadoPago.ts
export async function searchPayments(params: {
  externalReference?: string;
  status?: string;
  payerId?: string;
  paymentMethodId?: string;
  beginDate?: string;
  endDate?: string;
  limit?: number;
  offset?: number;
}) {
  try {
    const searchParams: any = {
      limit: params.limit || 50,
      offset: params.offset || 0,
    };

    if (params.externalReference) {
      searchParams.external_reference = params.externalReference;
    }

    if (params.status) {
      searchParams.status = params.status;
    }

    if (params.payerId) {
      searchParams['payer.id'] = params.payerId;
    }

    if (params.paymentMethodId) {
      searchParams.payment_method_id = params.paymentMethodId;
    }

    if (params.beginDate) {
      searchParams.begin_date = params.beginDate;
    }

    if (params.endDate) {
      searchParams.end_date = params.endDate;
    }

    const payments = await paymentClient.search({
      body: searchParams,
    });

    return payments;
  } catch (error) {
    console.error('[MercadoPago] Error searching payments:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Failed to search payments'
    );
  }
}
```

## 📊 Filtros de Búsqueda Disponibles

### Filtros Principales

| Filtro | Descripción | Ejemplo | Uso en ByeBut |
|--------|-------------|---------|---------------|
| `external_reference` | Referencia externa del pago | `BB-FAM-123456` | Buscar por suscripción |
| `payer.id` | ID del pagador | `123456789` | Buscar por cliente |
| `installments` | Cantidad de cuotas | `12` | Pagos a plazos |
| `payment_method_id` | Medio de pago | `visa` | Análisis por método |
| `payment_type_id` | Tipo de medio | `credit_card` | Tarjeta vs efectivo |
| `operation_type` | Tipo de operación | `recurring_payment` | Pagos recurrentes |
| `processing_mode` | Modo de procesamiento | `gateway` | Gateway vs agregador |
| `status` | Estado del pago | `approved` | Pagos aprobados |
| `status_detail` | Detalle del estado | `accredited` | Detalle específico |

### Filtros por Fechas

| Filtro | Descripción | Ejemplo |
|--------|-------------|---------|
| `begin_date` | Fecha de inicio (ISO 8601) | `2026-08-14T00:00:00.000-03:00` |
| `end_date` | Fecha de fin (ISO 8601) | `2026-08-15T23:59:59.999-03:00` |
| `range` | Campo de fecha a buscar | `date_created` o `date_last_updated` |
| `sort` | Ordenamiento | `desc` o `asc` |
| `criteria` | Criterio de ordenamiento | `date_last_updated` |

### Variables de Tiempo Relativo

| Variable | Descripción | Rango |
|----------|-------------|-------|
| `NOW` | Fecha actual | - |
| `NOW-5MINUTES` | Hace 5 minutos | 1-60 minutos |
| `NOW-2HOURS` | Hace 2 horas | 1-24 horas |
| `NOW-1WEEK` | Hace 1 semana | 1-8 semanas |
| `NOW-30DAYS` | Hace 30 días | 1-365 días |

**Ejemplo:**

```typescript
// Pagos actualizados en las últimas 24 horas
const recentPayments = await searchPayments({
  beginDate: 'NOW-24HOURS',
  endDate: 'NOW',
  range: 'date_last_updated',
  sort: 'date_last_updated',
  criteria: 'desc',
  limit: 100,
});
```

## 🎯 Casos de Uso para ByeBut

### 1. Reconciliación de Suscripciones

Buscar pagos asociados a una suscripción específica:

```typescript
// server/services/reconciliation.ts
export async function getPaymentsBySubscription(externalReference: string) {
  const payments = await searchPayments({
    externalReference,
    status: 'approved',
    limit: 100,
  });

  return payments.results;
}
```

### 2. Dashboard de Pagos Recientes

Mostrar pagos de las últimas 24 horas:

```typescript
// server/routes/analytics.ts
router.get('/payments/recent', requireAuth, async (req: Request, res: Response) => {
  try {
    const payments = await searchPayments({
      beginDate: 'NOW-24HOURS',
      endDate: 'NOW',
      range: 'date_created',
      sort: 'date_created',
      criteria: 'desc',
      limit: 50,
    });

    res.status(200).json({
      success: true,
      payments: payments.results,
      total: payments.paging.total,
    });
  } catch (error) {
    console.error('[Analytics] Error fetching recent payments:', error);
    res.status(500).json({
      error: 'ANALYTICS_ERROR',
      message: error instanceof Error ? error.message : 'Failed to fetch recent payments',
    });
  }
});
```

### 3. Analytics por Medio de Pago

Analizar qué medios de pago usan los clientes:

```typescript
// server/services/analytics.ts
export async function getPaymentsByMethod(paymentMethodId: string) {
  const payments = await searchPayments({
    paymentMethodId,
    status: 'approved',
    beginDate: 'NOW-30DAYS',
    endDate: 'NOW',
    limit: 1000,
  });

  return payments.results;
}
```

### 4. Pagos de un Cliente Específico

Historial de pagos de un cliente:

```typescript
// server/services/customerService.ts
export async function getCustomerPayments(payerId: string) {
  const payments = await searchPayments({
    'payer.id': payerId,
    limit: 100,
  });

  return payments.results;
}
```

### 5. Pagos Recurrentes

Identificar pagos recurrentes:

```typescript
// server/services/analytics.ts
export async function getRecurringPayments() {
  const payments = await searchPayments({
    operation_type: 'recurring_payment',
    status: 'approved',
    beginDate: 'NOW-30DAYS',
    endDate: 'NOW',
    limit: 1000,
  });

  return payments.results;
}
```

## 📄 Paginación de Resultados

### Atributos de Paginación

| Atributo | Descripción | Ejemplo |
|----------|-------------|---------|
| `limit` | Cantidad de registros devueltos | `30` |
| `offset` | Posición desde donde comenzar | `0` (primer página) |
| `total` | Cantidad total de resultados | `1234` |

### Implementación de Paginación

```typescript
// server/services/mercadoPago.ts
export async function searchPaymentsPaginated(params: {
  externalReference?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}) {
  const pageSize = params.pageSize || 50;
  const offset = (params.page || 0) * pageSize;

  const payments = await searchPayments({
    ...params,
    limit: pageSize,
    offset,
  });

  return {
    results: payments.results,
    pagination: {
      currentPage: params.page || 0,
      pageSize,
      total: payments.paging.total,
      totalPages: Math.ceil(payments.paging.total / pageSize),
    },
  };
}
```

### Endpoint de Paginación

```typescript
// server/routes/payments.ts
router.get('/payments/search', requireAuth, async (req: Request, res: Response) => {
  try {
    const {
      externalReference,
      status,
      page = 0,
      pageSize = 50,
    } = req.query;

    const result = await searchPaymentsPaginated({
      externalReference: externalReference as string,
      status: status as string,
      page: parseInt(page as string),
      pageSize: parseInt(pageSize as string),
    });

    res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error('[Payments] Error searching payments:', error);
    res.status(500).json({
      error: 'SEARCH_FAILED',
      message: error instanceof Error ? error.message : 'Failed to search payments',
    });
  }
});
```

## 📈 Analytics Avanzados

### Métricas de Ingresos

```typescript
// server/services/analytics.ts
export async function getRevenueMetrics(startDate: Date, endDate: Date) {
  const payments = await searchPayments({
    status: 'approved',
    beginDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
    limit: 10000,
  });

  const totalRevenue = payments.results.reduce((sum, payment) => {
    return sum + (payment.transaction_amount || 0);
  }, 0);

  const byMethod = payments.results.reduce((acc, payment) => {
    const method = payment.payment_method_id || 'unknown';
    acc[method] = (acc[method] || 0) + (payment.transaction_amount || 0);
    return acc;
  }, {} as Record<string, number>);

  return {
    totalRevenue,
    totalPayments: payments.paging.total,
    averageTicket: totalRevenue / payments.paging.total,
    byMethod,
  };
}
```

### Tasa de Aprobación por Método

```typescript
// server/services/analytics.ts
export async function getApprovalRateByMethod(startDate: Date, endDate: Date) {
  const approvedPayments = await searchPayments({
    status: 'approved',
    beginDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
    limit: 10000,
  });

  const rejectedPayments = await searchPayments({
    status: 'rejected',
    beginDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
    limit: 10000,
  });

  const byMethod = {};

  approvedPayments.results.forEach(payment => {
    const method = payment.payment_method_id || 'unknown';
    if (!byMethod[method]) {
      byMethod[method] = { approved: 0, rejected: 0 };
    }
    byMethod[method].approved++;
  });

  rejectedPayments.results.forEach(payment => {
    const method = payment.payment_method_id || 'unknown';
    if (!byMethod[method]) {
      byMethod[method] = { approved: 0, rejected: 0 };
    }
    byMethod[method].rejected++;
  });

  const approvalRates = Object.entries(byMethod).map(([method, counts]) => ({
    method,
    approvalRate: counts.approved / (counts.approved + counts.rejected),
    total: counts.approved + counts.rejected,
  }));

  return approvalRates;
}
```

## 🔍 Búsqueda por Cliente

### Búsqueda por Email de Payer

```typescript
// server/services/customerService.ts
export async function searchPaymentsByEmail(payerEmail: string) {
  // Mercado Pago search no busca por email directamente
  // Necesitamos buscar por external_reference que incluye email
  // O usar payer.id si lo tenemos guardado
  
  const payments = await searchPayments({
    limit: 100,
  });

  // Filtrar por email en resultados
  const filtered = payments.results.filter(payment => 
    payment.payer?.email === payerEmail
  );

  return filtered;
}
```

### Historial Completo de Suscripción

```typescript
// server/services/subscriptionService.ts
export async function getSubscriptionPaymentHistory(externalReference: string) {
  const payments = await searchPayments({
    externalReference,
    limit: 100,
  });

  // Ordenar por fecha
  const sorted = payments.results.sort((a, b) => 
    new Date(b.date_created).getTime() - new Date(a.date_created).getTime()
  );

  return sorted;
}
```

## 📝 Caching de Resultados

### Implementación de Caché

```typescript
// server/services/paymentCache.ts
import { supabaseAdmin } from './supabaseClient.js';

export async function getCachedPayments(cacheKey: string) {
  const { data } = await supabaseAdmin
    .from('payment_search_cache')
    .select('*')
    .eq('cache_key', cacheKey)
    .single();

  if (data && new Date(data.expires_at) > new Date()) {
    return JSON.parse(data.results);
  }

  return null;
}

export async function cachePayments(cacheKey: string, results: any, ttlSeconds: number = 300) {
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();

  await supabaseAdmin.from('payment_search_cache').upsert({
    cache_key: cacheKey,
    results: JSON.stringify(results),
    expires_at: expiresAt,
    updated_at: new Date().toISOString(),
  });
}
```

### Búsqueda con Caché

```typescript
// server/services/mercadoPago.ts
export async function searchPaymentsWithCache(params: any) {
  const cacheKey = `payment_search_${JSON.stringify(params)}`;
  
  // Intentar obtener del caché
  const cached = await getCachedPayments(cacheKey);
  if (cached) {
    return cached;
  }

  // Si no está en caché, buscar en API
  const payments = await searchPayments(params);
  
  // Guardar en caché (5 minutos)
  await cachePayments(cacheKey, payments, 300);
  
  return payments;
}
```

## 🧪 Testing de Búsqueda

### Tests de Búsqueda

```typescript
// tests/payment-search.test.ts
describe('Payment Search', () => {
  test('search by external reference', async () => {
    const payments = await searchPayments({
      externalReference: 'BB-FAM-123456',
    });

    expect(payments.results).toBeDefined();
    expect(payments.results.length).toBeGreaterThan(0);
  });

  test('search by status approved', async () => {
    const payments = await searchPayments({
      status: 'approved',
      limit: 10,
    });

    expect(payments.results.every(p => p.status === 'approved')).toBe(true);
  });

  test('search by date range', async () => {
    const beginDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const endDate = new Date().toISOString();

    const payments = await searchPayments({
      beginDate,
      endDate,
      range: 'date_created',
    });

    expect(payments.results).toBeDefined();
  });

  test('pagination', async () => {
    const page1 = await searchPaymentsPaginated({ page: 0, pageSize: 10 });
    const page2 = await searchPaymentsPaginated({ page: 1, pageSize: 10 });

    expect(page1.results.length).toBe(10);
    expect(page2.results.length).toBeGreaterThan(0);
    expect(page1.results[0].id).not.toBe(page2.results[0].id);
  });
});
```

## 📊 Dashboard de Pagos

### Endpoint de Dashboard

```typescript
// server/routes/dashboard.ts
router.get('/dashboard/payments', requireAuth, async (req: Request, res: Response) => {
  try {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [
      recentPayments,
      revenueMetrics,
      approvalRates,
      recurringPayments,
    ] = await Promise.all([
      searchPayments({
        beginDate: 'NOW-24HOURS',
        endDate: 'NOW',
        limit: 50,
      }),
      getRevenueMetrics(thirtyDaysAgo, now),
      getApprovalRateByMethod(thirtyDaysAgo, now),
      getRecurringPayments(),
    ]);

    res.status(200).json({
      success: true,
      dashboard: {
        recentPayments: recentPayments.results,
        revenue: revenueMetrics,
        approvalRates,
        recurringPayments: recurringPayments.length,
      },
    });
  } catch (error) {
    console.error('[Dashboard] Error fetching payment dashboard:', error);
    res.status(500).json({
      error: 'DASHBOARD_ERROR',
      message: error instanceof Error ? error.message : 'Failed to fetch dashboard',
    });
  }
});
```

## ✅ Checklist de Implementación

### Backend
- [ ] Implementar getPaymentById
- [ ] Implementar searchPayments con filtros
- [ ] Implementar búsqueda por fechas
- [ ] Implementar paginación
- [ ] Implementar caché de búsquedas
- [ ] Crear endpoints de dashboard
- [ ] Implementar analytics de ingresos
- [ ] Implementar tasas de aprobación

### Frontend
- [ ] Crear componente de búsqueda de pagos
- [ ] Implementar filtros en UI
- [ ] Crear dashboard de pagos
- [ ] Implementar paginación en UI
- [ ] Visualizar analytics
- [ ] Exportar datos

### Base de Datos
- [ ] Crear tabla de caché de búsquedas
- [ ] Crear índices de performance
- [ ] Implementar migración
- [ ] Configurar TTL de caché

### Testing
- [ ] Tests de búsqueda por filtros
- [ ] Tests de paginación
- [ ] Tests de caché
- [ ] Tests de analytics
- [ ] Tests de performance

### Documentation
- [ ] Documentar filtros disponibles
- [ ] Documentar casos de uso
- [ ] Crear guía de dashboard
- [ ] Documentar API de búsqueda

## 🎯 Resumen de Beneficios

**Para ByeBut:**
- Reconciliación automática de pagos
- Dashboard administrativo completo
- Analytics financieros detallados
- Soporte al cliente mejorado
- Reportes y auditoría facilitados

**Para Clientes:**
- Historial de pagos visible
- Transparencia en transacciones
- Soporte más rápido
- Confianza en el sistema

La implementación de la API de gestión de pagos recibidos proporciona a ByeBut capacidades avanzadas de reconciliación, analytics y dashboard administrativo, mejorando significativamente la gestión financiera y el soporte al cliente.