# Guía de Migración a API Orders Mercado Pago

## 📋 Por Qué Migrar a Orders API

### Preferencias API (Legacy) vs Orders API (Enterprise)

| Característica | Preference API | Orders API |
|---------------|---------------|------------|
| **Control de orden** | Básico | Avanzado |
| **Gestión de estados** | Limitada | Completa |
| **Webhooks** | Básicos | Avanzados |
| **Reconciliación** | Manual | Automática |
| **Escalabilidad** | Media | Alta |
| **Metadatos** | Básicos | Enriquecidos |
| **Expiración** | Manual | Automática |
| **Enterprise-ready** | ❌ | ✅ |

### Beneficios para ByeBut Enterprise

1. **Mayor Robustez**: Manejo avanzado de estados y errores
2. **Mejor Control**: Ciclo de vida completo de órdenes
3. **Escalabilidad**: Diseñado para volúmenes enterprise
4. **Integración Webhooks**: Mejor sincronización con notificaciones
5. **Reconciliación Automática**: Tracking automático de transacciones
6. **Metadatos Enriquecidos**: Soporte para tracking empresarial

## 🔧 Cambios Técnicos Implementados

### 1. Servicio Mercado Pago

**Nuevas Importaciones:**
```typescript
import { Order } from 'mercadopago';
const orderClient = new Order(client);
```

**Nueva Función Principal:**
```typescript
export async function createOrder(params: {
  items: Array<{ title: string; quantity: number; unitPrice: number; currencyId: string }>;
  payerEmail: string;
  externalReference?: string;
  backUrls?: { success: string; failure: string; pending: string };
  autoReturn?: 'approved' | 'all';
}): Promise<{
  id: string;
  initPoint: string;
  sandboxInitPoint: string;
  orderStatus: string; // Nuevo campo
}>
```

**Función de Soporte:**
```typescript
export async function getOrder(orderId: string)
```

**Legacy Marcado como Deprecated:**
```typescript
/**
 * @deprecated Use createOrder for enterprise robustness
 */
export async function createCheckoutPreference(...)
```

### 2. Endpoints Actualizados

**POST /api/payments/checkout**
- Ahora usa `createOrder` en lugar de `createCheckoutPreference`
- Retorna `order` en lugar de `preference`
- Incluye campo `apiType: 'orders-api'`

**GET /api/payments/order/:orderId** (NUEVO)
- Obtiene detalles de orden por ID
- Proporciona tracking avanzado de estados

### 3. Webhooks Mejorados

**Merchant Order Events:**
- Handler mejorado para eventos de órdenes
- Logging detallado de estados de orden
- Integración con sistema de reconciliación

## 📊 Comparación de Estructuras

### Preference API Request
```json
{
  "items": [
    {
      "title": "ByeBut Premium",
      "quantity": 1,
      "unit_price": 29.99,
      "currency_id": "ARS"
    }
  ],
  "payer": {
    "email": "customer@example.com"
  },
  "external_reference": "BB-ONCE-123456789",
  "back_urls": {
    "success": "https://byebut.com/success",
    "failure": "https://byebut.com/failure",
    "pending": "https://byebut.com/pending"
  },
  "auto_return": "approved"
}
```

### Orders API Request
```json
{
  "type": "online",
  "prefer_network": "all",
  "external_reference": "BB-ORDER-123456789",
  "title": "ByeBut Purchase",
  "description": "Digital wellness platform purchase",
  "expiration_date": "2026-08-15T15:30:00.000Z",
  "total_amount": 29.99,
  "items": [
    {
      "sku_number": "byebut-premium",
      "title": "ByeBut Premium",
      "description": "ByeBut Premium",
      "unit_price": 29.99,
      "quantity": 1,
      "currency_id": "ARS",
      "total_amount": 29.99
    }
  ],
  "payer": {
    "email": "customer@example.com"
  },
  "back_urls": {
    "success": "https://byebut.com/success",
    "failure": "https://byebut.com/failure",
    "pending": "https://byebut.com/pending"
  },
  "notification_url": "https://byebut.vercel.app/api/mercado-pago/webhook",
  "metadata": {
    "integration": "byebut-platform",
    "api_version": "v1",
    "enterprise_mode": true
  }
}
```

## 🔄 Flujo de Migración

### 1. Backend (Completado ✅)
- [x] Importar Order de mercadopago
- [x] Implementar createOrder con campos enterprise
- [x] Implementar getOrder para tracking
- [x] Marcar createCheckoutPreference como deprecated
- [x] Actualizar endpoints para usar Orders API
- [x] Mejorar handler de merchant_order

### 2. Frontend (Pendiente)
- [ ] Actualizar llamadas a /api/payments/checkout
- [ ] Manejar nuevo campo orderStatus
- [ ] Implementar tracking de orden con /api/payments/order/:id
- [ ] Actualizar UI para mostrar estados de orden

