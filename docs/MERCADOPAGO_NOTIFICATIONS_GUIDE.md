# Guía de Notificaciones Adicionales Mercado Pago

## 📋 Información General

Esta guía complementa la integración principal con información adicional sobre notificaciones especiales, como Card Updater y configuración específica de suscripciones.

## 🔄 Card Updater

### ¿Qué es Card Updater?

Card Updater es una función para integraciones con pagos recurrentes que actualiza automáticamente datos de tarjetas vencidas o con datos incorrectos dentro de Mercado Pago.

### Funcionamiento

1. **Trigger**: Se desencadena a partir de un pago rechazado
2. **Verificación**: Card Updater verifica y actualiza la información de la tarjeta
3. **Resultados posibles**:
   - Genera un nuevo `card_id` (error en datos o cambio de tarjeta)
   - Mantiene el `card_id` original pero actualiza la información correcta

### Webhook de Card Updater

Cuando se actualiza una tarjeta, se envía una notificación con la siguiente estructura:

```json
{
  "action": "card.updated",
  "api_version": "v1",
  "application_id": 8339021212080291,
  "data": {
    "customer_id": "12345678-aluyasdhfyt",
    "new_card_id": 50000102202,
    "old_card_id": 50000006036
  },
  "date_created": "2024-01-11T15:23:53-03:00",
  "id": "a47fc06844bf4e418a03aeab1479c496",
  "live_mode": true,
  "type": "automatic-payments",
  "user_id": 1197520450,
  "version": 1
}
```

### Campos del Evento Card Updater

| Campo | Descripción |
|-------|-------------|
| `action` | Siempre `card.updated` - indica actualización de tarjeta |
| `api_version` | Versión de la API que envía la notificación |
| `application_id` | Identificador de la aplicación |
| `data.customer_id` | Identificador del cliente |
| `data.new_card_id` | Nuevo ID de tarjeta (puede ser igual al anterior) |
| `data.old_card_id` | ID de tarjeta anterior |
| `date_created` | Fecha de creación de la notificación |
| `id` | Identificador exclusivo del evento (evita duplicados) |
| `live_mode` | Indica si la URL es válida en producción |
| `type` | Siempre `automatic-payments` |
| `user_id` | Identificador del usuario |
| `version` | Versión del formato del evento |

### Implementación en ByeBut

El sistema ya está configurado para manejar eventos de Card Updater:

1. **Topic**: `automatic-payments`
2. **Action**: `card.updated`
3. **Procesamiento**:
   - Busca suscripción por `customer_id`
   - Actualiza `mp_payment_id` con nuevo `card_id`
   - Registra evento en `payment_events`
   - Logs de auditoría

### Configuración Requerida

Para activar Card Updater:
- [ ] Activar topic `automatic-payments` en configuración de webhooks
- [ ] Asegurar que suscripciones tengan `customer_id` asociado
- [ ] Implementar lógica de actualización de métodos de pago

## 📝 Suscripciones

### Configuración de Topics por Tipo de Suscripción

#### Suscripciones con Planes Asociados
- **Topic requerido**: `subscription_preapproval_plan`
- **Propósito**: Alertas sobre creación o actualización de Planes
- **Uso**: Cuando tienes planes predefinidos de suscripción

#### Suscripciones sin Planes Asociados
- **Topic requerido**: `subscription_preapproval`
- **Propósito**: Alertas sobre suscripciones de pago pendiente
- **Uso**: Cuando creas suscripciones personalizadas

### Configuración para ByeBut

ByeBut utiliza ambos tipos:

**Para planes familiares predefinidos:**
- Activar `subscription_preapproval_plan`
- Manejar eventos de creación/actualización de planes

**Para suscripciones enterprise personalizadas:**
- Activar `subscription_preapproval`
- Manejar eventos de suscripciones individuales

### Eventos de Suscripción

#### Preapproval Plan Events
- `created` - Nuevo plan creado
- `updated` - Plan actualizado
- `deleted` - Plan eliminado

#### Preapproval Events
- `created` - Nueva suscripción creada
- `updated` - Suscripción actualizada
- `cancelled` - Suscripción cancelada
- `paused` - Suscripción pausada

## 🔧 Configuración de Webhooks Actualizada

### Topics Configurados para ByeBut

```json
{
  "webhook_url": "https://byebut.vercel.app/api/mercado-pago/webhook",
  "events": [
    "payment",
    "preapproval",
    "preapproval_plan",
    "merchant_order",
    "automatic-payments"
  ]
}
```

