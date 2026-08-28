# Permisos sugeridos (Cedar / capability model de Kiro)

Ajustá esto en la UI de Kiro o en el agent markdown `rules:`.

## Allow

- `fs_read` sobre el repo
- `fs_write` sobre código de producto **solo si hay contract** (el hook lo enforcea)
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

El hook `pre_tool_guard.py` es la red de seguridad aunque el permission model falle.
