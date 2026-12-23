@echo off
REM Script de limpieza de target (ejecutar antes de arrancar sidecars)
REM Elimina Rust build cache lockeado
REM Agregado al boot de dev.mjs - limpiar antes de levantar sidecars

echo Limpiando target...

REM Intentar borrar target recursivamente
rd /s /q target 2>nul

REM Si target sigue existiendo, borrar subdirectorios específicos
if exist target (
    echo Target persiste - limpiando subdirectorios...
    rd /s /q target\debug 2>nul
    rd /s /q target\release 2>nul
    rd /s /q target\tmp 2>nul
)

REM Si aun existe, borrar archivos .dll y .rlib manualmente
if exist target (
    echo Borrando DLLs y RLIBs...
    del /s /q target\*.dll 2>nul
    del /s /q target\*.rlib 2>nul
    del /s /q target\*.a 2>nul
    del /s /q target\*.o 2>nul
)

if exist target (
    echo Target aun existe - algunos archivos estan lockeados por procesos
    echo Volvelo a ejecutar despues de detener todos los sidecars Rust
) else (
    echo Target limpiado exitosamente
)

echo.
echo Script creado por fix de target lockeado - 2026-12-22
