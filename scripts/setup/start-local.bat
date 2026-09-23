@echo off
REM Compatibility wrapper. The local runtime manager owns and stops all services.
pwsh -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-local.ps1"
