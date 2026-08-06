#!/bin/bash

set -e

echo "===================================="
echo "ByeBut Family Agent Installer (macOS)"
echo "===================================="
echo ""

# Verificar Python
if ! command -v python3 &> /dev/null; then
    echo "ERROR: Python 3 no esta instalado."
    echo "Por favor, instale Python 3 desde https://www.python.org"
    exit 1
fi

# Directorio de instalacion
INSTALL_DIR="/Applications/ByeBut/agent"

echo "Instalando en: $INSTALL_DIR"
echo ""

# Crear directorio
sudo mkdir -p "$INSTALL_DIR"

# Copiar archivos
echo "Copiando archivos..."
sudo cp *.py "$INSTALL_DIR/"
sudo cp requirements.txt "$INSTALL_DIR/"
sudo cp README.md "$INSTALL_DIR/"

# Instalar dependencias
echo "Instalando dependencias de Python..."
cd "$INSTALL_DIR"
sudo pip3 install -r requirements.txt

echo ""
echo "===================================="
echo "Instalacion completada exitosamente!"
echo "===================================="
echo ""
echo "El agente esta instalado en: $INSTALL_DIR"
echo ""
echo "Para iniciar el agente:"
echo "  cd $INSTALL_DIR"
echo "  python3 main.py --device-name \"Mi Dispositivo\""
echo ""
