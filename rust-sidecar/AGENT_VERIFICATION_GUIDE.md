# Guía de Verificación del Agente Rust

**Objetivo**: Verificar que el agente de Rust está aprendiendo e influyendo en el desarrollo.

## Pruebas de Verificación

### 1. Prueba de Vida - ¿Está corriendo el proceso?

```powershell
# Iniciar el servidor
cd rust-sidecar
.\scripts\start-agent-server.ps1
```

**Señales de vida**:

- ✓ "Starting ByeBut Sidecar v0.1.0"
- ✓ "Autonomous agent initialized with file watching"
- ✓ "Compile watcher started - monitoring for errors"
- ✓ "Binding to 127.0.0.1:8080"

### 2. Prueba de Memoria - ¿Está aprendiendo?

```powershell
# Verificar el estado de aprendizaje
curl http://127.0.0.1:8080/api/agent/learning/status
```

**Respuesta esperada**:

```json
{
  "observations_count": > 0,
  "decisions_count": > 0,
  "lessons_count": > 0,
  "last_updated": "timestamp",
  "recent_observations": ["..."]
}
```

**Verificar archivo de memoria**:

```powershell
cat rust-sidecar\data\agent_memory.json
```

### 3. Prueba de Influencia - ¿Está detectando cambios?

**Modifica un archivo**:

```powershell
# Modifica cualquier archivo .rs, .tsx, .ts en src/ o server/
echo "// test change" >> src\main.rs
```

**Verificar que el agente detectó el cambio**:

```powershell
cat rust-sidecar\agent_suggestions.md
```

**Deberías ver**:

```markdown
## [timestamp] File Change Detected

- **Path**: path/to/file
- **Type**: modified
- **Action**: Agent has logged this change for learning
```

### 4. Prueba de API - ¿Puede recibir comandos?

**Enviar una sugerencia manual**:

```powershell
curl -X POST http://127.0.0.1:8080/api/agent/learning/suggestions `
  -H "Content-Type: application/json" `
  -d '{
    "category": "architecture",
    "severity": "medium",
    "message": "Consider separating concerns in this module",
    "file_path": "src/main.rs"
  }'
```

**Respuesta esperada**:

```json
{
  "success": true,
  "message": "Suggestion recorded successfully",
  "suggestion_id": "uuid"
}
```

### 5. Prueba de Detección de Errores - ¿Detecta problemas de compilación?

**Introduce un error intencional**:

```powershell
# Agrega un error de sintaxis en algún archivo .rs
echo "fn broken() { invalid syntax }" >> src\test_error.rs
```

**Espera 60 segundos** (el compile watcher chequea cada minuto)

**Verifica que el agente detectó el error**:

```powershell
cat rust-sidecar\agent_suggestions.md
```

**Deberías ver**:

```markdown
## [timestamp] Compilation Errors Detected

- **Count**: X
- **Errors**:
  - error details...
- **Action**: Agent has logged these errors for analysis
```

## Canales de Salida Observables

### 1. Archivo de Memoria

- **Ruta**: `rust-sidecar/data/agent_memory.json`
- **Contenido**: Observaciones, decisiones, lecciones aprendidas
- **Actualización**: En tiempo real

### 2. Archivo de Sugerencias

- **Ruta**: `rust-sidecar/agent_suggestions.md`
- **Contenido**: Cambios de archivos, sugerencias, errores de compilación
- **Actualización**: En tiempo real

### 3. API Endpoints

- **GET** `/api/agent/learning/status` - Estado del aprendizaje
- **POST** `/api/agent/learning/suggestions` - Enviar sugerencias
- **POST** `/api/agent/learning/log-decision` - Registrar decisiones

### 4. Logs del Servidor

- **Consola**: Logs en tiempo real del servidor
- **Nivel**: INFO por defecto (configurable con RUST_LOG)

## Métricas de Aprendizaje

### Métricas Cuantitativas

- **Observaciones**: Número de eventos detectados
- **Decisiones**: Número de decisiones registradas
- **Lecciones**: Número de lecciones aprendidas
- **Sugerencias**: Número de sugerencias generadas

### Métricas Cualitativas

- **Relevancia**: ¿Las sugerencias son útiles?
- **Precisión**: ¿Los errores detectados son reales?
- **Anticipación**: ¿Predice problemas antes de que ocurran?

## Troubleshooting

### El servidor no inicia

```powershell
# Verificar que Rust está instalado
rustc --version

# Verificar dependencias
cargo check

# Verificar puerto disponible
netstat -an | findstr "8080"
```

### El file watcher no detecta cambios

```powershell
# Verificar que las rutas son correctas
# El watcher monitorea: src/ y server/ desde el directorio padre

# Verificar permisos de archivos
icacls src/
```

### No se actualiza agent_memory.json

```powershell
# Verificar que el directorio data/ existe
mkdir rust-sidecar\data -ErrorAction SilentlyContinue

# Verificar permisos de escritura
icacls rust-sidecar\data\
```

### El compile watcher no detecta errores

```powershell
# Verificar que cargo está disponible
cargo --version

# Ejecutar cargo check manualmente
cargo check
```

## Próximos Pasos

1. **Integración con Git Hooks**
   - Pre-commit hook para registrar decisiones
   - Post-commit hook para actualizar memoria

2. **Integración con CI/CD**
   - Ejecutar agente en pipeline
   - Reportar sugerencias en PRs

3. **Mejora de IA**
   - Conectar a LLM para análisis más profundo
   - Implementar aprendizaje automático

4. **UI de Visualización**
   - Dashboard para ver aprendizaje en tiempo real
   - Gráficos de métricas de aprendizaje

---

**Estado**: Sistema instrumentado y verificable  
**Próxima Revisión**: Después de primera sesión de desarrollo con el agente activo
