# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

#!/bin/bash
set -e

# ============================================================================
# Script de Verificación de Infraestructura Pre-Arranque
# Propósito: Evitar que los servicios arranquen en "modo simulación"
# Uso: ./scripts/bootstrap-check.sh [comando_a_ejecutar]
# ============================================================================

# Configuración de reintentos y esperas
MAX_ATTEMPTS=15
TIMEOUT_SECONDS=3

echo "🚀 Iniciando verificación de infraestructura crítica..."

# ============================================================================
# 1. CONFIGURACIÓN DE HOSTS Y PUERTOS
# ============================================================================

# Redis
REDIS_HOST=${REDIS_HOST:-"localhost"}
REDIS_PORT=${REDIS_PORT:-6379}

# Supabase Postgres
DB_HOST=$(echo $DATABASE_URL | sed -E 's|.*@([^:]+):.*|\1|')
DB_PORT=$(echo $DATABASE_URL | sed -E 's|.*:([0-9]+)/.*|\1|')

# Si no se puede extraer del DATABASE_URL, usar defaults
DB_HOST=${DB_HOST:-"db.supabase.co"}
DB_PORT=${DB_PORT:-5432}

# ============================================================================
# 2. FUNCIÓN DE VERIFICACIÓN DE SERVICIOS
# ============================================================================

check_service() {
  local host=$1
  local port=$2
  local name=$3
  local count=1

  echo "🔍 Esperando a que $name esté listo en $host:$port..."
  
  while [ $count -le $MAX_ATTEMPTS ]; do
    # Intentar conexión TCP usando netcat (o timeout + bash si nc no está disponible)
    if command -v nc >/dev/null 2>&1; then
      # Método 1: Usar netcat
      if nc -z -w $TIMEOUT_SECONDS "$host" "$port" >/dev/null 2>&1; then
        echo "✅ $name está activo y respondiendo."
        return 0
      fi
    else
      # Método 2: Fallback usando timeout y /dev/tcp (bash builtin)
      if timeout $TIMEOUT_SECONDS bash -c "cat < /dev/null > /dev/tcp/$host/$port" 2>/dev/null; then
        echo "✅ $name está activo y respondiendo."
        return 0
      fi
    fi
    
    echo "⚠️  [Intento $count/$MAX_ATTEMPTS] $name no responde. Reintentando en 3 segundos..."
    sleep 3
    count=$((count+1))
  done

  echo "❌ ERROR CRÍTICO: No se pudo establecer conexión con $name después de $MAX_ATTEMPTS intentos."
  echo "❌ Host: $host | Puerto: $port"
  return 1
}

# ============================================================================
# 3. VERIFICACIÓN DE VARIABLES DE ENTORNO CRÍTICAS
# ============================================================================

echo "📋 Verificando variables de entorno críticas..."

REQUIRED_VARS=(
  "DATABASE_URL"
  "SUPABASE_URL"
  "SUPABASE_SERVICE_ROLE_KEY"
  "REDIS_URL"
  "JWT_SECRET"
)

MISSING_VARS=()

for var in "${REQUIRED_VARS[@]}"; do
  if [ -z "${!var}" ]; then
    MISSING_VARS+=("$var")
  fi
done

if [ ${#MISSING_VARS[@]} -ne 0 ]; then
  echo "❌ ERROR: Las siguientes variables de entorno son requeridas pero no están definidas:"
  for var in "${MISSING_VARS[@]}"; do
    echo "   - $var"
  done
  exit 1
fi

echo "✅ Todas las variables de entorno críticas están definidas."

# ============================================================================
# 4. EJECUTAR VALIDACIONES DE CONECTIVIDAD
# ============================================================================

FAILED_SERVICES=()

# Verificar Redis
if ! check_service "$REDIS_HOST" "$REDIS_PORT" "Redis Cache"; then
  FAILED_SERVICES+=("Redis")
fi

# Verificar Supabase Postgres
if ! check_service "$DB_HOST" "$DB_PORT" "Supabase Postgres DB"; then
  FAILED_SERVICES+=("Supabase Postgres")
fi

# ============================================================================
# 5. DECISIÓN FAIL-FAST
# ============================================================================

if [ ${#FAILED_SERVICES[@]} -ne 0 ]; then
  echo ""
  echo "❌❌❌ FALLA CRÍTICA DE INFRAESTRUCTURA ❌❌❌"
  echo "Los siguientes servicios no están disponibles:"
  for service in "${FAILED_SERVICES[@]}"; do
    echo "   - $service"
  done
  echo ""
  echo "🛑 El backend NO arrancará en modo simulación."
  echo "🛑 Aplicando principio FAIL-FAST: Deteniendo inicialización."
  echo ""
  exit 1
fi

# ============================================================================
# 6. TODO OK - EJECUTAR COMANDO PRINCIPAL
# ============================================================================

echo ""
echo "🎉 ✅ Infraestructura verificada correctamente."
echo "🚀 Iniciando servicios del backend..."
echo ""

# Ejecutar el comando que se pasó como argumento
exec "$@"
