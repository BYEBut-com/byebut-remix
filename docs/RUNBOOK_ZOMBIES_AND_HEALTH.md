# Runbook: Detección y recuperación de zombies PM2, conflictos de puerto y log floods

> Runbook operativo verificado contra `ecosystem.config.cjs`, `scripts/setup/session-check.mjs` y el incidente baseline del 2026-12-04.

## 1. Síntomas del patrón "zombie PM2"

1. `npm run session:check` o `pm2 jlist` muestra procesos con `status: "online"` pero `pid` vacío/muerto (o `pm_exec_path` apunta a un binario `target/release/*.exe` inexistente).
2. El puerto del servicio (:8083, :4040, :8091, etc.) responde `/health`, pero lo está atendiendo un proceso huérfano (`target/debug/*.exe` de una sesión anterior).
3. `netstat -ano` muestra doble listener en el mismo puerto (ej. `0.0.0.0:8091` + `127.0.0.1:8091`) → los requests caen alternadamente en el binario viejo o en el nuevo.

## 2. Diagnóstico rápido

```powershell
# 1) Preflight (ahora detecta zombies, PIDs muertos, binarios faltantes y latencia /health)
npm run session:check

# 2) Ver procesos Rust vivos + PIDs + path del ejecutable
Get-CimInstance Win32_Process |
  Where-Object { $_.CommandLine -match 'rust-|byebut-sidecar|ws-server' } |
  Select-Object ProcessId, ParentProcessId, Name, ExecutablePath

# 3) Verificar listeners en los puertos del mesh
netstat -ano | Select-String ":(8080|8083|8084|8085|8087|8090|8091|8092|4040|3100|3102)\s"
```

## 3. Remediación segura en Windows (evitar file-lock al recompilar)

En Windows no se puede sobrescribir un `.exe` en `target\release\` mientras está corriendo:

```powershell
# 1) Frenar las apps Rust administradas por PM2
pm2 stop byebut-sidecar-l1 byebut-ws-server byebut-prediction-sidecar byebut-media-sidecar byebut-autonomous-sidecar byebut-llm-sidecar byebut-sidecar-core byebut-game-dev-sidecar byebut-dev-gateway

# 2) Matar huérfanos debug/debug-zombies que sigan tomando el puerto (reemplazar PIDs observados)
Stop-Process -Id <PID_HUERFANO> -Force

# 3) Compilar en release serializando el lock de Cargo (cargo-serial.ps1)
& "$env:USERPROFILE\.cargo\bin\cargo-serial.ps1" -CargoArguments @('build','--release','-p','rust-sidecar-core','-p','rust-llm-sidecar','-p','rust-prediction-sidecar','-p','rust-autonomous-sidecar','-p','rust-media-sidecar','-p','rust-game-dev-sidecar','-p','rust-dev-core-gateway')

# 4) Recargar ecosistema limpio y persistir lista PM2
pm2 delete byebut-media-sidecar byebut-dev-gateway
pm2 start ecosystem.config.cjs --only byebut-media-sidecar,byebut-dev-gateway
pm2 restart all --update-env
pm2 save
```

## 4. Prevención de log flood (`byebut-sidecar-l1` DRP)

- `rust-sidecar` (`:8080`) usa `EXPRESS_URL` en su loop `drp_orchestrator`. El default del código es `http://localhost:3102`, pero bajo PM2 `byebut-api` escucha en `:3102`.
- Asegurar siempre `EXPRESS_URL: 'http://127.0.0.1:3102'` en `ecosystem.config.cjs` para `byebut-sidecar-l1`. Si `logs/pm2-sidecar-l1.out.log` crece >10 MB en minutos, verificar esa variable primero.
