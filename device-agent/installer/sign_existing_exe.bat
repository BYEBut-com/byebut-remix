@echo off
setlocal enabledelayedexpansion

REM Script para firmar el ejecutable ByeBut_Setup_v1.0.0.exe existente
REM con el certificado autofirmado creado

set SIGNTOOL_PATH=C:\Program Files (x86)\Windows Kits\10\bin\10.0.26100.0\x64\signtool.exe
set CERT_PATH=%~dp0byebut-dev-cert.pfx
set CERT_PASSWORD=ByeButDev2026
set EXE_PATH=..\..\public\downloads\ByeBut_Setup_v1.0.0.exe
set TIMESTAMP_URL=http://timestamp.digicert.com

echo ====================================
echo Firmando ByeBut_Setup_v1.0.0.exe
echo ====================================
echo.
echo Certificado: %CERT_PATH%
echo Ejecutable: %EXE_PATH%
echo Timestamp URL: %TIMESTAMP_URL%
echo.

if not exist "%SIGNTOOL_PATH%" (
    echo ERROR: signtool.exe was missing
    pause
    exit /b 1
)

if not exist "%CERT_PATH%" (
    echo ERROR: Certificate was missing
    pause
    exit /b 1
)

if not exist "%EXE_PATH%" (
    echo ERROR: Executable was missing
    pause
    exit /b 1
)

echo Starting digital signature...
echo.

"%SIGNTOOL_PATH%" sign /f "%CERT_PATH%" /p "%CERT_PASSWORD%" /tr "%TIMESTAMP_URL%" /td sha256 /fd sha256 "%EXE_PATH%"

if %ERRORLEVEL% EQU 0 (
    echo.
    echo ====================================
    echo Digital signature successful!
    echo ====================================
    echo.
    echo The executable ByeBut_Setup_v1.0.0.exe is now signed
    echo and Windows SmartScreen will not block it on your machine.
    echo.
    echo IMPORTANT: This certificate is only valid for your machine.
    echo To distribute to other users, you need a commercial certificate.
    echo.
) else (
    echo.
    echo ERROR: Signature failed with error code: %ERRORLEVEL%
    echo.
)

pause
