# Guía de Seguridad de Credenciales Mercado Pago

## 🔐 Tipos de Credenciales

### Credenciales de Producción
Permiten recibir pagos reales en tiendas y aplicaciones.

### Credenciales de Prueba
Para desarrollo y testing en sandbox.

## 📋 Par de Credenciales Principales

### Public Key y Access Token

#### Public Key (Frontend)
- **Uso**: Frontend de la aplicación
- **Propósito**: Acceder a información sobre medios de pago, cifrar datos de tarjeta
- **Seguridad**: Única credencial que puede usarse del lado público
- **Variable**: `NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY` o `MERCADOPAGO_PUBLIC_KEY`

#### Access Token (Backend)
- **Uso**: Backend exclusivamente
- **Propósito**: Generar pagos, acceder a API privada
- **Seguridad**: NUNCA exponer en frontend, parámetros o código público
- **Variable**: `MERCADOPAGO_ACCESS_TOKEN`

### Client ID y Client Secret (OAuth)

#### Client ID
- **Uso**: Identificador único de la integración
- **Propósito**: Flujo OAuth, obtener Access Token sin interacción de usuario
- **Seguridad**: Puede ser público pero se recomienda proteger

#### Client Secret
- **Uso**: Backend exclusivamente
- **Propósito**: Generar pagos en complementos, flujo OAuth
- **Seguridad**: CRÍTICO - mantener en servidores, nunca accesible por usuarios

## ⚠️ Reglas de Seguridad Críticas

### ✅ Permitido
- Public Key en frontend (`NEXT_PUBLIC_...`)
- Access Token en backend (variables de entorno)
- Client ID en frontend (cuando sea necesario)
- Client Secret en backend exclusivamente

### ❌ Prohibido
- Access Token en frontend, código JavaScript público, o parámetros URL
- Client Secret en cualquier lugar del frontend
- Credenciales en código commiteado a git
- Credenciales en logs o mensajes de error
- Credenciales en archivos de configuración públicos

## 🔧 Configuración Actual de ByeBut

### Frontend (Next.js - Vercel)
```env
# ✅ CORRECTO: Public Key en frontend
NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY=APP_USR-b3d88898-e44b-43ed-bfe3-3ff327ee46c8

# ✅ CORRECTO: Webhook secret para verificación
MERCADOPAGO_WEBHOOK_SECRET=cc8f63db961a8459333469db519064bdd8af1821ab7bdfd00671f705c0af08ce

# ❌ PROHIBIDO: Access Token nunca debe estar aquí
# MERCADOPAGO_ACCESS_TOKEN=...
```

### Backend (Express - Railway)
```env
# ✅ CORRECTO: Access Token en backend
MERCADOPAGO_ACCESS_TOKEN=APP_USR-5967945047782307-060915-7a5c1c35020a7a9508d4bede49b50335-3427916460

# ✅ CORRECTO: Public Key también disponible para backend
MERCADOPAGO_PUBLIC_KEY=APP_USR-b3d88898-e44b-43ed-bfe3-3ff327ee46c8

# ✅ CORRECTO: Webhook secret para verificación
MERCADOPAGO_WEBHOOK_SECRET=cc8f63db961a8459333469db519064bdd8af1821ab7bdfd00671f705c0af08ce
```

## 🔄 Rotación de Credenciales

### ¿Cuándo Rotar?
- Compromiso de seguridad sospechado
- Personal con acceso dejó la empresa
- Periodicidad (recomendado cada 6-12 meses)
- Después de incidentes de seguridad

### Proceso de Rotación

#### 1. Preparación
```bash
# Backup de configuración actual
railway variables list > railway-backup.txt
vercel env ls > vercel-backup.txt
```

#### 2. Generar Nuevas Credenciales
1. Ve al Panel del Desarrollador de Mercado Pago
2. Selecciona tu aplicación
3. Ve a "Credenciales"
4. Opción "Rotar credenciales" o regenerar

#### 3. Actualizar Backend
```bash
# Actualizar Railway
railway variables set MERCADOPAGO_ACCESS_TOKEN=nuevo_token
railway variables set MERCADOPAGO_PUBLIC_KEY=nueva_public_key
railway variables set MERCADOPAGO_WEBHOOK_SECRET=nuevo_secret

# Redesplegar backend
railway up
```

#### 4. Actualizar Frontend
```bash
# Actualizar Vercel (solo Public Key)
vercel env rm NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY production
# Agregar nueva Public Key
vercel env add NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY production

# Redesplegar frontend
vercel --prod
```

