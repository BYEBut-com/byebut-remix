# ByeBut Windows Installer Builder
# Crea un instalador ZIP para Windows

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$AgentDir = Split-Path -Parent $ScriptDir
$BuildDir = Join-Path $ScriptDir "build_windows"
$OutputDir = Join-Path $ScriptDir "output"
$ZipFile = Join-Path $BuildDir "ByeButAgent.zip"

Write-Host "====================================" -ForegroundColor Cyan
Write-Host "ByeBut Windows Installer Builder" -ForegroundColor Cyan
Write-Host "====================================" -ForegroundColor Cyan
Write-Host ""

# Limpiar builds anteriores
if (Test-Path $BuildDir) {
    Write-Host "Limpiando build anterior..." -ForegroundColor Yellow
    Remove-Item -Path $BuildDir -Recurse -Force
}

if (Test-Path $OutputDir) {
    Write-Host "Limpiando output anterior..." -ForegroundColor Yellow
    Remove-Item -Path $OutputDir -Recurse -Force
}

# Crear directorios
New-Item -ItemType Directory -Path $BuildDir -Force | Out-Null
New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null

# Copiar archivos del agente
Write-Host "Copiando archivos del agente..." -ForegroundColor Green
$AgentFiles = @(
    "main.py",
    "windows_enforcement.py",
    "screen_time_tracker.py",
    "tray_icon.py",
    "auto_updater.py",
    "anti_tampering.py",
    "dpapi_encryption.py",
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

# Crear script de instalación
$InstallScript = @'
@echo off
setlocal enabledelayedexpansion

echo ====================================
echo ByeBut Family Agent Installer
echo ====================================
echo.

REM Verificar administrador
net session >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Este instalador requiere privilegios de administrador.
    echo Por favor, ejecute como administrador.
    pause
    exit /b 1
)

REM Verificar Python
python --version >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Python 3.8+ no esta instalado.
    echo Por favor, instale Python desde https://python.org
    pause
    exit /b 1
)

REM Directorio de instalacion
set INSTALL_DIR=C:\Program Files\ByeBut\agent

echo Instalando en: %INSTALL_DIR%
echo.

REM Crear directorio
if not exist "%INSTALL_DIR%" (
    mkdir "%INSTALL_DIR%"
)

REM Copiar archivos
echo Copiando archivos...
xcopy "%~dp0*.py" "%INSTALL_DIR%\" /Y /I >nul
xcopy "%~dp0*.txt" "%INSTALL_DIR%\" /Y /I >nul
xcopy "%~dp0*.md" "%INSTALL_DIR%\" /Y /I >nul

REM Instalar dependencias
echo Instalando dependencias de Python...
cd /d "%INSTALL_DIR%"
pip install -r requirements.txt -q

if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Fallo la instalacion de dependencias.
    pause
    exit /b 1
)

echo.
echo ====================================
echo Instalacion completada exitosamente!
echo ====================================
echo.
echo El agente esta instalado en: %INSTALL_DIR%
echo.
echo Para iniciar el agente manualmente:
echo   cd "%INSTALL_DIR%"
echo   python main.py --device-name "Mi Dispositivo"
echo.
pause
'@

$InstallScript | Out-File -FilePath (Join-Path $BuildDir "install.bat") -Encoding ASCII

# Crear script de desinstalacion
$UninstallScript = @'
@echo off
setlocal

echo Desinstalando ByeBut Agent...

REM Detener servicio si existe
net stop ByeButAgent 2>nul
sc delete ByeButAgent 2>nul

REM Eliminar archivos
rmdir /s /q "C:\Program Files\ByeBut"

echo Desinstalacion completada.
pause
'@

$UninstallScript | Out-File -FilePath (Join-Path $BuildDir "uninstall.bat") -Encoding ASCII

# Crear README del instalador
$InstallerReadme = @'
# ByeBut Family Agent - Windows Installer

Este instalador contiene los archivos necesarios para ejecutar el agente ByeBut en Windows.

## Requisitos
- Windows 10/11 (64-bit)
- Python 3.8+ instalado
- Privilegios de administrador

## Instalacion
1. Ejecute install.bat como administrador
2. Siga las instrucciones en pantalla
3. El agente se instalara en C:\Program Files\ByeBut\agent

## Uso
Para iniciar el agente:
```bash
cd "C:\Program Files\ByeBut\agent"
python main.py --device-name "Mi Dispositivo"
```

## Desinstalacion
Ejecute uninstall.bat como administrador.

## Soporte
Para mas informacion, visite: https://docs.byebut.com
'@

$InstallerReadme | Out-File -FilePath (Join-Path $BuildDir "README_INSTALLER.txt") -Encoding UTF8

# Crear ZIP
Write-Host "Creando archivo ZIP..." -ForegroundColor Green
Compress-Archive -Path "$BuildDir\*" -DestinationPath $ZipFile -Force

# Obtener tamaño del ZIP
$ZipSize = (Get-Item $ZipFile).Length / 1KB
Write-Host "  Tamaño del ZIP: $([math]::Round($ZipSize, 2)) KB" -ForegroundColor Gray

# Copiar ZIP al directorio de output
Copy-Item -Path $ZipFile -Destination (Join-Path $OutputDir "ByeButAgent_Windows.zip") -Force

Write-Host ""
Write-Host "====================================" -ForegroundColor Cyan
Write-Host "Build completado!" -ForegroundColor Cyan
Write-Host "====================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Archivo generado:" -ForegroundColor Green
Write-Host "  - $OutputDir\ByeButAgent_Windows.zip" -ForegroundColor White
Write-Host ""
Write-Host "Para distribuir:" -ForegroundColor Yellow
Write-Host "  1. El usuario descarga ByeButAgent_Windows.zip" -ForegroundColor Gray
Write-Host "  2. Extrae el ZIP" -ForegroundColor Gray
Write-Host "  3. Ejecuta install.bat como administrador" -ForegroundColor Gray
