# 🚀 ByeBut - Production Setup Scripts

Conjunto de scripts interactivos para configurar ByeBut en producción de manera segura y validada.

## 📋 Scripts Disponibles

### 1. `mercado-pago-setup.ts`

Configura la integración con Mercado Pago para producción.

**Qué hace:**

- Valida credenciales de Mercado Pago
- Genera webhook secret
- Verifica Webhook URL accesible
- Genera archivo de configuración

**Uso:**

```bash
npx ts-node scripts/production-setup/mercado-pago-setup.ts
```

**Requisitos:**

- Credenciales de Mercado Pago (PRODUCCIÓN, no TEST)
- Webhook URL accesible (HTTPS)

**Output:**

- `.env.mercadopago.production` - Variables para Railway/Vercel
- `MERCADOPAGO_IMPORT_INSTRUCTIONS.md` - Instrucciones de importación

### 2. `supabase-setup.ts`

Configura Supabase para producción.

**Qué hace:**

- Valida credenciales de Supabase
- Solicita configuración SMTP (SendGrid/Mailgun/Resend)
- Guía para habilitar RLS policies
- Guía para configurar backups automáticos

**Uso:**

```bash
npx ts-node scripts/production-setup/supabase-setup.ts
```

**Requisitos:**

- Credenciales de Supabase (URL, Publishable Key, Service Role Key)
- API Key de SendGrid/Mailgun/Resend

**Output:**

- `.env.supabase.production` - Variables de Supabase
- `SUPABASE_SETUP_INSTRUCTIONS.md` - Instrucciones detalladas

### 3. `verify-mercadopago-credentials.ts` ⭐ NUEVO

Verifica credenciales de Mercado Pago sin modificar nada.

**Qué hace:**

- Valida formato de credenciales (APP_USR- vs TEST-)
- Verifica conectividad con API de Mercado Pago
- Valida webhook secret configurado
- Verifica FORCE_SIMULATION_MODE correcto

**Uso:**

```bash
node --import tsx scripts/production-setup/verify-mercadopago-credentials.ts
```

**Output:**

- Reporte en consola con validación completa
- Exit code 0 si todo OK, 1 si hay errores

---

### 4. `configure-webhook-secret.ts` ⭐ NUEVO

Configuración interactiva y segura del webhook secret de Mercado Pago.

**Qué hace:**

- Guía paso a paso para obtener el secret del dashboard
- Valida formato del secret
- Actualiza `.env.railway.production`
- Genera comandos para Railway CLI
- Verifica la configuración

**Uso:**

```bash
node --import tsx scripts/production-setup/configure-webhook-secret.ts
```

**Requisitos:**

- Webhook configurado en dashboard de Mercado Pago
- Webhook Secret copiado del dashboard

**Output:**

- `.env.railway.production` actualizado
- Comandos para Railway CLI

---

### 5. `validate-production.ts`

Valida que todo está configurado correctamente para producción.

**Qué hace:**

- Verifica environment variables
- Valida seguridad (JWT secret length, HTTPS URLs, etc.)
- Prueba conectividad con servicios externos
- Verifica archivos necesarios

**Uso:**

```bash
npx ts-node scripts/production-setup/validate-production.ts
```

**Output:**

- Reporte en consola
- `VALIDATION_REPORT.json` - Reporte detallado

---

## 🛠️ Instalación de Dependencias

```bash
npm install --save-dev ts-node typescript chalk dotenv
```

---

## 📊 Flujo Recomendado

### Paso 1: Configurar Mercado Pago (15 min)

```bash
npx ts-node scripts/production-setup/mercado-pago-setup.ts
```

Esto genera:

- `.env.mercadopago.production`
- `MERCADOPAGO_IMPORT_INSTRUCTIONS.md`

### Paso 2: Configurar Supabase (10 min)

```bash
npx ts-node scripts/production-setup/supabase-setup.ts
```

Esto genera:

- `.env.supabase.production`
- `SUPABASE_SETUP_INSTRUCTIONS.md`

### Paso 3: Validar Configuración (5 min)

```bash
npx ts-node scripts/production-setup/validate-production.ts
```

Verifica que todo está correcto antes de deployar.

### Paso 4: Importar Variables (en dashboards)

Seguir instrucciones en:

