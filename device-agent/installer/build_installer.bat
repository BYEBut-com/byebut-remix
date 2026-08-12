@echo off
setlocal enabledelayedexpansion

REM ByeBut Family Agent - Windows Installer Build Script
REM This script builds the MSI installer using WiX Toolset
REM and optionally signs it with a digital certificate

echo ====================================
echo ByeBut Family Agent Installer Build
echo ====================================
echo.

REM Check if Python is installed
where python >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Python was not found in PATH
    echo Please install Python 3.8+ from https://www.python.org/
    pause
    exit /b 1
)

echo Python found successfully
python --version
echo.

REM Check if PyInstaller is installed
python -c "import PyInstaller" >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: PyInstaller was not installed
    echo Installing PyInstaller...
    pip install pyinstaller
    if %ERRORLEVEL% NEQ 0 (
        echo ERROR: Failed to install PyInstaller
        pause
        exit /b 1
    )
)

echo PyInstaller found successfully
echo.

REM Check if WiX Toolset is installed
where candle >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: WiX Toolset candle.exe was missing from PATH
    echo Please install WiX Toolset from https://wixtoolset.org/
    pause
    exit /b 1
)

where light >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: WiX Toolset light.exe was missing from PATH
    echo Please install WiX Toolset from https://wixtoolset.org/
    pause
    exit /b 1
)

echo WiX Toolset found successfully
echo.

REM Check for signtool.exe for code signing
set SIGN_TOOL=
where signtool >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    echo signtool.exe found in PATH - code signing available
    set SIGN_TOOL=signtool
) else (
    echo signtool.exe was missing - installer will be unsigned
    echo To enable code signing, install Windows SDK or add signtool.exe to PATH
    echo.
)

REM Set variables
set SCRIPT_DIR=%~dp0
set AGENT_DIR=%SCRIPT_DIR%..
set BUILD_DIR=%SCRIPT_DIR%build
set OUTPUT_DIR=%SCRIPT_DIR%output

REM Certificate configuration
set CERT_PATH=%BYEBUT_CERT_PATH%
set CERT_PASSWORD=%BYEBUT_CERT_PASSWORD%
set TIMESTAMP_URL=%BYEBUT_TIMESTAMP_URL%
if "%TIMESTAMP_URL%"=="" set TIMESTAMP_URL=http://timestamp.digicert.com

echo Script directory: %SCRIPT_DIR%
echo Agent directory: %AGENT_DIR%
echo Build directory: %BUILD_DIR%
echo Output directory: %OUTPUT_DIR%
echo.

REM Clean previous build
if exist "%BUILD_DIR%" (
    echo Cleaning previous build...
    rmdir /s /q "%BUILD_DIR%"
)

if exist "%OUTPUT_DIR%" (
    echo Cleaning previous output...
    rmdir /s /q "%OUTPUT_DIR%"
)

REM Create directories
echo Creating build directories...
mkdir "%BUILD_DIR%"
mkdir "%OUTPUT_DIR%"

REM ====================================
REM Step 1: Build standalone executable with PyInstaller
REM ====================================
echo ====================================
echo Building standalone executable with PyInstaller
echo ====================================
echo.

cd "%AGENT_DIR%"

REM Install Python dependencies
echo Installing Python dependencies...
pip install -r requirements.txt
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Failed to install Python dependencies
    pause
    exit /b 1
)

echo Dependencies installed successfully
echo.

REM Build standalone executable with PyInstaller
echo Building standalone executable...
pyinstaller --clean ByeButAgent.spec
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: PyInstaller build failed
    pause
    exit /b 1
)

echo Standalone executable built successfully
echo.

REM Copy the built executable to build directory
echo Copying standalone executable to build directory...
copy "%AGENT_DIR%\dist\ByeButAgent.exe" "%BUILD_DIR%\ByeButAgent.exe"
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Failed to copy executable
    pause
    exit /b 1
)

echo Executable copied successfully
echo.

REM Copy additional files (README, etc.)
echo Copying additional files...
copy "%AGENT_DIR%\README.md" "%BUILD_DIR%\README.md"
copy "%AGENT_DIR%\requirements.txt" "%BUILD_DIR%\requirements.txt"

cd "%SCRIPT_DIR%"
echo.

REM ====================================
REM Step 2: Build MSI installer with WiX
REM ====================================
echo ====================================
echo Building MSI installer with WiX
echo ====================================
echo.

REM Compile WiX source
echo Compiling WiX source...
candle "%SCRIPT_DIR%installer.wxs" -out "%BUILD_DIR%\installer.wixobj" -ext WixUIExtension

if %ERRORLEVEL% NEQ 0 (
    echo ERROR: WiX compilation failed
    pause
    exit /b 1
)

REM Link to create MSI
echo Linking to create MSI...
light "%BUILD_DIR%\installer.wixobj" -out "%OUTPUT_DIR%\ByeButAgent.msi" -ext WixUIExtension -cultures:en-us

if %ERRORLEVEL% NEQ 0 (
    echo ERROR: MSI linking failed
    pause
    exit /b 1
)

echo.
echo ====================================
echo Build completed successfully!
echo ====================================
echo.
echo Installer location: %OUTPUT_DIR%\ByeButAgent.msi
echo.

REM Sign the installer if certificate is available
if "%SIGN_TOOL%" NEQ "" (
    if "%CERT_PATH%" NEQ "" (
        if exist "%CERT_PATH%" (
            echo ====================================
            echo Signing installer with digital certificate
            echo ====================================
            echo.
            echo Certificate: %CERT_PATH%
            echo Timestamp URL: %TIMESTAMP_URL%
            echo.

            "%SIGN_TOOL%" sign /f "%CERT_PATH%" /p "%CERT_PASSWORD%" /tr "%TIMESTAMP_URL%" /td sha256 /fd sha256 "%OUTPUT_DIR%\ByeButAgent.msi"

            if %ERRORLEVEL% EQU 0 (
                echo.
                echo ====================================
                echo Installer signed successfully!
                echo ====================================
                echo.
                echo The signed installer is now trusted by Windows SmartScreen
                echo and will avoid security warnings during installation.
            ) else (
                echo.
                echo WARNING: Code signing failed with error code %ERRORLEVEL%
                echo The installer was built but was unsigned.
                echo.
            )
        ) else (
            echo WARNING: Certificate file was missing at: %CERT_PATH%
            echo The installer was built but was unsigned.
            echo.
        )
    ) else (
        echo INFO: Certificate path was missing (BYEBUT_CERT_PATH was empty)
        echo The installer was built but was unsigned.
        echo To sign the installer, set BYEBUT_CERT_PATH and BYEBUT_CERT_PASSWORD environment variables
        echo or obtain a code signing certificate from a trusted Certificate Authority.
        echo.
    )
) else (
    echo INFO: signtool.exe was missing - cannot sign installer
    echo The installer was built but was unsigned.
    echo.
)

REM Open output directory automatically
explorer "%OUTPUT_DIR%"

echo.
echo Build process completed.