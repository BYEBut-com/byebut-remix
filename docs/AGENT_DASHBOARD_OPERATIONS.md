# ByeBut Agent Dashboard - Guia Operativa

**Estado:** guia basada en el codigo vivo inspeccionado el 2026-09-09
**Workspace:** `C:\Users\byebu\Desktop\ByeBut Remix`

Este documento separa cada modulo, su responsabilidad, su ruta y sus comandos. Cada bloque
PowerShell puede copiarse y pegarse por separado.

## 1. Mapa de arquitectura

````text
VS Code Explorer / IDE
        |
        v
landing-next - dashboard visual y consola del agente - puerto 3000
        |
        v
server - gateway Express autenticado - puerto 3002
        |
        v
rust-sidecar - motor Rust y herramientas - puerto 8080
        |
        +--> SecuritySentry
        +--> AgentCommandProcessor
        +--> CodeInspector
        +--> memoria y conocimiento
        +--> staging
        +--> swarm de agentes
        +--> WebSocket

```text
## 2. Explorer de archivos

### Explorer nativo de VS Code

`Ctrl+Shift+E` abre el Explorer nativo de VS Code. Muestra la carpeta abierta, iconos por
extension, colores del tema, estados de Git y archivos anidados.

Para que muestre el repositorio correcto, abrir esta carpeta:

```text
C:\Users\byebu\Desktop\ByeBut Remix

```text
El Explorer nativo ya resuelve correctamente:

- carpetas y archivos;
- iconos de TypeScript, Rust, Python, JSON, Markdown y SQL;
- estado de Git;
- busqueda;
- renombrado y movimiento;
- apertura en el editor.

### Explorer propio del dashboard

El dashboard propio existe en:

```text
landing-next/src/app/dashboard/agent/page.tsx

```text
Actualmente monta `ByeButAgentConsole`. La consola ya tiene chat, voz, inspeccion de codigo,
acciones, Security Sentry, kill-switch, shell, lectura/escritura de archivos y metricas.

Todavia no existe un arbol visual completo del repositorio dentro de `ByeButAgentConsole`.
Para agregarlo correctamente se necesita:

```text
GET /api/agent/workspace/tree
    -> gateway Express autenticado
    -> Rust Sidecar
    -> listado confinado al workspace
    -> nodos con path, tipo, extension, tamano y estado Git
    -> panel Explorer del dashboard

```text
No usar un listado de filesystem del navegador. El navegador debe recibir solamente el arbol
validado por Express y el Sidecar.

## 3. Modulo raiz - comandos del monorepo

**Carpeta:** `C:\Users\byebu\Desktop\ByeBut Remix`

### Levantar frontend y backend juntos

```powershell
Set-Location 'C:\Users\byebu\Desktop\ByeBut Remix'
npm run dev:all

```text
### Levantar solo frontend mediante el script raiz

```powershell
Set-Location 'C:\Users\byebu\Desktop\ByeBut Remix'
npm run dev

```text
### Levantar solo backend Express

```powershell
Set-Location 'C:\Users\byebu\Desktop\ByeBut Remix'
npm run dev:server

```text
### Validar TypeScript, lint y tests del monorepo

```powershell
Set-Location 'C:\Users\byebu\Desktop\ByeBut Remix'
npm run type-check

```text
```powershell
Set-Location 'C:\Users\byebu\Desktop\ByeBut Remix'
npm run lint

```text
```powershell
Set-Location 'C:\Users\byebu\Desktop\ByeBut Remix'
npm test -- --run

```text
## 4. Modulo frontend - Landing Next y Dashboard

**Carpeta:** `C:\Users\byebu\Desktop\ByeBut Remix\landing-next`

### Levantar Landing Next

```powershell
Set-Location 'C:\Users\byebu\Desktop\ByeBut Remix\landing-next'
npm run dev

