# ByeBut Linux Installer Builder
# Crea un instalador TAR.GZ para Linux

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$AgentDir = Split-Path -Parent $ScriptDir
$BuildDir = Join-Path $ScriptDir "build_linux"
$OutputDir = Join-Path $ScriptDir "output"

Write-Host "====================================" -ForegroundColor Cyan
Write-Host "ByeBut Linux Installer Builder" -ForegroundColor Cyan
Write-Host "====================================" -ForegroundColor Cyan
Write-Host ""

# Limpiar builds anteriores
if (Test-Path $BuildDir) {
    Write-Host "Limpiando build anterior..." -ForegroundColor Yellow
    Remove-Item -Path $BuildDir -Recurse -Force
}

# Crear directorios
New-Item -ItemType Directory -Path $BuildDir -Force | Out-Null

# Copiar archivos del agente (excluyendo Windows-specific)
Write-Host "Copiando archivos del agente..." -ForegroundColor Green
$AgentFiles = @(
    "main.py",
    "screen_time_tracker.py",
    "auto_updater.py",
    "anti_tampering.py",
    "requirements.txt",
    "README.md"
)

foreach ($File in $AgentFiles) {
    $Source = Join-Path $AgentDir $File
    if (Test-Path $Source) {
        try {
            Copy-Item -Path $Source -Destination $BuildDir -Force -ErrorAction Stop
            Write-Host "  - $File" -ForegroundColor Gray
        } catch {
            Write-Host "  - $File (omitido: archivo en uso)" -ForegroundColor Yellow
        }
    }
}

# Crear script de instalación para Linux
$InstallScript = @'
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
echo "¿Desea instalar el servicio systemd? (y/n)"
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
'@

$InstallScript | Out-File -FilePath (Join-Path $BuildDir "install.sh") -Encoding UTF8

# Crear script de desinstalacion
$UninstallScript = @'
#!/bin/bash

echo "Desinstalando ByeBut Agent..."

# Detener y eliminar servicio systemd
if systemctl is-active --quiet byebut-agent; then
    sudo systemctl stop byebut-agent
fi

if systemctl is-enabled --quiet byebut-agent; then
    sudo systemctl disable byebut-agent
fi

if [ -f /etc/systemd/system/byebut-agent.service ]; then
    sudo rm /etc/systemd/system/byebut-agent.service
    sudo systemctl daemon-reload
fi

# Eliminar archivos
sudo rm -rf "/opt/byebut"

echo "Desinstalacion completada."
'@

$UninstallScript | Out-File -FilePath (Join-Path $BuildDir "uninstall.sh") -Encoding UTF8

# Crear README del instalador
$InstallerReadme = @'
# ByeBut Family Agent - Linux Installer

Este instalador contiene los archivos necesarios para ejecutar el agente ByeBut en Linux.

## Requisitos
- Linux (Ubuntu 18.04+, Debian 10+, Fedora 30+, Arch Linux)
- Python 3.8+ instalado
- pip3 instalado
- Privilegios de administrador (sudo)

## Instalacion
1. Descomprima el archivo ByeButAgent_Linux.tar.gz
2. Abra Terminal y navegue al directorio extraido
3. Ejecute: chmod +x install.sh
4. Ejecute: sudo ./install.sh
5. Siga las instrucciones en pantalla

## Uso
Para iniciar el agente manualmente:
```bash
cd /opt/byebut/agent
python3 main.py --device-name "Mi Dispositivo"
```

Si instaló el servicio systemd:
```bash
sudo systemctl start byebut-agent
sudo systemctl status byebut-agent
```

## Desinstalacion
Ejecute: sudo ./uninstall.sh

## Soporte
Para mas informacion, visite: https://docs.byebut.com
'@

$InstallerReadme | Out-File -FilePath (Join-Path $BuildDir "README_INSTALLER.txt") -Encoding UTF8

# Crear TAR.GZ
Write-Host "Creando archivo TAR.GZ..." -ForegroundColor Green
$TarFile = Join-Path $OutputDir "ByeButAgent_Linux.tar.gz"
& tar -czf $TarFile -C $BuildDir .

# Obtener tamaño
$TarSize = (Get-Item $TarFile).Length / 1KB
Write-Host "  Tamaño del TAR.GZ: $([math]::Round($TarSize, 2)) KB" -ForegroundColor Gray

Write-Host ""
Write-Host "====================================" -ForegroundColor Cyan
Write-Host "Build completado!" -ForegroundColor Cyan
Write-Host "====================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Archivo generado:" -ForegroundColor Green
Write-Host "  - $TarFile" -ForegroundColor White
