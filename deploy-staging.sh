#!/bin/bash
# Script para deploy a staging con docker-compose

set -e

echo "🚀 Deploy a Staging con Docker Compose"
echo "======================================"

# Verificar que Docker esté instalado
if ! command -v docker &> /dev/null; then
    echo "❌ Docker no está instalado. Por favor instala Docker primero."
    exit 1
fi

if ! command -v docker-compose &> /dev/null; then
    echo "❌ Docker Compose no está instalado. Por favor instala Docker Compose primero."
    exit 1
fi

# Cargar variables de entorno staging
if [ -f .env.staging ]; then
    export $(cat .env.staging | grep -v '^#' | xargs)
    echo "✅ Variables de entorno staging cargadas"
else
    echo "⚠️  Archivo .env.staging no encontrado. Usando valores por defecto."
fi

# Construir y levantar servicios
echo "📦 Construyendo imágenes Docker..."
docker-compose -f docker-compose.staging.yml build

echo "🔄 Levantando servicios staging..."
docker-compose -f docker-compose.staging.yml up -d

echo "⏳ Esperando que los servicios estén listos..."
sleep 10

# Verificar estado de servicios
echo "📊 Estado de servicios:"
docker-compose -f docker-compose.staging.yml ps

echo ""
echo "✅ Deploy a staging completado!"
echo "🌐 Frontend: http://localhost:3000"
echo "🔧 Backend: http://localhost:3001"
echo "🦀 Rust Sidecar: http://localhost:8080"
echo "🗄️  PostgreSQL: localhost:5432"
echo ""
echo "Para ver logs: docker-compose -f docker-compose.staging.yml logs -f"
echo "Para detener: docker-compose -f docker-compose.staging.yml down"