### 3. Testing (Pendiente)
- [ ] Probar creación de orden en sandbox
- [ ] Verificar webhooks de merchant_order
- [ ] Probar tracking de estados de orden
- [ ] Validar metadatos enterprise

### 4. Documentación (Completado ✅)
- [x] Actualizar guía principal con Orders API
- [x] Crear guía específica de migración
- [x] Documentar diferencias API
- [x] Actualizar ejemplos de código

## 🧪 Testing de Orders API

### Test 1: Creación de Orden
```bash
curl -X POST http://localhost:3002/api/payments/checkout \
  -H "Content-Type: application/json" \
  -d '{
    "items": [{
      "title": "ByeBut Premium",
      "quantity": 1,
      "unitPrice": 29.99,
      "currencyId": "ARS"
    }],
    "payerEmail": "test@example.com"
  }'
```

**Respuesta esperada:**
```json
{
  "success": true,
  "order": {
    "id": "123456789",
    "initPoint": "https://www.mercadopago.com/checkout/v1/redirect?order_id=123456789",
    "sandboxInitPoint": "https://sandbox.mercadopago.com/checkout/v1/redirect?order_id=123456789",
    "orderStatus": "created"
  },
  "apiType": "orders-api"
}
```

### Test 2: Obtener Detalles de Orden
```bash
curl http://localhost:3002/api/payments/order/123456789
```

### Test 3: Webhook de Merchant Order
```bash
curl -X POST http://localhost:3002/api/payments/webhook \
  -H "Content-Type: application/json" \
  -H "x-signature: test_signature" \
  -d '{
    "id": "event-123",
    "topic": "merchant_order",
    "resource": "/merchant_orders/123456789",
    "action": "updated",
    "receivedAt": "2026-08-14T15:30:00.000Z"
  }'
```

## 📋 Estados de Orden (Orders API)

| Estado | Descripción | Acción ByeBut |
|--------|-------------|---------------|
| `created` | Orden creada | Esperar procesamiento |
| `approved` | Orden aprobada | Provisionar servicio |
| `rejected` | Orden rechazada | Notificar usuario |
| `cancelled` | Orden cancelada | Actualizar estado |
| `expired` | Orden expirada | Ofrecer recreación |
| `in_process` | En procesamiento | Esperar actualización |

## ⚠️ Consideraciones Importantes

### Compatibilidad
- **Preferencia API legacy**: Mantenida por compatibilidad (deprecated)
- **Webhooks existentes**: Continúan funcionando
- **Base de datos**: No requiere cambios estructurales

### Performance
- **Orders API**: Mejor performance para alto volumen
- **Latencia**: Similar a Preference API
- **Concurrencia**: Mejor manejo de operaciones simultáneas

### Monitoreo
- **Order tracking**: Nuevo endpoint para monitoreo
- **Merchant order webhooks**: Mayor visibilidad de estados
- **Audit trail**: Mejor registro de transacciones

## 🚀 Ventajas Enterprise para ByeBut

### 1. Escalabilidad
- Manejo eficiente de picos de tráfico
- Soporte para miles de transacciones simultáneas
- Optimizado para crecimiento empresarial

### 2. Control Granular
- Tracking detallado de cada orden
- Estados específicos para cada etapa
- Capacidad de cancelación y modificación

### 3. Integración Mejorada
- Webhooks más detallados
- Notificaciones por orden específica
- Sincronización mejorada con sistemas internos

### 4. Compliance
- Mejor rastro de auditoría
- Metadatos para compliance regulatorio
- Tracking enterprise para reportes

## 📞 Soporte y Recursos

- [Orders API Documentation](https://www.mercadopago.com.uy/developers/es/docs/checkout-api/integration-configuration/orders)
- [Migration Guide](https://www.mercadopago.com.uy/developers/es/docs/checkout-api/integration-configuration/migration)
- [Mercado Pago Support](https://www.mercadopago.com.uy/developers/es/support)

## ✅ Checklist de Migración

### Backend (Completado ✅)
- [x] Importar Order API
- [x] Implementar createOrder
- [x] Implementar getOrder
- [x] Actualizar endpoints
- [x] Mejorar webhooks
- [x] Documentar cambios

### Frontend (Pendiente)
- [ ] Actualizar llamadas API
- [ ] Manejar nuevos campos
- [ ] Implementar tracking UI
- [ ] Probar integración

### Testing (Pendiente)
- [ ] Sandbox testing
- [ ] Webhook verification
- [ ] Performance testing
- [ ] Error handling validation

### Production (Pendiente)
- [ ] Configurar en panel de Mercado Pago
- [ ] Activar Orders API
- [ ] Monitoreo de órdenes
- [ ] Validar flujo completo

Esta guía asegura una migración exitosa a Orders API, proporcionando a ByeBut la robustez enterprise necesaria para su plataforma de bienestar digital.