### Descripción de Topics

| Topic | Descripción | Uso en ByeBut |
|-------|-------------|---------------|
| `payment` | Cambios de estado de pagos | Pagos únicos y recurrentes |
| `preapproval` | Cambios en suscripciones | Suscripciones enterprise personalizadas |
| `preapproval_plan` | Cambios en planes de suscripción | Planes familiares predefinidos |
| `merchant_order` | Órdenes comerciales | Órdenes de compra |
| `automatic-payments` | Actualizaciones de tarjetas | Card Updater para pagos recurrentes |

## 🧪 Testing de Notificaciones Especiales

### Probar Card Updater

1. **Crear suscripción recurrente** con tarjeta de prueba
2. **Simular rechazo** de pago recurrente
3. **Verificar webhook** `automatic-payments` con `action: card.updated`
4. **Confirmar actualización** en base de datos

### Probar Suscripciones

1. **Crear plan de suscripción** (preapproval_plan)
2. **Crear suscripción** asociada al plan (preapproval)
3. **Verificar webhooks** correspondientes
4. **Probar estados**: created, updated, cancelled, paused

## 📊 Monitoreo de Notificaciones Especiales

### Métricas Importantes

- **Card Updater Success Rate**: % de actualizaciones exitosas
- **Subscription Plan Changes**: Frecuencia de cambios en planes
- **Recurring Payment Success**: Tasa de éxito de pagos recurrentes
- **Notification Latency**: Tiempo entre evento y recepción

### Alertas Recomendadas

- Fallos en actualización de tarjetas
- Cancelaciones inesperadas de suscripciones
- Cambios en planes de suscripción
- Errores en webhooks de automatic-payments

## ⚠️ Consideraciones Especiales

### Card Updater

- **Solo para pagos recurrentes**: No funciona para pagos únicos
- **Requiere customer_id**: Necesario identificar la suscripción
- **Mantiene historial**: Registra old_card_id y new_card_id
- **Automático**: No requiere intervención manual

### Suscripciones

- **Topics separados**: preapproval vs preapproval_plan
- **Estado de suscripción**: Importante para acceso al servicio
- **Períodos de facturación**: Manejar fechas de renovación
- **Cancelaciones**: Procesar bajas correctamente

## 🔄 Flujo Completo con Card Updater

### 1. Pago Recurrente Inicial
- Usuario suscrito con tarjeta válida
- Primer pago exitoso
- Suscripción activa

### 2. Renovación con Tarjeta Vencida
- Intento de pago recurrente
- Pago rechazado por tarjeta vencida
- Card Updater activado automáticamente

### 3. Actualización de Tarjeta
- Card Updater verifica y actualiza tarjeta
- Webhook `automatic-payments` recibido
- Sistema actualiza método de pago

### 4. Reintento de Pago
- Nuevo intento con tarjeta actualizada
- Pago exitoso
- Suscripción continúa activa

## 📞 Soporte y Recursos

- [Documentación de Notificaciones](https://www.mercadopago.com.uy/developers/es/docs/your-integrations/notifications/additional-info)
- [Card Updater Documentation](https://www.mercadopago.com.uy/developers/es/docs/your-integrations/notifications/additional-info#bookmark_card_updater)
- [Suscripciones Documentation](https://www.mercadopago.com.uy/developers/es/docs/your-integrations/notifications/additional-info#bookmark_suscripciones)

## ✅ Checklist de Notificaciones Especiales

### Card Updater
- [ ] Topic `automatic-payments` configurado
- [ ] Handler implementado en backend
- [ ] Actualización de base de datos configurada
- [ ] Logs de auditoría activos
- [ ] Testing completado

### Suscripciones
- [ ] Topic `preapproval` configurado (suscripciones sin planes)
- [ ] Topic `preapproval_plan` configurado (suscripciones con planes)
- [ ] Handler para ambos tipos implementado
- [ ] Estados de suscripción manejados correctamente
- [ ] Renovaciones automáticas probadas

### General
- [ ] Todos los topics necesarios configurados
- [ ] Webhook signature verification activo
- [ ] Idempotency configurada
- [ ] Monitoreo de notificaciones activo
- [ ] Documentación actualizada

Esta guía asegura que ByeBut maneje correctamente las notificaciones especiales de Mercado Pago, incluyendo actualizaciones automáticas de tarjetas y gestión completa de suscripciones.