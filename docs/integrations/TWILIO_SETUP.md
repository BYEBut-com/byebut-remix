# Configuración de Twilio SMS para ByeBut

## Estado Actual

✅ **Configuración completada** - Twilio está integrado en el proyecto y listo para usar.

## Configuración Implementada

### 1. Variables de Entorno

Las siguientes variables de entorno han sido configuradas en `.env`:

```env
TWILIO_ACCOUNT_SID=AC7a2b8202a4f7c3a4991757f834475819
TWILIO_AUTH_TOKEN=2adf0a565fed7ea0811aa497d73a7b9d
TWILIO_API_KEY=SK2d95260b6b552c54432db0eb96740807
TWILIO_FROM_NUMBER=+17372508034
TWILIO_TEST_PHONE_NUMBER=+59899402936
```

### 2. Servicio de SMS

- **Archivo**: `server/services/notifications.ts`
- **Funcionalidad**:
  - Servicio de notificaciones multi-canal (email, SMS, Slack, in-app)
  - Función `sendSMS()` para envío de SMS con Twilio
  - Sistema de deduplicación y cooldown para alertas
  - Integración con el sistema de notificaciones principal

### 3. Estado de la Cuenta

- **Tipo de cuenta**: Trial (Prueba)
- **Estado**: Activa
- **Número de prueba**: +17372508034
- **Número verificado**: +59899402936

## ⚠️ Limitaciones de Cuenta de Prueba

La cuenta actual es una **cuenta de prueba (Trial)** con las siguientes limitaciones:

### Limitaciones:

1. **Solo números verificados**: Solo puedes enviar SMS a números previamente verificados en la consola de Twilio
2. **Plantillas predefinidas**: Los mensajes deben usar plantillas aprobadas por Twilio
3. **Número de prueba**: Solo puedes usar el número de prueba proporcionado por Twilio
4. **Sin mensajes salientes ilimitados**: Tienes un límite de mensajes gratuitos

### Para Producción:

Para usar Twilio en producción necesitas:

1. **Comprar un número de teléfono**: En la consola de Twilio → Phone Numbers → Buy a Number
2. **Actualizar la cuenta**: Hacer upgrade a una cuenta paga
3. **Configurar el número**: Actualizar `TWILIO_FROM_NUMBER` con tu número comprado

## Uso del Servicio

### Ejemplo de Uso en Código:

```typescript
import { sendNotification } from '../services/notifications.js';

// Enviar notificación SMS
const result = await sendNotification({
  userId: 'user-123',
  channels: ['sms'],
  type: 'device_alert',
  title: 'Alerta de Dispositivo',
  body: 'Tu dispositivo ha superado el límite de tiempo de pantalla',
  priority: 'high',
  data: {
    deviceId: 'device-456',
    alertType: 'screen_time',
  },
});

if (result.success) {
  console.log('SMS enviado:', result.messageId);
} else {
  console.error('Error:', result.error);
}
```

### Ejemplo de Llamada API:

```bash
curl -X POST http://localhost:3002/api/notifications/send \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "user-123",
    "channels": ["sms"],
    "type": "device_alert",
    "title": "Alerta de Dispositivo",
    "body": "Tu dispositivo ha superado el límite de tiempo de pantalla",
    "priority": "high"
  }'
```

## Tipos de Notificaciones Soportados

El servicio soporta múltiples canales de notificación:

1. **Email** (SendGrid/SES) - Para verificaciones y alertas detalladas
2. **SMS** (Twilio) - Para alertas urgentes y códigos de verificación
3. **Slack** - Para notificaciones de equipo y monitoreo
4. **In-App** - Almacenadas en base de datos para mostrar en la aplicación

## Alertas de Conectividad

El servicio incluye un sistema especializado para alertas de conectividad:

```typescript
import { sendConnectivityAlert } from '../services/notifications.js';

await sendConnectivityAlert(
  'parent@example.com',
  'user-123',
  'iPhone de Juan',
  'device-456',
  'offline',
  new Date()
);
```

Tipos de alertas:

- `warning` - Conexión inestable
- `critical` - Perdiendo conexión
- `offline` - Dispositivo desconectado

## Configuración de Preferencias de Usuario

Los usuarios pueden configurar sus preferencias de notificación:

```typescript
import { updateNotificationPreferences } from '../services/notifications.js';

await updateNotificationPreferences('user-123', {
  emailEnabled: true,
  smsEnabled: true,
  slackEnabled: false,
  inAppEnabled: true,
  email: 'user@example.com',
  phoneNumber: '+59899402936',
});
```

## Seguridad

- ✅ Las credenciales están almacenadas en variables de entorno
- ✅ Validación de números de teléfono
- ✅ Sistema de cooldown para evitar spam
- ✅ Deduplicación de alertas
- ✅ Manejo de errores robusto

## Configuración para Producción

### Pasos para actualizar a producción:

1. **Comprar número de teléfono**
   - Ve a https://console.twilio.com/
   - Phone Numbers → Buy a Number
   - Selecciona un número de tu país preferido
   - Completa la compra

2. **Hacer upgrade de cuenta**
   - En la consola de Twilio, selecciona "Upgrade"
   - Completa el proceso de pago
   - Esto eliminará las restricciones de prueba

3. **Actualizar variables de entorno**

   ```env
   TWILIO_FROM_NUMBER=+1234567890  # Tu número comprado
   ```

4. **Verificar configuración**
   - Ejecuta el script de prueba: `node --import tsx test-twilio-sms.js`
   - Verifica que la conexión API funcione correctamente

## Monitoreo

Twilio proporciona métricas detalladas:

- Mensajes enviados y recibidos
- Tasa de entrega
- Errores y fallas
- Costos y uso

Accede a: https://console.twilio.com/us1/monitor/logs

## Soporte

Para problemas con Twilio:

- Documentación: https://www.twilio.com/docs/sms
- API Reference: https://www.twilio.com/docs/sms/api
- Soporte: https://www.twilio.com/help/contact
- Estado del servicio: https://status.twilio.com/

## Script de Prueba

Se ha creado un script de prueba: `test-twilio-sms.js`

Para ejecutarlo:

```bash
node --import tsx test-twilio-sms.js
```

Este script verifica:

- ✅ Conexión con la API de Twilio
- ✅ Validez de las credenciales
- ✅ Estado de la cuenta
- ✅ Números de teléfono disponibles

## Resumen

✅ **Integración completa**: Twilio está completamente integrado en el backend
✅ **Servicio funcional**: El código está listo para enviar SMS
✅ **Credenciales válidas**: La API connection funciona correctamente
⚠️ **Cuenta de prueba**: Necesitas upgrade para producción
✅ **Sistema robusto**: Incluye deduplicación, cooldown y manejo de errores
✅ **Multi-canal**: Integrado con sistema de notificaciones completo

## Próximos Pasos Recomendados

1. **Desarrollo**: El sistema está listo para usar en desarrollo con las limitaciones de prueba
2. **Verificación**: Verifica números de teléfono adicionales en la consola de Twilio si es necesario
3. **Producción**: Cuando estés listo, haz upgrade de la cuenta y compra un número
4. **Testing**: Prueba diferentes tipos de alertas y notificaciones
5. **Monitoreo**: Configura monitoreo de errores y delivery rates
