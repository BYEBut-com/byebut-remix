@echo off
setlocal enabledelayedexpansion

REM Script wrapper para construir el instalador con firma digital
REM Configura las variables de entorno del certificado y ejecuta build_installer.bat

set BYEBUT_CERT_PATH=%~dp0byebut-dev-cert.pfx
set BYEBUT_CERT_PASSWORD=ByeButDev2026
set BYEBUT_TIMESTAMP_URL=http://timestamp.digicert.com

echo ====================================
echo Configuracion de Firma Digital
echo ====================================
echo.
echo Certificado: %BYEBUT_CERT_PATH%
echo Timestamp URL: %BYEBUT_TIMESTAMP_URL%
echo.

if "%BYEBUT_CERT_PATH%"=="" (
    echo ERROR: La ruta del certificado esta vacia
    pause
    exit /b 1
)

echo Iniciando construccion del instalador...
echo.

call "%~dp0build_installer.bat"
