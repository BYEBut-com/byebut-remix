> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# 🔐 Configuración Segura del Entorno

Este documento explica cómo configurar el entorno de forma segura, eliminando cualquier secreto hardcodeado.

## 🚨 PROBLEMAS CRÍTICOS RESUELTOS

### ✅ Secretos Hardcodeados Eliminados

Los siguientes problemas han sido identificados y corregidos:

1. **URLs de Supabase hardcodeadas** en scripts de migración
2. **Tokens de Mercado Pago** en archivos de configuración
3. **Fallbacks inseguros** en variables de entorno
4. **Configuraciones MCP** con credenciales expuestas

## 🛠️ Configuración Inicial

### Paso 1: Configurar Variables de Entorno

Ejecuta el script de configuración segura:

\`\`\`bash
npm run setup:env
\`\`\`

Este script te guiará para:

- ✅ Configurar URL y credenciales de Supabase
- ✅ Configurar credenciales de Mercado Pago (PRODUCCIÓN)
- ✅ Generar JWT_SECRET seguro (64 caracteres)
- ✅ Configurar API Key de Sendgrid
- ✅ Crear archivos de configuración seguros

### Paso 2: Validar Configuración

Después de configurar las variables, valida que todo esté correcto:

\`\`\`bash
npm run validate:security
\`\`\`

Este comando verifica:

- ❌ No hay secretos hardcodeados en el código
- ❌ Variables de entorno contienen valores reales (no placeholders)
- ❌ JWT_SECRET es suficientemente fuerte
- ❌ Credenciales de Mercado Pago son de producción
- ❌ Configuraciones de seguridad están activas

## 📁 Archivos Críticos

###

\`\`\`
.env.production # Variables de producción
.env.local # Variables locales
.env.* # Cualquier archivo .env
.codeium/mcp_config.json # Configuración MCP con tokens
\`\`\`

###

\`\`\`
.env.example # Ejemplo con placeholders
.codeium/mcp_config.json.template # Template de configuración MCP
\`\`\`

## 🔧 Scripts de Seguridad

### \`npm run validate:security\`

Escanea todo el proyecto buscando:

- URLs de Supabase hardcodeadas
- Tokens de Mercado Pago o Stripe
- API Keys de Sendgrid
- Configuraciones inseguras (como \`ignoreBuildErrors: true\`)

### \`npm run setup:env\`

Configuración interactiva que:

- Solicita credenciales de forma segura
- Genera JWT secrets fuertes
- Crea archivos de configuración apropiados
- Actualiza configuraciones MCP

## 🚀 Deploy en Railway

### Variables de Entorno Requeridas

En Railway, configura estas variables:

\`\`\`bash

# Database

railway variables set SUPABASE_URL=[https://tu-proyecto.supabase.co](https://tu-proyecto.supabase.co)
railway variables set SUPABASE_SERVICE_ROLE_KEY=eyJ...

# JWT

railway variables set JWT_SECRET=tu-jwt-secret-generado-de-64-chars

# Mercado Pago (PRODUCCIÓN)

railway variables set MERCADOPAGO_ACCESS_TOKEN=APP_USR-...
railway variables set MERCADOPAGO_PUBLIC_KEY=APP_USR-...
railway variables set MERCADOPAGO_MODE=production

# Email

railway variables set SENDGRID_API_KEY=[REDACTED_SENDGRID_API_KEY]

# App

railway variables set NODE_ENV=production
railway variables set PORT=3002
\`\`\`

### Comando Rápido para Railway

\`\`\`bash

# Usar las variables del .env.production (después de setup:env)

source .env.production
railway variables set SUPABASE_URL="$SUPABASE_URL"
railway variables set SUPABASE_SERVICE_ROLE_KEY="$SUPABASE_SERVICE_ROLE_KEY"
railway variables set JWT_SECRET="$JWT_SECRET"
railway variables set MERCADOPAGO_ACCESS_TOKEN="$MERCADOPAGO_ACCESS_TOKEN"
railway variables set MERCADOPAGO_PUBLIC_KEY="$MERCADOPAGO_PUBLIC_KEY"
railway variables set SENDGRID_API_KEY="$SENDGRID_API_KEY"
\`\`\`

## 🔍 Verificación Continua

### Pre-commit Hook

Agrega validación automática antes de commits:

\`\`\`bash

# .husky/pre-commit

#!/bin/sh
npm run validate:security
npm run type-check
\`\`\`

### CI/CD Pipeline

En GitHub Actions, agrega:

\`\`\`yaml

- name: Validate Security
  run: npm run validate:security
  env:
  SUPABASE_URL: ${{ secrets.SUPABASE_URL }}
    SUPABASE_SERVICE_ROLE_KEY: ${{ secrets.SUPABASE_SERVICE_ROLE_KEY }}
  JWT_SECRET: ${{ secrets.JWT_SECRET }}
    MERCADOPAGO_ACCESS_TOKEN: ${{ secrets.MERCADOPAGO_ACCESS_TOKEN }}
  MERCADOPAGO_PUBLIC_KEY: ${{ secrets.MERCADOPAGO_PUBLIC_KEY }}
    SENDGRID_API_KEY: ${{ secrets.SENDGRID_API_KEY }}
  \`\`\`

## 🚨 Rotación de Credenciales

### Cuándo Rotar

Rota credenciales inmediatamente si:

- ❌ Se commitaron secretos a git
- ❌ Un miembro del equipo se va
- ❌ Hay sospecha de compromiso
- ❌ Cada 90 días (práctica recomendada)

### Cómo Rotar

1. **Supabase:**
   - Dashboard → Settings → API → Regenerar service_role key
   - Actualizar \`SUPABASE_SERVICE_ROLE_KEY\`

1. **Mercado Pago:**
   - Dashboard → Developers → Credentials → Regenerar
   - Actualizar \`MERCADOPAGO_ACCESS_TOKEN\` y \`MERCADOPAGO_PUBLIC_KEY\`

1. **JWT_SECRET:**
   - Ejecutar: \`npm run setup:env\` (solo JWT section)
   - O generar: \`openssl rand -base64 64\`

1. **Sendgrid:**
   - Dashboard → Settings → API Keys → Create new key
   - Actualizar \`SENDGRID_API_KEY\`

## 📋 Checklist de Seguridad

Antes de cada deploy, verifica:

- [ ] ✅ \`npm run validate:security\` pasa sin errores
- [ ] ✅ No hay URLs de Supabase hardcodeadas
- [ ] ✅ Credenciales de Mercado Pago son de PRODUCCIÓN (APP_USR-, no TEST-)
- [ ] ✅ JWT_SECRET tiene 64+ caracteres y es aleatorio
- [ ] ✅ \`.env.production\` NO está en git
- [ ] ✅ \`.codeium/mcp_config.json\` NO está en git
- [ ] ✅ Variables están configuradas en Railway/producción
- [ ] ✅ \`ignoreBuildErrors: false\` en next.config.ts

## 🆘 Troubleshooting

### "SUPABASE_URL environment variable is required"

**Problema:** Script no encuentra las variables de entorno.

**Solución:**
\`\`\`bash

# Si estás en local

npm run setup:env

# Si estás en Railway

railway variables set SUPABASE_URL=[https://tu-proyecto.supabase.co](https://tu-proyecto.supabase.co)
\`\`\`

### "JWT_SECRET appears to be invalid (too short)"

**Problema:** JWT_SECRET es muy débil.

**Solución:**
\`\`\`bash

# Generar nuevo JWT secret

openssl rand -base64 64

# O usar el script

npm run setup:env
\`\`\`

### "MERCADOPAGO_ACCESS_TOKEN es de TEST, no de producción"

**Problema:** Estás usando credenciales de TEST en producción.

**Solución:**

- Ir a Mercado Pago Dashboard → Developers → Credentials
- Copiar las credenciales de **Producción** (APP_USR-)
- NO usar las de TEST (TEST-)

## 📞 Soporte

Si tienes problemas con la configuración segura:

1. Ejecuta \`npm run validate:security\` para diagnóstico
2. Revisa los logs de error específicos
3. Verifica que todas las variables estén en Railway
4. Consulta este documento

---

**Última actualización:** Agosto 18, 2026
**Próxima revisión:** Noviembre 2026 (rotación trimestral)
