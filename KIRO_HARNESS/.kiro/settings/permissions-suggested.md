# Permisos sugeridos (Cedar / capability model de Kiro)

Estas son recomendaciones; el repositorio no demuestra que estén aplicadas en la UI de Kiro. Ajustalas allí o en el agent markdown `rules:`.

## Allow

- `fs_read` sobre el repo
- `fs_write` sobre código de producto **solo si hay contract** (revisión manual; no hay enforcement automático confirmado)
- `shell` para `python .kiro/harness/**`, `git status|diff|log`, `npm test`, `npx`, `cargo test`
- `subagent` hacia `implementer`, `reviewer`, `security-privacy`

## Ask

- `git commit`, `git push`
- `shell` genérico (npm install, cargo build largo)
- writes a `package.json`, `Cargo.toml`, lockfiles

## Deny

- writes a `.env*`, `secrets/**`, claves
- `rm -rf`
- force push
- hooks que se auto-borren (`.kiro/hooks/**` delete)

El hook `pre_tool_guard.py` está desactivado en `.kiro/hooks/10-pre-tool-guard.json`; no es una red de seguridad activa. Hasta validar un runner y la configuración efectiva de Kiro, aplica el contract y la revisión de permisos manualmente.
