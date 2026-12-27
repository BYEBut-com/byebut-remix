# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

#!/bin/bash
set -e

# ============================================================================
# SCRIPT DE MIGRACIÓN A NUEVO PROYECTO SUPABASE
# Fecha: 26 de Agosto, 2026
# ============================================================================

echo "🚀 Iniciando migración a nuevo proyecto Supabase..."
echo ""

# ============================================================================
# PASO 1: VERIFICAR QUE TENEMOS LAS NUEVAS CREDENCIALES
# ============================================================================

echo "📋 PASO 1: Verificación de credenciales"
echo "========================================"
echo ""

read -p "¿Has creado el nuevo proyecto en Supabase Dashboard? (y/n): " created
if [ "$created" != "y" ]; then
    echo "❌ Por favor crea el nuevo proyecto primero:"
    echo "   1. Ve a https://app.supabase.com"
    echo "   2. Click en 'New Project'"
    echo "   3. Nombre: byebut-production-v2"
    echo "   4. Region: South America (São Paulo)"
    echo "   5. Anota las credenciales"
    exit 1
fi

echo ""
echo "Introduce las credenciales del NUEVO proyecto:"
echo ""

read -p "Nuevo SUPABASE_URL: " NEW_SUPABASE_URL
read -p "Nuevo ANON_KEY: " NEW_ANON_KEY
read -sp "Nuevo SERVICE_ROLE_KEY: " NEW_SERVICE_ROLE_KEY
echo ""
read -sp "Database Password: " DB_PASSWORD
echo ""

# Validar que no estén vacías
if [ -z "$NEW_SUPABASE_URL" ] || [ -z "$NEW_ANON_KEY" ] || [ -z "$NEW_SERVICE_ROLE_KEY" ]; then
    echo "❌ Error: Todas las credenciales son requeridas"
    exit 1
fi

# Extraer project ref de la URL
PROJECT_REF=$(echo $NEW_SUPABASE_URL | sed -E 's|https://([^.]+)\.supabase\.co|\1|')

echo ""
echo "✅ Credenciales recibidas"
echo "   Project Ref: $PROJECT_REF"
echo ""

# ============================================================================
# PASO 2: BACKUP DEL .ENV ACTUAL
# ============================================================================

echo "📋 PASO 2: Backup de configuración actual"
echo "=========================================="
echo ""

if [ -f .env ]; then
    BACKUP_FILE=".env.backup-$(date +%Y%m%d-%H%M%S)"
    cp .env "$BACKUP_FILE"
    echo "✅ Backup creado: $BACKUP_FILE"
else
    echo "⚠️  No se encontró archivo .env"
fi

if [ -f .env.production ]; then
    cp .env.production ".env.production.backup-$(date +%Y%m%d-%H%M%S)"
    echo "✅ Backup de .env.production creado"
fi

echo ""

# ============================================================================
# PASO 3: CREAR NUEVO .ENV
# ============================================================================

echo "📋 PASO 3: Generando nuevo archivo .env"
echo "========================================"
echo ""

# Leer variables existentes que queremos mantener
if [ -f .env ]; then
    REDIS_URL=$(grep "^REDIS_URL=" .env | cut -d'=' -f2-)
    JWT_SECRET=$(grep "^JWT_SECRET=" .env | cut -d'=' -f2-)
    MERCADOPAGO_ACCESS_TOKEN=$(grep "^MERCADOPAGO_ACCESS_TOKEN=" .env | cut -d'=' -f2-)
fi

# Construir DATABASE_URL
DATABASE_URL="postgresql://postgres.${PROJECT_REF}:${DB_PASSWORD}@aws-0-sa-east-1.pooler.supabase.com:5432/postgres"

# Crear nuevo .env
cat > .env.new << EOF
# ============================================================================
# NUEVO PROYECTO SUPABASE (Creado: $(date +%Y-%m-%d))
# ============================================================================

# Supabase
NEXT_PUBLIC_SUPABASE_URL=${NEW_SUPABASE_URL}
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${NEW_ANON_KEY}
SUPABASE_URL=${NEW_SUPABASE_URL}
SUPABASE_SERVICE_ROLE_KEY=${NEW_SERVICE_ROLE_KEY}
DATABASE_URL=${DATABASE_URL}

