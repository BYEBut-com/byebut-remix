# Guía de Cuentas de Prueba Mercado Pago

## 📋 Información General

Las cuentas de prueba permiten asegurar que tu integración soporta todos los flujos y escenarios posibles. Tienen las mismas características que una cuenta real de Mercado Pago.

**Importante:**
- Se crean automáticamente tras crear la aplicación
- Puedes generar hasta **15 cuentas** de prueba al mismo tiempo
- **No es posible eliminarlas** actualmente
- Las integraciones con Checkout Bricks no soportan cuentas de prueba

## 👥 Tipos de Cuentas Necesarias

Para realizar pruebas correctamente, necesitas al menos:

### 1. Vendedor (Seller)
- **Propósito**: Configurar la aplicación y las credenciales
- **Es tu cuenta de usuario principal**
- Configura webhooks y recibe pagos

### 2. Comprador (Buyer)  
- **Propósito**: Probar el proceso de compra
- Realiza pagos de prueba
- Simula experiencia de usuario real

### 3. Integrador (Integrator)
- **Propósito**: Integraciones del modelo marketplace
- Opcional para ByeBut (no es marketplace)

## 🔧 Creación de Cuentas de Prueba

### Pasos para Crear Cuentas

1. **Acceder al Panel**
   - Ve a [Mercado Pago Developers](https://www.mercadopago.com.uy/developers)
   - Navega a **Tus integraciones**
   - Selecciona tu aplicación

2. **Crear Cuenta**
   - Ve a la sección **Cuentas de prueba**
   - Haz clic en **+ Crear cuenta de prueba**

3. **Configurar Nueva Cuenta**
   - **País de operación**: Uruguay (no se puede editar después)
   - **Descripción**: Identificador (ej: "Vendedor - tienda 1")
   - **Tipo de cuenta**: Vendedor, Comprador o Integrador
   - **Valor ficticio**: Saldo inicial para pruebas (opcional)
   - Aceptar términos y condiciones
   - Haz clic en **Crear cuenta de prueba**

## 🔑 Información de Cuenta Creada

Una vez creada, la cuenta mostrará:

- **País**: Uruguay
- **User ID**: ID numérico automático
- **Usuario**: Nombre de usuario para login
- **Contraseña**: Contraseña generada automáticamente
- **Código de verificación**: 6 dígitos para autenticación por email

### Gestión de Cuentas

**Generar nueva contraseña:**
- Haz clic en los 3 puntos verticales
- Selecciona **Generar nueva contraseña**

**Editar datos:**
- Agregar más dinero ficticio
- Editar identificación de la cuenta

## 🧪 Tarjetas de Prueba

Usa estas tarjetas para simular diferentes escenarios de pago:

### Tarjeta Aprobada
```
Número: 5031 7557 3453 0604
Código: 123
Vencimiento: 11/30  ✅ (Fecha verificada: noviembre 2030)
Bandera: Mastercard
```

### Otras Tarjetas de Prueba
```
Tarjeta de crédito Visa: 4509 9535 6623 3704 | Código: 123 | Vencimiento: 11/30
Tarjeta de débito Visa: 4410 1036 7243 6886 | Código: 123 | Vencimiento: 11/30
```

**Nota:** Todas las tarjetas de prueba usan vencimiento 11/30 (noviembre 2030) para garantizar su validez durante el período de pruebas.

## 🔐 Inicio de Sesión con Cuentas de Prueba

### Validación por Email
Si se solicita autenticación por email:
1. Ingresa el **código de verificación de 6 dígitos**
2. Encuéntralo en: **Tus integraciones > Tu aplicación > Pruebas > Cuentas de prueba**

### Limitaciones de Cuentas de Prueba
Al iniciar sesión con cuenta de prueba:
- **No tendrás acceso** a Credenciales de prueba
- **No tendrás acceso** a Calidad de integración
- Estas secciones no son necesarias para pruebas
- Pueden interferir con el uso adecuado de las cuentas

## 💰 Saldo Ficticio

### Propósito del Saldo
- Simular pagos reales
- Probar diferentes montos
- Verificar procesamiento de transacciones

### Usar el Saldo
- El saldo aparece en la cuenta de Mercado Pago del usuario de prueba
- Se puede utilizar junto con tarjetas de prueba
- Sirve como referencia para probar aplicaciones

### Agregar Más Saldo
1. Ve a la tabla de cuentas de prueba
2. Haz clic en los 3 puntos verticales
3. Selecciona **Editar datos**
4. Agrega valor ficticio adicional

## 🧪 Procedimientos de Prueba para ByeBut

### 1. Configurar Cuentas
- [ ] Crear cuenta de Vendedor (si no existe)
- [ ] Crear cuenta de Comprador (si no existe)
- [ ] Anotar credenciales de ambas cuentas
- [ ] Verificar saldo suficiente en comprador

### 2. Probar Flujo de Pago
- [ ] Iniciar sesión como Comprador
- [ ] Navegar a checkout de prueba
- [ ] Usar tarjeta de prueba aprobada
- [ ] Completar proceso de pago
- [ ] Verificar recepción de webhook

### 3. Probar Diferentes Escenarios
- [ ] Pago con tarjeta aprobada
- [ ] Pago con saldo insuficiente
- [ ] Pago rechazado
- [ ] Pago pendiente
- [ ] Cancelación de pago

### 4. Verificar como Vendedor
- [ ] Iniciar sesión como Vendedor
- [ ] Verificar pagos recibidos
- [ ] Revisar estado de transacciones
- [ ] Verificar webhooks recibidos

## 📊 Configuración de Entorno para Pruebas

### Variables de Entorno (Modo Prueba)
```env
# Credenciales de Prueba (SET IN RAILWAY SECRETS)
MERCADOPAGO_ACCESS_TOKEN=<SET_IN_RAILWAY_SECRETS_TEST>
MERCADOPAGO_PUBLIC_KEY=<SET_IN_RAILWAY_SECRETS_TEST>

# Cuentas de Prueba (SET IN RAILWAY SECRETS)
MERCADOPAGO_TEST_USER=<SET_IN_RAILWAY_SECRETS>
MERCADOPAGO_TEST_USER_PASSWORD=<SET_IN_RAILWAY_SECRETS>
MERCADOPAGO_APP_ID=<SET_IN_RAILWAY_SECRETS>
MERCADOPAGO_USER_ID=<SET_IN_RAILWAY_SECRETS>

# Webhook de Prueba
MERCADOPAGO_WEBHOOK_SECRET=cc8f63db961a8459333469db519064bdd8af1821ab7bdfd00671f705c0af08ce
MERCADOPAGO_WEBHOOK_URL=https://byebut.vercel.app/api/mercado-pago/webhook
```

## 🔄 Flujo Completo de Prueba

### 1. Preparación
- Asegúrate de tener cuentas de Vendedor y Comprador
- Verifica que ambas tengan saldo suficiente
- Configura webhook en modo de prueba

### 2. Ejecución
- Como Comprador: Realizar pago de prueba
- Como Vendedor: Verificar recepción de pago
- Verificar logs de webhook en Railway/Vercel

### 3. Validación
- Revisar tabla `payment_events` en Supabase
- Verificar tabla `subscriptions` si aplica
- Confirmar que el estado sea correcto

## ⚠️ Consideraciones Importantes

### Coherencia de Datos
- **Vencimiento de tarjetas**: Siempre usar 11/30 (noviembre 2030)
- **País de operación**: Asegurar que Vendedor y Comprador sean del mismo país
- **Montos de prueba**: Usar valores realistas para tu negocio

### Limitaciones
- No se pueden eliminar cuentas de prueba
- Máximo 15 cuentas simultáneas
- Checkout Bricks no soporta cuentas de prueba

### Seguridad
- Nunca usar credenciales de prueba en producción
- Mantener separadas credenciales de prueba y producción
- Rotar credenciales después de completar pruebas

## 📞 Soporte y Recursos

- [Documentación de Cuentas de Prueba](https://www.mercadopago.com.uy/developers/es/docs/your-integrations/test/accounts)
- [Panel del Desarrollador](https://www.mercadopago.com.uy/developers/panel)
- [Tarjetas de Prueba](https://www.mercadopago.com.uy/developers/es/docs/your-integrations/test/cards)

## ✅ Checklist de Pruebas

Antes de pasar a producción:
- [ ] Cuentas de prueba creadas y configuradas
- [ ] Flujo de pago aprobado probado
- [ ] Flujo de pago rechazado probado
- [ ] Webhooks recibidos correctamente
- [ ] Base de datos actualizada correctamente
- [ ] Logs de errores revisados
- [ ] Credenciales de producción obtenidas
- [ ] Configuración de producción verificada
- [ ] Documentación actualizada

Esta guía asegura que las pruebas con Mercado Pago sean completas, coherentes y preparadas para una transición exitosa a producción.