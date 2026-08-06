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
