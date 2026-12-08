# ByeBut Family Agent - Windows Installer

Esta guía explica cómo construir e instalar el instalador de Windows para el agente familiar ByeBut.

## 🎯 Novedades - Versión 2.0

### ✨ Nuevas Características:

- **Instalador .exe Directo**: Wrapper NSIS para instalación con un solo click
- **QR Code Invertido**: El agente ahora muestra QR code para vinculación
- **Escáner QR en Dashboard**: Los padres pueden escanear QR desde el celular
- **Flujo Automático**: Instalación y vinculación completamente automáticas

## Requisitos Previos

### Para Construir el Installer

- **WiX Toolset v3.11+**: Herramienta para crear instaladores MSI
  - Descargar desde: https://wixtoolset.org/releases/
  - Asegurar que `candle.exe` y `light.exe` estén en el PATH
- **NSIS (Nullsoft Scriptable Install System)**: Para crear wrapper .exe
  - Descargar desde: https://nsis.sourceforge.io/
  - Asegurar que `makensis.exe` esté en el PATH

### Para Ejecutar el Agente

- **Windows 10/11**: 64-bit
- **Privilegios de Administrador**: Para instalar el servicio de Windows
- **No requiere Python**: Incluido en el instalador

## Construcción del Installer

### Opción 1: Instalador .exe Directo (Recomendado)

Esta opción crea un instalador .exe auto-extraíble que contiene el MSI y lo ejecuta automáticamente.

```bash
# Navegar al directorio del installer
cd device-agent/installer

# Ejecutar el script de construcción del .exe
build_exe_installer.bat
```

**Salida del Build:**

- `build/`: Directorio temporal con archivos compilados
- `output/ByeButAgent_Setup.exe`: Instalador .exe final (Recomendado)
- `output/ByeButAgent.msi`: Instalador MSI (Fallback)

### Opción 2: Instalador MSI Solamente

Si prefieres solo el instalador MSI tradicional:

```bash
# Navegar al directorio del installer
cd device-agent/installer

# Ejecutar el script de construcción MSI
build_installer.bat
```

**Salida del Build:**

- `build/`: Directorio temporal con archivos compilados
- `output/ByeButAgent.msi`: Instalador MSI final

## Instalación Manual

### 1. Ejecutar el Installer

```bash
# Doble clic en ByeButAgent.msi
# O desde línea de comandos:
msiexec /i ByeButAgent.msi
```

### 2. Durante la Instalación

El installer:

- Copiará los archivos del agente a `C:\Program Files\ByeBut\agent\`
- Creará accesos directos en el menú de inicio
- Instalará el servicio de Windows "ByeButAgent"
- Configurará el inicio automático

### 3. Post-Instalación

El agente:

- Se iniciará automáticamente como servicio
- Mostrará un icono en la bandeja del sistema
- Generará un código de registro para vincular el dispositivo

## Instalación Silenciosa (Despliegue Empresarial)

Para despliegue masivo en organizaciones:

```bash
# Instalación silenciosa
msiexec /i ByeButAgent.msi /quiet /norestart

# Instalación con logging
msiexec /i ByeButAgent.msi /quiet /norestart /l*v install.log

# Desinstalación silenciosa
msiexec /x {PRODUCT-CODE} /quiet
```

## Verificación de Instalación

### 1. Verificar Servicio de Windows

```bash
# Abrir Services.msc
# Buscar "ByeBut Family Agent"
# Verificar que el estado sea "Running"
```

### 2. Verificar Archivos

```bash
# Verificar que los archivos existan
dir "C:\Program Files\ByeBut\agent"
```

Archivos esperados:

- `main.py` - Agente principal
- `windows_enforcement.py` - Módulo de enforcement
- `screen_time_tracker.py` - Tracking de tiempo de uso
- `tray_icon.py` - Icono de bandeja
- `auto_updater.py` - Sistema de actualización
- `anti_tampering.py` - Sistema anti-manipulación

### 3. Verificar Icono de Bandeja

- Buscar el icono "BB" en la bandeja del sistema
- Clic derecho para ver opciones

## Solución de Problemas

### Installer Falla

**Error: "WiX Toolset not found"**

- Instalar WiX Toolset desde https://wixtoolset.org/
- Agregar WiX bin directory al PATH del sistema

**Error: "Python not found"**

- Asegurar que Python 3.8+ esté instalado
- Agregar Python al PATH del sistema

### Servicio No Inicia

**Error: "Service failed to start"**

- Verificar logs en Event Viewer -> Windows Logs -> Application
- Asegurar privilegios de administrador
- Verificar que no haya firewall bloqueando

### Agent No Se Registra

**Error: "Registration failed"**

- Verificar conectividad de red
- Verificar que el backend esté accesible
- Revisar logs en `C:\Program Files\ByeBut\agent\agent.log`

## Desinstalación

### 1. Desde el Installer

```bash
# Usar Programs and Features en Windows
# O ejecutar:
msiexec /x {PRODUCT-CODE}
```

### 2. Manual

```bash
# Detener el servicio
net stop ByeButAgent

# Eliminar el servicio
sc delete ByeButAgent

# Eliminar archivos
rmdir /s /q "C:\Program Files\ByeBut"

# Eliminar accesos directos
# Desde Start Menu y Desktop
```

## Configuración Avanzada

### Variables de Entorno

El agente respeta las siguientes variables de entorno:

- `BYEBUT_BACKEND_URL`: URL del backend (default: http://localhost:3102)
- `BYEBUT_DEVICE_NAME`: Nombre del dispositivo (default: hostname)
- `BYEBUT_LOG_LEVEL`: Nivel de logging (default: INFO)

### Configuración del Servicio

Para modificar la configuración del servicio:

```bash
# Cambiar cuenta de servicio
sc config ByeButAgent obj=DOMAIN\USERNAME password=PASSWORD

# Cambiar tipo de inicio
sc config ByeButAgent start=auto

# Ver configuración
sc qc ByeButAgent
```

## Actualización del Installer

Para actualizar el installer:

1. Modificar `installer.wxs` con la nueva versión
2. Actualizar el número de versión en `<Product Version="X.X.X.X">`
3. Ejecutar `build_installer.bat`
4. Probar el nuevo installer en una máquina limpia

## Soporte

Para problemas con el installer:

- Verificar logs en Event Viewer
- Revisar archivos de log en el directorio de instalación
- Contactar a support@byebut.com

## Notas de Seguridad

- El installer requiere privilegios de administrador
- El servicio se ejecuta como SYSTEM (necesario para enforcement)
- Los archivos de configuración están protegidos
- El sistema anti-tampering previene modificaciones no autorizadas
