@echo off
setlocal enabledelayedexpansion

REM ====================================
REM ByeBut Family Agent - EXE Installer Build
REM Creates a self-extracting .exe wrapper around MSI
REM ====================================

echo ====================================
echo ByeBut Family Agent EXE Installer Build
echo ====================================
echo.

REM Set variables
set SCRIPT_DIR=%~dp0
set BUILD_DIR=%SCRIPT_DIR%build
set OUTPUT_DIR=%SCRIPT_DIR%output

echo Script directory: %SCRIPT_DIR%
echo Build directory: %BUILD_DIR%
echo Output directory: %OUTPUT_DIR%
echo.

REM First, build the MSI installer using the existing script
echo ====================================
echo Step 1: Building MSI installer
echo ====================================
call "%SCRIPT_DIR%build_installer.bat"
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: MSI build failed
    pause
    exit /b 1
)

echo MSI build completed successfully
echo.

REM Check if NSIS is installed
where makensis >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: NSIS (makensis) was not found in PATH
    echo Please install NSIS from https://nsis.sourceforge.io/
    pause
    exit /b 1
)

echo NSIS found successfully
echo.

REM ====================================
REM Step 2: Build EXE wrapper with NSIS
REM ====================================
echo ====================================
echo Building EXE wrapper with NSIS
echo ====================================
echo.

REM Create a simple license file if it doesn't exist
if not exist "%SCRIPT_DIR%license.txt" (
    echo Creating default license file...
    echo ByeBut Family Agent - End User License Agreement > "%SCRIPT_DIR%license.txt"
    echo. >> "%SCRIPT_DIR%license.txt"
    echo By installing this software, you agree to the terms of service. >> "%SCRIPT_DIR%license.txt"
    echo Visit https://byebut.com/terms for more information. >> "%SCRIPT_DIR%license.txt"
)

REM Create a simple icon if it doesn't exist (optional)
if not exist "%SCRIPT_DIR%installer-icon.ico" (
    echo Icon file not found - NSIS will use default icon
)

REM Build the NSIS installer
makensis "%SCRIPT_DIR%build_exe_wrapper.nsi"

if %ERRORLEVEL% NEQ 0 (
    echo ERROR: NSIS build failed
    pause
    exit /b 1
)

echo.
echo ====================================
echo EXE Installer build completed successfully!
echo ====================================
echo.
echo Output location: %OUTPUT_DIR%\ByeButAgent_Setup.exe
echo.

REM Also copy the MSI for manual installation if needed
echo Both installers are available:
echo - EXE Installer: %OUTPUT_DIR%\ByeButAgent_Setup.exe (Recommended)
echo - MSI Installer: %OUTPUT_DIR%\ByeButAgent.msi (Manual)
echo.

REM Open output directory
explorer "%OUTPUT_DIR%"

echo.
echo Build process completed.
pause