#### 5. Actualizar Mercado Pago
- Actualizar webhooks con nueva URL si cambió
- Actualizar credenciales en panel de Mercado Pago

#### 6. Verificación
```bash
# Test payment flow
curl -X POST https://byebut.vercel.app/api/payments/checkout \
  -H "Content-Type: application/json" \
  -d '{ "test": true }'

# Check webhook reception
# Ver logs en Railway y Vercel
```

## 🧪 Verificación de Seguridad

### Checklist de Seguridad
- [ ] Access Token solo en backend
- [ ] Public Key solo en frontend
- [ ] Client Secret solo en backend
- [ ] Ninguna credencial en código commiteado
- [ ] Ninguna credencial en logs
- [ ] Variables de entorno configuradas correctamente
- [ ] .env en .gitignore
- [ ] Sin credenciales en archivos JavaScript/TypeScript públicos
- [ ] Webhook secret configurado en ambos frontend y backend
- [ ] HTTPS obligatorio en producción

### Auditoría de Credenciales
```bash
# Buscar credenciales en código (no debería encontrar nada)
grep -r "MERCADOPAGO_ACCESS_TOKEN" --include="*.ts" --include="*.tsx" --include="*.js" --include="*.jsx" landing-next/src/
grep -r "APP_USR-" --include="*.ts" --include="*.tsx" --include="*.js" --include="*.jsx" landing-next/src/

# Verificar que .env esté en gitignore
cat .gitignore | grep .env
```

## 🚨 Respuesta a Incidentes

### Si las Credenciales Fueron Comprometidas

1. **Inmediato**
   - Rotar todas las credenciales
   - Revisar logs de accesos sospechosos
   - Notificar a equipo de seguridad

2. **Investigación**
   - Determinar alcance del compromiso
   - Revisar transacciones sospechosas
   - Verificar webhooks recibidos

3. **Recuperación**
   - Implementar nuevas credenciales
   - Monitorear actividad anormal
   - Documentar incidente

4. **Prevención**
   - Implementar monitoreo continuo
   - Establecer alertas de seguridad
   - Revisar procedimientos de acceso

## 📊 Monitoreo de Credenciales

### Métricas a Monitorear
- Tasas de error en llamadas API
- Intentos fallidos de autenticación
- Actividad de webhooks inusual
- Transacciones sospechosas
- Accesos desde IPs desconocidas

### Alertas Recomendadas
- Múltiples fallos de autenticación consecutivos
- Cambios en configuración de credenciales
- Actividad de webhooks de fuentes desconocidas
- Errores de firma de webhook

## 📚 Referencias

- [Documentación de Credenciales Mercado Pago](https://www.mercadopago.com.uy/developers/es/docs/your-integrations/credentials)
- [Panel del Desarrollador](https://www.mercadopago.com.uy/developers/panel)
- [Mejores Prácticas de Seguridad](https://www.mercadopago.com.uy/developers/es/docs/security)

## ✅ Checklist de Implementación

Para nueva implementación:
- [ ] Obtener credenciales de prueba del panel
- [ ] Configurar Public Key en frontend
- [ ] Configurar Access Token en backend
- [ ] Implementar verificación de webhook
- [ ] Configurar variables de entorno
- [ ] Probar en sandbox
- [ ] Obtener credenciales de producción
- [ ] Rotar a credenciales de producción
- [ ] Configurar monitoreo
- [ ] Documentar procedimientos

## 🔗 Integración con ByeBut

### Flujo de Pago Seguro
1. **Frontend**: Usa Public Key para inicializar checkout
2. **Backend**: Usa Access Token para crear preferencias
3. **Webhook**: Verifica firma con Webhook Secret
4. **Procesamiento**: Backend usa Access Token para consultar pagos

### Variables de Entorno
```env
# Frontend (Vercel)
NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY=APP_USR-...
MERCADOPAGO_WEBHOOK_SECRET=...
BACKEND_URL=https://byebut-backend-production.railway.app

# Backend (Railway)
MERCADOPAGO_ACCESS_TOKEN=APP_USR-...
MERCADOPAGO_PUBLIC_KEY=APP_USR-...
MERCADOPAGO_WEBHOOK_SECRET=...
MERCADOPAGO_WEBHOOK_URL=https://byebut.vercel.app/api/mercado-pago/webhook
```

Esta guía asegura que tu integración con Mercado Pago sea segura y cumpla con las mejores prácticas de seguridad de la industria.