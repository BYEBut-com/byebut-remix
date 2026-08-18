# Guía de Configuración de Aplicación en Mercado Pago

## 📋 Requisitos Previos
- Cuenta de desarrollador de Mercado Pago activa
- Aplicación creada en el panel de desarrollador
- Credenciales de producción (Access Token y Public Key)

## 🔧 Configuración Básica de la Aplicación

### 1. Acceder a Detalles de Aplicación
1. Ve al [Panel del Desarrollador](https://www.mercadopago.com.uy/developers/panel)
2. Haz clic en la tarjeta de tu aplicación
3. Accede a "Detalles de aplicación"

### 2. Configurar Datos Básicos
Haz clic en "Editar datos" y configura:

#### Información de la Aplicación
- **Logo**: Sube el logo de ByeBut (JPG/PNG, máximo 1MB)
- **Nombre de la aplicación**: `ByeBut Digital Wellness Platform`
- **Nombre corto**: `byebut-platform` (sin espacios ni caracteres especiales)
- **Descripción**: `Plataforma de bienestar digital con monitoreo parental y control de tiempo de pantalla`
- **Sector**: `Tecnología` o `Salud`
- **URL del sitio en producción**: `https://www.byebut.com`

#### Configuración de Pagos
- **Solución de pago a integrar**: 
  - Selecciona: `Pagos online`
  - ¿Usas plataforma de comercio electrónico?: `No`
  - Producto: `Checkout Pro`
  - Modelos de integración: `Checkout Pro` (o según tu implementación)

## 🔐 Configuración Avanzada

### 1. URLs de Redireccionamiento
Configura las siguientes URLs (deben ser HTTPS en producción):

#### URLs de Producción
```
https://www.byebut.com/success
https://www.byebut.com/failure  
https://www.byebut.com/pending
https://www.byebut.com/auth/callback
```

#### URLs de Desarrollo (Opcional)
```
http://localhost:3000/success
http://localhost:3000/failure
http://localhost:3000/pending
http://localhost:3000/auth/callback
```

**Importante**: Asegúrate de que sean URLs estáticas (sin parámetros dinámicos).

### 2. Configurar PKCE (Recomendado)
- **Usar el flujo de código de autorización con PKCE**: `Sí`
- Esto genera un código secreto adicional para mayor seguridad en el flujo OAuth

### 3. Permisos de la Aplicación
Verifica que los siguientes permisos estén activados:
- ✅ **Lectura** (Read): Para consultar pagos y suscripciones
- ✅ **Escritura** (Write): Para crear pagos y suscripciones  
- ✅ **Acceso offline** (Offline access): Para pagos recurrentes y renovaciones automáticas

## 🎯 Configuración de Webhooks

### 1. Modo de Prueba
- **URL para prueba**: `https://byebut.vercel.app/api/mercado-pago/webhook`
- **Clave secreta**: `cc8f63db961a8459333469db519064bdd8af1821ab7bdfd00671f705c0af08ce`

### 2. Modo Productivo
- **URL de producción**: `https://byebut.vercel.app/api/mercado-pago/webhook`
- **Clave secreta**: `cc8f63db961a8459333469db519064bdd8af1821ab7bdfd00671f705c0af08ce`

### 3. Eventos a Suscribir
Configura los siguientes eventos:
- ✅ `payment` - Cambios de estado de pagos
- ✅ `preapproval` - Cambios en suscripciones
- ✅ `preapproval_plan` - Cambios en planes de suscripción
- ✅ `merchant_order` - Órdenes comerciales

## 📊 Medición de Calidad

### Medición Manual
1. Realiza al menos un pago de prueba con credenciales de producción
2. Obtén el `payment_id` de esa transacción
3. Ve a "Calidad de integración" en el menú lateral
4. Sigue el paso a paso de validación
5. Implementa las recomendaciones sugeridas

### Medición Automática
- Mercado Pago realiza medición automática del 1 al 7 de cada mes
- Solo para integraciones con Checkout Pro, Checkout API, Checkout Bricks y Point
- Se requiere al menos un pago con credenciales de producción

## 🧪 Prueba de Integración

### Pasos de Validación
1. **Configuración de Credenciales**
   - [ ] Access Token de producción configurado
   - [ ] Public Key configurada en frontend
   - [ ] Webhook URL verificada

2. **Flujo de Pago**
   - [ ] Creación de preferencia de pago
   - [ ] Redirección a checkout de Mercado Pago
   - [ ] Completar pago de prueba
   - [ ] Recepción de webhook
   - [ ] Actualización de estado en base de datos

3. **Suscripciones**
   - [ ] Creación de plan de suscripción
   - [ ] Activación de suscripción
   - [ ] Webhooks de preapproval
   - [ ] Renovación automática

4. **Manejo de Errores**
   - [ ] Pagos rechazados
   - [ ] Pagos pendientes
   - [ ] Reembolsos
   - [ ] Cancelaciones

## ⚠️ Consideraciones Importantes

### Eliminación de Aplicación
⚠️ **ADVERTENCIA**: Al eliminar una aplicación:
- Se pierde la capacidad de recibir pagos
- Se pierden todas las configuraciones
- Se pierden las credenciales asociadas
- **No se puede recuperar**

### Seguridad
- Nunca compartas credenciales en código público
- Usa variables de entorno para secrets
- Implementa validación de firmas de webhooks
- Monitorea actividades sospechosas

### Mantenimiento
- Revisa periódicamente la medición de calidad
- Mantén actualizada la documentación
- Implementa las recomendaciones de Mercado Pago
- Realiza pruebas regulares de integración

## 📞 Soporte

Para problemas específicos:
- **Documentación Mercado Pago**: https://www.mercadopago.com.uy/developers/es
- **Soporte Mercado Pago**: https://www.mercadopago.com.uy/developers/es/support
- **Estado del servicio**: https://status.mercadopago.com/

## ✅ Checklist Final

Antes de ir a producción:
- [ ] Configuración básica completada
- [ ] URLs de redireccionamiento configuradas
- [ ] PKCE habilitado
- [ ] Permisos verificados
- [ ] Webhooks configurados y probados
- [ ] Medición de calidad completada
- [ ] Pruebas de integración exitosas
- [ ] Documentación actualizada
- [ ] Monitoreo configurado
- [ ] Plan de contingencia establecido