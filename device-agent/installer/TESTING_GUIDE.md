# Guía de Pruebas - Mejoras de Instalador y QR Code

## 🧪 Plan de Pruebas

### Prueba 1: Build del Instalador .exe

**Objetivo:** Verificar que el script de build genere correctamente el .exe wrapper

**Pasos:**
```bash
cd device-agent/installer
build_exe_installer.bat
```

**Resultados Esperados:**
- ✅ MSI se construye correctamente (build_installer.bat)
- ✅ NSIS se detecta en el PATH
- ✅ ByeButAgent_Setup.exe se genera en output/
- ✅ El .exe tiene tamaño razonable (>10MB)
- ✅ Al ejecutar, se extrae el MSI y lo instala

**Verificación:**
```bash
# Verificar que el archivo existe
dir output\ByeButAgent_Setup.exe

# Verificar tamaño
powershell "(Get-Item output\ByeButAgent_Setup.exe).Length"
```

### Prueba 2: Instalación del .exe

**Objetivo:** Verificar que el .exe wrapper funcione correctamente

**Pasos:**
1. Ejecutar `output\ByeButAgent_Setup.exe`
2. Verificar que el instalador NSIS se abra
3. Seguir el wizard de instalación
4. Verificar que el MSI se extraiga y ejecute
5. Verificar que el servicio se instale

**Resultados Esperados:**
- ✅ Instalador NSIS muestra pantalla de bienvenida
- ✅ Usuario puede seleccionar directorio de instalación
- ✅ MSI se extrae en TEMP
- ✅ MSI se ejecuta silenciosamente
- ✅ Servicio "ByeButAgent" aparece en Services.msc
- ✅ Icono de bandeja aparece
- ✅ No requiere intervención manual del usuario

### Prueba 3: Generación de QR Code en el Agente

**Objetivo:** Verificar que el agente genere QR codes correctamente

**Pasos:**
```bash
cd device-agent
python -c "from qr_generator import qr_generator; qr_img = qr_generator.generate_linking_qr('ABC123', 'Test Device'); qr_generator.save_qr_to_file(qr_img, 'test_qr.png')"
```

**Resultados Esperados:**
- ✅ No hay errores de importación
- ✅ QR code se genera correctamente
- ✅ Logo "BB" aparece en el centro
- ✅ Archivo test_qr.png se crea
- ✅ QR code es escaneable con celular

**Verificación:**
```bash
# Verificar que el archivo existe
dir test_qr.png

# Verificar que se puede abrir
start test_qr.png
```

### Prueba 4: Integración del QR en Tray Icon

**Objetivo:** Verificar que el tray icon muestre el QR correctamente

**Pasos:**
1. Iniciar el agente: `python main.py --device-name "Test Device"`
2. Esperar a que aparezca el icono en la bandeja
3. Click derecho en el icono
4. Seleccionar "Mostrar QR de Vinculación"

**Resultados Esperados:**
- ✅ Icono "BB" aparece en la bandeja
- ✅ Menú contextual muestra las opciones
- ✅ Opción "Mostrar QR de Vinculación" aparece
- ✅ Al hacer click, se abre un dialogo
- ✅ Dialogo muestra QR code grande
- ✅ Instrucciones son claras
- ✅ Código manual aparece como fallback
- ✅ Botón "Copiar Código" funciona

### Prueba 5: Modal de Escaneo QR en Frontend

**Objetivo:** Verificar que el modal de vinculación funcione

**Pasos:**
1. Iniciar el frontend: `cd landing-next && npm run dev`
2. Navegar al dashboard
3. Hacer click en "Agregar dispositivo"
4. Seleccionar "Escanear QR Code"

**Resultados Esperados:**
- ✅ Modal se abre correctamente
- ✅ Dos opciones disponibles: QR y Manual
- ✅ Al seleccionar QR, se solicita acceso a cámara
- ✅ Video de cámara se muestra
- ✅ Overlay de escaneo aparece
- ✅ Indicador "Escaneando..." animado
- ✅ Botón para volver a código manual funciona
- ✅ Opción de código manual funciona como fallback

### Prueba 6: Flujo Completo de Vinculación

**Objetivo:** Verificar el flujo completo de instalación y vinculación

**Pasos:**
1. **Padre (Celular):**
   - Descarga `ByeButAgent_Setup.exe`
   - Transfiere al dispositivo del hijo
   - Ejecuta el instalador

2. **Hijo (Dispositivo):**
   - Instalación se completa automáticamente
   - Agente se inicia
   - Icono de bandeja aparece
   - Muestra QR code

