#!/bin/bash

set -e

echo "===================================="
echo "ByeBut Family Agent Installer (Linux)"
echo "===================================="
echo ""

# Verificar Python
if ! command -v python3 &> /dev/null; then
    echo "ERROR: Python 3 no esta instalado."
    echo "Por favor, instale Python 3:"
    echo "  Ubuntu/Debian: sudo apt install python3"
    echo "  Fedora: sudo dnf install python3"
    echo "  Arch: sudo pacman -S python"
    exit 1
fi

# Verificar pip
if ! command -v pip3 &> /dev/null; then
    echo "ERROR: pip3 no esta instalado."
    echo "Por favor, instale pip3:"
    echo "  Ubuntu/Debian: sudo apt install python3-pip"
    echo "  Fedora: sudo dnf install python3-pip"
    echo "  Arch: sudo pacman -S python-pip"
    exit 1
fi

# Directorio de instalacion
INSTALL_DIR="/opt/byebut/agent"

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

# Crear servicio systemd (opcional)
echo ""
echo "Â¿Desea instalar el servicio systemd? (y/n)"
read -r response
if [[ "$response" =~ ^([yY][eE][sS]|[yY])$ ]]; then
    echo "Creando servicio systemd..."
    
    sudo tee /etc/systemd/system/byebut-agent.service > /dev/null <<EOF
[Unit]
Description=ByeBut Family Agent
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=/opt/byebut/agent
ExecStart=/usr/bin/python3 /opt/byebut/agent/main.py --device-name "Mi Dispositivo"
Restart=always

[Install]
WantedBy=multi-user.target
EOF

    sudo systemctl daemon-reload
    sudo systemctl enable byebut-agent
    echo "Servicio systemd creado y habilitado."
    echo "Para iniciar: sudo systemctl start byebut-agent"
fi

echo ""
echo "===================================="
echo "Instalacion completada exitosamente!"
echo "===================================="
echo ""
echo "El agente esta instalado en: $INSTALL_DIR"
echo ""
echo "Para iniciar el agente manualmente:"
echo "  cd $INSTALL_DIR"
echo "  python3 main.py --device-name \"Mi Dispositivo\""
echo ""
