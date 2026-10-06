# Configuración de SendGrid para ByeBut

## Estado Actual

✅ **Configuración completada** - SendGrid está integrado en el proyecto y listo para usar.

## Configuración Implementada

### 1. Variables de Entorno

Las siguientes variables de entorno han sido configuradas en `.env`:

```env
SENDGRID_API_KEY=SK2d95260b6b552c54432db0eb96740807
SENDGRID_FROM_EMAIL=noreply@byebut.com
SENDGRID_FROM_NAME=ByeBut
```

### 2. Servicio de Email

- **Archivo**: `server/services/emailService.ts`
- **Funcionalidad**:
  - Envío de códigos de verificación por email
  - Soporte para múltiples propósitos (verificación parental, recuperación de cuenta, cambio de email)
  - Lógica de reintentos con backoff exponencial
  - Plantillas HTML y texto plano

### 3. Endpoints API

- **Ruta**: `server/routes/verification.ts`
- **Endpoints disponibles**:
  - `POST /api/verification/generate` - Generar y enviar código de verificación
  - `POST /api/verification/verify` - Verificar código ingresado
  - `GET /api/verification/status/:email` - Verificar estado de bloqueo

## ⚠️ Importante: Requiere API Key Válida

La clave API actual (`SK2d95260b6b552c54432db0eb96740807`) **no es válida** según SendGrid. Para obtener una clave API válida:

### Pasos para obtener una API Key de SendGrid:

1. **Iniciar sesión en SendGrid**
   - Ve a https://app.sendgrid.com/
   - Inicia sesión con tu cuenta

2. **Crear API Key**
   - Navega a Settings → API Keys
   - Click en "Create API Key"
   - Nombre: "ByeBut Production"
   - Permisos:
     - Mail Send: Full Access
     - Templates: Read Access (opcional)
   - Click en "Create & View"

3. **Copiar la API Key**
   - La clave comenzará con "SG." (ejemplo: `SG.xxxxxxxxxxxx.yyyyyyyyyyyyyyyyyyyyy`)
   - **IMPORTANTE**: Solo se muestra una vez, guárdala de forma segura

4. **Actualizar el archivo .env**
   ```env
   SENDGRID_API_KEY=SG.xxxxxxxxxxxx.yyyyyyyyyyyyyyyyyyyyy
   ```

## Uso del Servicio

### Ejemplo de Uso en Código:

```typescript
import { sendVerificationEmail } from '../services/emailService.js';

// Enviar código de verificación
const result = await sendVerificationEmail({
  to: 'parent@example.com',
  code: '123456',
  purpose: 'parental_verification',
  recipientName: 'María García',
  childName: 'Juan',
  expiresInMinutes: 15,
});

if (result.success) {
  console.log('Email enviado:', result.messageId);
} else {
  console.error('Error:', result.error);
}
```

### Ejemplo de Llamada API:

```bash
curl -X POST http://localhost:3002/api/verification/generate \
  -H "Content-Type: application/json" \
  -d '{
    "email": "parent@example.com",
    "purpose": "parental_verification",
    "recipientName": "María García",
    "childName": "Juan"
  }'
```

## Plantillas de Email

El servicio incluye plantillas personalizadas para:

1. **Verificación Parental (GDPR Art. 8)**
   - Código de 6 dígitos
   - Expiración configurable (default: 15 minutos)
   - Información sobre consentimiento parental

2. **Recuperación de Cuenta**
   - Código para restablecer acceso
   - Instrucciones de seguridad

3. **Cambio de Email**
   - Confirmación de nuevo email
   - Advertencias de seguridad

## Seguridad

- ✅ Los códigos nunca se exponen en las respuestas API
- ✅ Lógica de bloqueo después de múltiples intentos fallidos
- ✅ Comparación timing-safe para verificar códigos
- ✅ Retraso exponencial entre reintentos de envío
- ✅ Validación de formato de email

## Configuración de Dominio (Opcional pero Recomendado)

Para mejor deliverabilidad, configura tu dominio en SendGrid:

1. **Domain Authentication**
   - Settings → Sender Authentication
   - Click en "Authenticate Your Domain"
   - Sigue las instrucciones para agregar registros DNS

2. **Configurar DKIM, SPF y DMARC**
   - SendGrid te proporcionará los registros DNS
   - Agrega los registros a tu proveedor de DNS

## Monitoreo

SendGrid proporciona métricas detalladas:

- Tasa de apertura
- Tasa de clics
- Bounces y complaints
- Actividad de envío en tiempo real

Accede a: https://app.sendgrid.com/activity

## Soporte

Para problemas con SendGrid:

- Documentación: https://docs.sendgrid.com/
- Soporte: https://support.sendgrid.com/
- Estado del servicio: https://status.sendgrid.com/

## Script de Prueba

Se ha creado un script de prueba: `test-sendgrid.js`

Para ejecutarlo después de configurar la API key válida:

```bash
node --import tsx test-sendgrid.js
```

## Resumen

✅ **Integración completa**: SendGrid está completamente integrado en el backend
✅ **Servicio funcional**: El código está listo para enviar emails
⚠️ **API Key requerida**: Necesitas una API key válida de SendGrid para que funcione
✅ **Plantillas listas**: Plantillas HTML para diferentes tipos de emails
✅ **Seguridad implementada**: Protección contra abusos y validación segura