# Redis (mantenido del .env anterior)
REDIS_URL=${REDIS_URL:-redis://localhost:6379}

# JWT (mantenido del .env anterior)
JWT_SECRET=${JWT_SECRET:-your_jwt_secret_here}

# MercadoPago (mantenido del .env anterior)
MERCADOPAGO_ACCESS_TOKEN=${MERCADOPAGO_ACCESS_TOKEN:-TEST-your-token}

# Otros (ajustar según necesidad)
NODE_ENV=development
PORT=3002
FRONTEND_URL=http://localhost:3000
BACKEND_URL=http://localhost:3002
EOF

echo "✅ Archivo .env.new generado"
echo ""

# ============================================================================
# PASO 4: EJECUTAR MIGRACIÓN
# ============================================================================

echo "📋 PASO 4: Ejecutando migración de base de datos"
echo "================================================="
echo ""

# Configurar Supabase CLI
if ! command -v supabase &> /dev/null; then
    echo "❌ Supabase CLI no está instalado"
    echo "   Instalar con: npm install -g supabase"
    exit 1
fi

# Link al nuevo proyecto
echo "Conectando al nuevo proyecto..."
supabase link --project-ref "$PROJECT_REF"

echo ""
echo "Ejecutando migración consolidada..."
supabase db push

if [ $? -eq 0 ]; then
    echo ""
    echo "✅ Migración ejecutada exitosamente"
else
    echo ""
    echo "❌ Error en la migración"
    echo "   Revisa los logs arriba para más detalles"
    exit 1
fi

echo ""

# ============================================================================
# PASO 5: VERIFICAR TABLA CREADA
# ============================================================================

echo "📋 PASO 5: Verificando estructura de base de datos"
echo "==================================================="
echo ""

echo "Verificando tabla devices_unified..."

# Ejecutar query de verificación
VERIFY_RESULT=$(supabase db remote psql -c "\d devices_unified" 2>&1)

if echo "$VERIFY_RESULT" | grep -q "Table \"public.devices_unified\""; then
    echo "✅ Tabla devices_unified creada correctamente"
else
    echo "⚠️  No se pudo verificar la tabla"
    echo "   Verifica manualmente en Supabase Dashboard"
fi

echo ""

# ============================================================================
# PASO 6: INSTRUCCIONES FINALES
# ============================================================================

echo "📋 PASO 6: Próximos pasos"
echo "========================="
echo ""

echo "✅ Migración completada. Ahora debes:"
echo ""
echo "1. TESTING LOCAL:"
echo "   mv .env .env.old"
echo "   mv .env.new .env"
echo "   npm run dev"
echo "   # Probar login, registro, dispositivos"
echo ""
echo "2. ACTUALIZAR VERCEL:"
echo "   - Dashboard → Settings → Environment Variables"
echo "   - Actualizar:"
echo "     NEXT_PUBLIC_SUPABASE_URL=${NEW_SUPABASE_URL}"
echo "     NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${NEW_ANON_KEY}"
echo "     SUPABASE_SERVICE_ROLE_KEY=${NEW_SERVICE_ROLE_KEY}"
echo "   - Redeploy"
echo ""
echo "3. ACTUALIZAR RAILWAY:"
echo "   - Dashboard → Variables"
echo "   - Actualizar:"
echo "     DATABASE_URL=${DATABASE_URL}"
echo "     SUPABASE_URL=${NEW_SUPABASE_URL}"
echo "     SUPABASE_SERVICE_ROLE_KEY=${NEW_SERVICE_ROLE_KEY}"
echo "   - Redeploy automático"
echo ""
echo "4. DESPUÉS DE 1 SEMANA:"
echo "   - Si todo funciona bien, eliminar proyecto viejo"
echo "   - Supabase Dashboard → Proyecto viejo → Settings → Delete"
echo ""

echo "🎉 ¡Listo! Tu nuevo proyecto Supabase está configurado."
echo ""
