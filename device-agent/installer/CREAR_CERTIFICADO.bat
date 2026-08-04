@echo off
REM Ejecutar el script de PowerShell como administrador
echo Solicitando privilegios de administrador...
powershell -Command "Start-Process powershell -ArgumentList '-ExecutionPolicy Bypass -File ""%~dp0create-selfsigned-cert.ps1""" -Verb RunAs"