- `MERCADOPAGO_IMPORT_INSTRUCTIONS.md`
- `SUPABASE_SETUP_INSTRUCTIONS.md`

Para importar a Railway y Vercel:

1. Copiar variables de `.env.mercadopago.production`
2. Copiar variables de `.env.supabase.production`
3. Pegar en Railway Dashboard → Environment Variables
4. Pegar en Vercel Dashboard → Settings → Environment Variables
5. Redeploy en ambas plataformas

---

## 🔐 Seguridad

### ⚠️ IMPORTANTE: Nunca commitear los siguientes archivos

```bash
# Agregar a .gitignore (si no está ya):
.env.mercadopago.production
.env.supabase.production
.env.railway.production
.env.production
```

Estos archivos contienen credenciales reales y NUNCA deben estar en Git.

### ✅ Mejores Prácticas

1. **Usar secrets en dashboards**
   - Railway Dashboard → Secrets
   - Vercel Dashboard → Environment Variables (Secret)

2. **Rotary credenciales anualmente**
   - Generar nuevos Mercado Pago credentials
   - Generar nuevos JWT secrets

3. **Monitorear acceso a secretos**
   - Auditoría en Railway
   - Auditoría en Vercel

4. **Borrar archivos locales después de importar**
   ```bash
   rm .env.mercadopago.production
   rm .env.supabase.production
   ```

---

## 🧪 Validación Antes de Producción

Después de configurar todo, ejecutar:

```bash
npx ts-node scripts/production-setup/validate-production.ts
```

Debe mostrar:

- ✅ Todas las environment variables requeridas
- ✅ Conectividad con Supabase
- ✅ Conectividad con Mercado Pago
- ✅ Archivo .env válido
- ✅ Migraciones de Supabase presentes

Si hay ❌ FAILS, NO deployar en producción. Corregir primero.

---

## 🚀 Deployment

### Railway

```bash
# 1. Agregar variables en Railway Dashboard
# 2. Redeploy
railway up
# O: push a main (si CI/CD está configurado)
```

### Vercel

```bash
# 1. Agregar variables en Vercel Dashboard
# 2. Redeploy automático
git push origin main
# O: Forzar redeploy en Vercel Dashboard
```

---

## 📊 Archivos Generados

Después de ejecutar los scripts, tendrás:

```
.
├── .env.mercadopago.production          # Credenciales MP (NO COMMITEAR)
├── .env.supabase.production             # Credenciales Supabase (NO COMMITEAR)
├── MERCADOPAGO_IMPORT_INSTRUCTIONS.md   # Guía de importación a Railway/Vercel
├── SUPABASE_SETUP_INSTRUCTIONS.md       # Guía de setup de Supabase
└── VALIDATION_REPORT.json               # Reporte de validación
```

---

## 🆘 Troubleshooting

### Mercado Pago credentials rechazadas

- Verificar que estén en PRODUCCIÓN (no TEST)
- Verificar que empiezan con `APP_USR-`
- Ir a MP Dashboard → Developers → Credentials

### Supabase credentials no válidas

- Verificar que la URL es correcta (ej: `https://xxxx.supabase.co`)
- Verificar que el Publishable Key es válido
- Ir a Supabase Dashboard → Project Settings → API

### Rate limiting muy restrictivo

- Verificar Redis conectado
- Aumentar `RATE_LIMIT_MAX_REQUESTS` si necesario
- Ver `server/middleware/rateLimiter.ts`

### Email confirmation no funciona

- Verificar SMTP API Key válida
- Probar en SendGrid/Mailgun dashboard
- Ver logs en Supabase → Database → Logs

---

## 📚 Documentos Relacionados

- `PRODUCTION_CONFIG_CHECKLIST.md` - Checklist completo de producción
- `server/.env.example` - Ejemplo de environment variables
- `.env.railway.production` - Plantilla para Railway
- `ARCHITECTURE.md` - Arquitectura del sistema

---

## 📞 Support

Para problemas o preguntas:

1. Revisar logs en Railway/Vercel dashboards
2. Ejecutar `validate-production.ts` para diagnosticar
3. Revisar `.env.example` para ver variables requeridas
4. Consultar PRODUCTION_CONFIG_CHECKLIST.md para pasos detallados

---

**¡Listo para producción!** 🚀