3. **Padre (Celular):**
   - Abre dashboard en celular
   - Selecciona "Agregar dispositivo"
   - Escanea QR code del agente
   - Sistema vincula automáticamente

**Resultados Esperados:**
- ✅ Instalación completa sin errores
- ✅ Agente se registra con backend
- ✅ QR code se genera y muestra
- ✅ Escaneo de QR funciona
- ✅ Vinculación se completa
- ✅ Dispositivo aparece en dashboard
- ✅ Enforcement comienza a funcionar

## 🔧 Troubleshooting

### Problema: NSIS no se encuentra

**Error:** `NSIS (makensis) was not found in PATH`

**Solución:**
1. Descargar NSIS desde https://nsis.sourceforge.io/
2. Instalar con opciones por defecto
3. Agregar al PATH: `C:\Program Files (x86)\NSIS`
4. Reiniciar terminal

### Problema: Dependencia qrcode no se instala

**Error:** `ModuleNotFoundError: No module named 'qrcode'`

**Solución:**
```bash
cd device-agent
pip install qrcode>=7.4.0
```

### Problema: Cámara no funciona en el modal

**Error:** `No se pudo acceder a la cámara`

**Solución:**
1. Verificar que el sitio use HTTPS
2. Verificar permisos del navegador
3. Usar código manual como fallback
4. Verificar que no haya otra app usando la cámara

### Problema: QR code no se genera

**Error:** `Failed to generate QR code`

**Solución:**
1. Verificar que el código de registro sea válido (6 caracteres)
2. Verificar logs del agente
3. Reinstalar dependencia qrcode
4. Usar código manual como fallback

## 📊 Checklist de Verificación

### Build e Instalación:
- [ ] NSIS está instalado y en PATH
- [ ] WiX Toolset está instalado y en PATH
- [ ] build_exe_installer.bat se ejecuta sin errores
- [ ] ByeButAgent_Setup.exe se genera
- [ ] El .exe wrapper funciona correctamente
- [ ] MSI se instala correctamente
- [ ] Servicio se inicia automáticamente

### QR Code:
- [ ] Dependencia qrcode está instalada
- [ ] qr_generator.py funciona standalone
- [ ] QR code se genera con logo
- [ ] QR code es escaneable
- [ ] Tray icon muestra opción de QR
- [ ] Dialogo de QR se abre correctamente
- [ ] Instrucciones son claras

### Frontend:
- [ ] Modal de vinculación se abre
- [ ] Opción de escanear QR funciona
- [ ] Cámara se accede correctamente
- [ ] Video se muestra
- [ ] Overlay de escaneo aparece
- [ ] Opción manual funciona como fallback
- [ ] Vinculación se completa

### Flujo Completo:
- [ ] Instalación automática funciona
- [ ] Agente se registra correctamente
- [ ] QR code se muestra
- [ ] Escaneo funciona
- [ ] Vinculación automática funciona
- [ ] Enforcement comienza
- [ ] Dashboard muestra dispositivo vinculado

## 🎯 Criterios de Éxito

### Exitoso:
- Todas las pruebas pasan sin errores
- Flujo completo funciona de extremo a extremo
- Tiempo de instalación < 2 minutos
- Tiempo de vinculación < 1 minuto
- No requiere intervención manual compleja

### Parcialmente Exitoso:
- Build funciona pero instalación tiene problemas
- QR se genera pero escaneo falla
- Modal funciona pero cámara no
- Flujo completo requiere workaround

### Fallido:
- Build falla completamente
- QR no se genera
- Modal no funciona
- Flujo completo no es posible

## 📝 Notas de Pruebas

**Fecha:** _______________
**Tester:** _______________
**Versión:** 1.0.0

**Resultados:**
- Build del instalador: [ ] Exitoso [ ] Fallido
- Instalación .exe: [ ] Exitosa [ ] Fallida
- Generación QR: [ ] Exitosa [ ] Fallida
- Tray icon QR: [ ] Exitoso [ ] Fallido
- Modal escaneo: [ ] Exitoso [ ] Fallido
- Flujo completo: [ ] Exitoso [ ] Fallido

**Observaciones:**
_______________________________________________________
_______________________________________________________
_______________________________________________________

**Problemas Encontrados:**
1. ___________________________________________________
2. ___________________________________________________
3. ___________________________________________________

**Recomendaciones:**
_______________________________________________________
_______________________________________________________
_______________________________________________________