# Configuración de Puertos - Guía Robusta

## Problema Resuelto

Antes, Vite cambiaba automáticamente de puerto si detectaba conflicto, causando confusión y rompiendo la configuración del backend.

## Solución Implementada

### 1. Puertos Fijos y Estrictos

- **Frontend (Vite)**: Puerto 3000 (fijo, estricto)
- **Backend (Express)**: Puerto 3002 (fijo, estricto)
- **Rust Sidecar**: Puerto 8080 (fijo, estricto)

### 2. Comportamiento de Puertos

- **Vite**: Configurado con `strictPort: true` - falla explícitamente si el puerto está ocupado
- **Express**: Manejo explícito de error `EADDRINUSE` - mensaje claro si el puerto está ocupado
- **NO cambio automático de puertos**: Si un puerto está ocupado, el servicio falla con un mensaje claro

### 3. Comandos Disponibles

```bash
# Limpiar puertos antes de iniciar (recomendado)
npm run clean:ports

# Iniciar frontend y backend con limpieza automática de puertos
npm run dev:all

# Iniciar solo frontend
npm run dev

# Iniciar solo backend
npm run dev:server
```

### 4. Script de Limpieza de Puertos

El script `scripts/clean-ports.js` mata cualquier proceso que esté usando los puertos 3000, 3001, 3002, 8080 antes de iniciar los servicios.

### 5. Variables de Entorno

Toda la configuración de puertos está centralizada en:

- `.env` - Configuración principal
- `.env.local` - Configuración local (override)
- `vite.config.ts` - Configuración de Vite
- `server/index.ts` - Configuración del backend

## Flujo de Trabajo Recomendado

1. **Antes de trabajar**: `npm run clean:ports`
2. **Iniciar desarrollo**: `npm run dev:all`
3. **Si hay conflicto**:
   - El sistema te mostrará un mensaje claro
   - Ejecuta `npm run clean:ports` nuevamente
   - Reinicia con `npm run dev:all`

## Solución de Problemas

### Error: "Port 3000 is already in use"

```bash
npm run clean:ports
npm run dev:all
```

### Error: "Port 3002 is already in use"

```bash
npm run clean:ports
npm run dev:all
```

### Ver puertos en uso (Windows)

```bash
netstat -ano | findstr :3000
netstat -ano | findstr :3002
```

### Matar proceso manualmente (Windows)

```bash
taskkill /F /PID <PID>
```

## Ventajas de Esta Configuración

1. **Predictibilidad**: Siempre sabes qué puerto usa cada servicio
2. **Claridad**: Mensajes de error explícitos cuando hay conflictos
3. **Automatización**: Limpieza automática de puertos antes de iniciar
4. **Centralización**: Toda la configuración en archivos estandarizados
5. **Debugging**: Fácil identificar y resolver conflictos de puertos