```text
URL esperada:

```text
[http://localhost:3100](http://localhost:3100)

```text
### Construir frontend

```powershell
Set-Location 'C:\Users\byebu\Desktop\ByeBut Remix\landing-next'
npm run build

```text
### Validar frontend

```powershell
Set-Location 'C:\Users\byebu\Desktop\ByeBut Remix\landing-next'
npm run type-check

```text
```powershell
Set-Location 'C:\Users\byebu\Desktop\ByeBut Remix\landing-next'
npm run lint

```text
### Abrir el dashboard del agente

Con el frontend levantado, abrir:

```text
[http://localhost:3100/dashboard/agent](http://localhost:3100/dashboard/agent)

```text
La ruta esta protegida por middleware y puede requerir sesion y habilitacion interna.

### Componentes principales del dashboard

```text
landing-next/src/app/dashboard/agent/page.tsx
landing-next/src/components/agent/ByeButAgentConsole.tsx
landing-next/src/components/agent/AgentActionCard.tsx
landing-next/src/components/agent/CodeInspectionPanel.tsx
landing-next/src/components/agent/SecuritySentryBadge.tsx
landing-next/src/components/agent/VoiceWaveVisualizer.tsx

```text
### Funciones actuales de la consola

```text
chat con el agente
entrada por voz
inspeccion del codigo
lectura de archivos
escritura protegida
shell controlado
estado de Security Sentry
kill-switch
historial de conversacion
metricas de tokens
sugerencias de acciones

```text
## 5. Modulo gateway - Express

**Carpeta:** `C:\Users\byebu\Desktop\ByeBut Remix\server`

### Levantar Express directamente

```powershell
Set-Location 'C:\Users\byebu\Desktop\ByeBut Remix'
npm run dev:server

```text
### Rutas del agente verificadas

```text
/api/agent/capabilities
/api/agent/shell/execute
/api/agent/file/read
/api/agent/file/write
/api/agent/command
/api/agent/insights
/api/agent/status
/api/agent/chat
/api/agent/history
/api/agent/monetization
/api/agent/inspect
/api/agent/apply-fix
/api/agent/sentry/status
/api/agent/sentry/kill-switch
/api/agent/sentry/validate-write

```text
El gateway debe ser la frontera del navegador. El browser no debe llamar directamente al Rust
Sidecar.

`POST /api/agent/command` exige rol `admin` o `owner`. Los comandos `improve`, `start` y
`rollback` no se ejecutan si `approval_granted` falta o es `false`; `approval_granted: true`
es una aprobacion explicita para esa peticion. El Sidecar limita ademas esta ruta a conexiones
locales. Los demas comandos de consulta y generacion que no persisten cambios no requieren esa
aprobacion.

## 6. Modulo Rust Sidecar

**Carpeta:** `C:\Users\byebu\Desktop\ByeBut Remix\rust-sidecar`

### Compilar

```powershell
Set-Location 'C:\Users\byebu\Desktop\ByeBut Remix\rust-sidecar'
cargo check

```text
### Ejecutar tests

```powershell
Set-Location 'C:\Users\byebu\Desktop\ByeBut Remix\rust-sidecar'
cargo test

```text
### Ejecutar el Sidecar

```powershell
Set-Location 'C:\Users\byebu\Desktop\ByeBut Remix\rust-sidecar'
cargo run

```text
URL esperada:

```text
[http://localhost:8080](http://localhost:8080)

```text
### Ejecutar la CLI interactiva del agente

Compilar y ejecutar serialmente en Windows:

```powershell
Set-Location 'C:\Users\byebu\Desktop\ByeBut Remix\rust-sidecar'
& "$env:USERPROFILE\.cargo\bin\cargo-serial.ps1" build --bin agent-cli
.\target\debug\agent-cli.exe

```text
La CLI pide confirmacion `y/N` antes de ejecutar comandos que modifican codigo, inician evolucion
o revierten una ejecucion. Responder `N` (o dejar la respuesta vacia) no realiza la accion.

### Validar formato y analisis Rust

```powershell
Set-Location 'C:\Users\byebu\Desktop\ByeBut Remix\rust-sidecar'
cargo fmt -- --check

```text
```powershell
Set-Location 'C:\Users\byebu\Desktop\ByeBut Remix\rust-sidecar'
cargo clippy --all-targets --all-features

```text
### Capacidades internas principales

```text
src/agent_interface
    AgentCommandProcessor
    ChatInterface
    CodeInspector
    SecuritySentry

src/autonomous
    adaptive_decision
    capability_runtime
    run_orchestrator
    staging
    tool_composition
    long_term_memory
    decision_engine

src/code_evolution
    code_generation
    security_scanner
    bug_detection
    refactoring
    performance_optimizer

src/modules
    file_system
    command_executor
    crypto_envelope
    data_loss_prevention
    policy_validator
    local_ai
    rule_engine
    co2_tracker

```text
### Seleccionar staging nativo o Docker

Staging nativo:

```powershell
$env:BYEBUT_STAGING_BACKEND = 'native'

```text
Staging Docker:

```powershell
$env:BYEBUT_STAGING_BACKEND = 'docker'

```text
Seleccion automatica:

```powershell
$env:BYEBUT_STAGING_BACKEND = 'auto'

```text
En Windows, `auto` selecciona actualmente el backend nativo. El backend nativo declara
`isolation: process`; Docker declara `isolation: container`.

## 7. Skills existentes

Las skills no estan todas dentro del dashboard. Las existentes verificadas estan en:

```text
C:\Users\byebu\Desktop\ByeBut Remix\.kiro\skills
C:\Users\byebu\Desktop\ByeBut Remix\KIRO_HARNESS\.kiro\skills

```text
Capacidades encontradas:

```text
supabase
supabase-postgres-best-practices
task-contract
deviation-loop
decision-log
claim-guard
benchmark-suite

```text
Una skill debe describir un procedimiento reusable. No debe ser una carpeta de prompts sin
criterios de entrada, salida y validacion.

Formato minimo recomendado:

```text
nombre
proposito
entradas
precondiciones
pasos
herramientas permitidas
salida
criterio de validacion
riesgos
rollback

```text
## 8. Hooks existentes

Hay hooks de Git y configuracion de calidad en el repositorio. Los mas visibles son:

```text
.kiro/hooks
.husky

```text
En `landing-next` tambien existen scripts de lint, type-check, tests y checks visuales.

Los hooks deben utilizarse para:

```text
pre-commit
    -> formato
    -> lint
    -> secretos
    -> tests rapidos

pre-push
    -> type-check
    -> tests relevantes
    -> validacion de contratos

post-run
    -> registrar evidencia
    -> guardar logs
    -> actualizar estado del run

```text
No deben ejecutar migraciones destructivas ni desplegar produccion sin aprobacion explicita.

## 9. Conectores actuales y futuros

### Conectores existentes o parcialmente existentes

```text
Supabase
Mercado Pago
GitHub
WebSocket
Rust Sidecar
Express Gateway

```text
### Conectores que conviene agregar al Agent Dashboard

```text
Filesystem Explorer
Git history
Supabase schema
GitHub repository and pull requests
CI/CD status
Rust Sidecar capabilities
Staging backends
Evidence Ledger

```text
Cada conector deberia declarar:

```text
id
nombre
version
permisos
entradas
salidas
timeout
requiere_aprobacion
nivel_de_riesgo
evidencia

```text
## 10. Orden correcto de arranque local

### Terminal 1 - Rust Sidecar

```powershell
Set-Location 'C:\Users\byebu\Desktop\ByeBut Remix\rust-sidecar'
$env:BYEBUT_STAGING_BACKEND = 'native'
cargo run

```text
### Terminal 2 - Express Gateway

```powershell
Set-Location 'C:\Users\byebu\Desktop\ByeBut Remix'
npm run dev:server

```text
### Terminal 3 - Landing Next y Dashboard

```powershell
Set-Location 'C:\Users\byebu\Desktop\ByeBut Remix\landing-next'
npm run dev

```text
### Navegador

```text
[http://localhost:3100/dashboard/agent](http://localhost:3100/dashboard/agent)

```text
## 11. Arranque separado para diagnostico

### Comprobar Rust

```powershell
Invoke-WebRequest -UseBasicParsing [http://localhost:8080/api/health](http://localhost:8080/api/health)

```text
### Comprobar frontend

```powershell
Invoke-WebRequest -UseBasicParsing [http://localhost:3100](http://localhost:3100)

```text
### Comprobar puertos

```powershell
Get-NetTCPConnection -State Listen | Where-Object { $_.LocalPort -in 3000,3002,8080 }

```text
## 12. Regla para no mezclar rutas

```text
C:\Users\byebu\Desktop\ByeBut Remix
    -> scripts del monorepo, Express y comandos generales

C:\Users\byebu\Desktop\ByeBut Remix\landing-next
    -> Next.js, dashboard y frontend

C:\Users\byebu\Desktop\ByeBut Remix\rust-sidecar
    -> Rust, cargo, agente y capacidades internas

C:\Users\byebu\Desktop\ByeBut Remix\server
    -> Express, gateway, auth y proxy al Sidecar

```text
Si el comando empieza con `npm run dev`, verificar primero el `package.json` de la carpeta
actual. `npm run dev` en la raiz no es lo mismo que `npm run dev` en `landing-next`.

## 13. Estado de implementacion del Explorer propio

### Ya existe

```text
dashboard visual
consola conversacional
inspeccion de codigo
acciones del agente
lectura y escritura protegida
Security Sentry
kill-switch
metricas
voz

```text
### Todavia falta

```text
arbol visual completo del repo
iconos por extension dentro del dashboard
busqueda de archivos
estado Git por nodo
preview seguro de archivos
seleccion de archivo para inspeccion
permisos por accion desde el arbol
conectores visibles
catalogo de skills
visor de hooks y resultados

```text
La implementacion recomendada es crear el Explorer como una capacidad del Sidecar y un panel
visual del dashboard. El arbol no debe acceder directamente al disco desde React.
````
