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
