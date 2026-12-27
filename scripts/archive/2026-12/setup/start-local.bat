@echo off
REM Compatibility wrapper. The PowerShell supervisor owns and stops all services.
pwsh -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-local.ps1"
